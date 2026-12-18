"""Section-aware chunking.

1. Split each page into blocks: headings, tables and paragraphs.
2. Start a new chunk at every heading, so a chunk covers one section.
3. Pack a section's blocks into chunks of at most `max_chars`.

Guarantees:
- A line is never cut in two (unless that one line is longer than `max_chars`), so a fee
  row or a timing row always stays whole in one chunk.
- A table that is too big for one chunk is split between rows, and every piece repeats
  the table's header row, so "Rs 2,000" is never separated from what it is the fee for.
- A chunk never spans two pages, so its page number is exact.
- Each chunk starts with its section heading, which helps both keyword and vector search.
"""

import math
import re
import unicodedata
from dataclasses import dataclass
from typing import Literal

from app.services.ingestion.loaders import Page

DEFAULT_MAX_CHARS = 1200

_MARKDOWN_HEADING = re.compile(r"^(#{1,6})\s+(.+?)\s*#*$")
_PIPE_SPLIT = re.compile(r"\s*\|\s*")
_GAP_SPLIT = re.compile(r"\s{2,}")  # PDF table columns are separated by runs of spaces
_SENTENCE_END = re.compile(r"(?<=[.!?؟۔])\s+")
_BULLET = re.compile(r"^([-*•▪●]|\d+[.)])\s+")
_CLOSING_PUNCTUATION = tuple(".,;!?،۔؟")
_BULLET_GLYPHS = set("-*•▪●◦‣∙·–")
_HEURISTIC_LEVEL = 2  # headings found from layout (PDF) have no level; treat them as sections


@dataclass(frozen=True)
class TextChunk:
    content: str
    page_number: int | None
    section_title: str | None
    token_count: int


@dataclass
class _Block:
    kind: Literal["heading", "table", "text"]
    lines: list[str]
    level: int = 0  # headings only


def chunk_pages(pages: list[Page], max_chars: int = DEFAULT_MAX_CHARS) -> list[TextChunk]:
    chunks: list[TextChunk] = []
    headings: list[tuple[int, str]] = []  # (level, title), carried across pages

    for page in pages:
        # One section = the blocks under the current heading, on this page
        section: list[_Block] = []
        for block in [*_blocks(page.text), None]:  # None: end of page
            if block is not None and block.kind != "heading":
                section.append(block)
                continue
            if section:
                title = " > ".join(text for _, text in headings) or None
                chunks.extend(_pack(section, title, page.number, max_chars))
                section = []
            if block is not None:
                while headings and headings[-1][0] >= block.level:
                    headings.pop()
                headings.append((block.level, block.lines[0]))

    return chunks


# ── Page text -> blocks ──
def _blocks(text: str) -> list[_Block]:
    # raw_lines keep the column gaps that table detection needs
    raw_lines = [_normalize_bullet(line) for line in text.splitlines()]
    lines = [" ".join(line.split()) for line in raw_lines]
    blocks: list[_Block] = []
    paragraph: list[str] = []

    def end_paragraph() -> None:
        if paragraph:
            blocks.append(_Block("text", paragraph.copy()))
            paragraph.clear()

    i = 0
    while i < len(lines):
        line = lines[i]
        if not line:
            end_paragraph()
            i += 1
            continue

        table_rows = _table_at(raw_lines, i)
        if table_rows:
            end_paragraph()
            blocks.append(_Block("table", table_rows))
            i += len(table_rows)
            continue

        # A heading needs something under it; otherwise a short last line such as
        # 'Dr. Ahmed: 9 AM to 1 PM' would be taken for a heading and its text lost.
        has_more = any(lines[i + 1 :])
        heading = _heading(line, layout_allowed=has_more)
        if heading:
            end_paragraph()
            level, title = heading
            blocks.append(_Block("heading", [title], level=level))
        else:
            paragraph.append(line)
        i += 1

    end_paragraph()
    return blocks


def _normalize_bullet(line: str) -> str:
    """PDF bullets come out as odd glyphs (a symbol font's bullet is often U+007F).
    Turn a leading bullet glyph into '- ' so the line is not mistaken for a table row."""
    stripped = line.lstrip()
    if len(stripped) > 1 and stripped[1].isspace():
        glyph = stripped[0]
        if glyph in _BULLET_GLYPHS or unicodedata.category(glyph) in ("Cc", "Co"):
            return "- " + stripped[1:].strip()
    return line


def _cells(raw_line: str) -> list[str]:
    line = raw_line.strip()
    if "|" in line:
        cells = _PIPE_SPLIT.split(line.strip("|"))
    else:
        cells = _GAP_SPLIT.split(line)
    return [cell for cell in cells if cell]


def _table_at(raw_lines: list[str], start: int) -> list[str]:
    """Rows of the table starting at `start`: 2+ consecutive lines with the same number of
    cells (2 or more). Rows are returned as 'cell | cell | cell'."""
    first = _cells(raw_lines[start])
    if len(first) < 2:
        return []
    rows = [first]
    for raw in raw_lines[start + 1 :]:
        cells = _cells(raw)
        if len(cells) != len(first):
            break
        rows.append(cells)
    if len(rows) < 2:
        return []
    return [" | ".join(cells) for cells in rows]


def _heading(line: str, layout_allowed: bool) -> tuple[int, str] | None:
    match = _MARKDOWN_HEADING.match(line)
    if match:
        return len(match.group(1)), match.group(2)
    if layout_allowed and _looks_like_heading(line):
        return _HEURISTIC_LEVEL, line
    return None


def _looks_like_heading(line: str) -> bool:
    """For text without markup (PDFs): a short Title Case line with no closing punctuation,
    e.g. 'Consultation Fees', 'Fasting Blood Sugar (FBS)', 'HbA1c'."""
    words = line.split()
    if not words or len(words) > 8 or len(line) > 60:
        return False
    if line.endswith(_CLOSING_PUNCTUATION) or _BULLET.match(line):
        return False
    letters = sum(ch.isalpha() for ch in line)
    digits = sum(ch.isdigit() for ch in line)
    if letters < 3 or digits > 0.3 * (letters + digits):
        return False
    if not line[0].isupper():
        return False
    # Every longer word capitalised: 'Lab Test Rates' yes, 'Please arrive on time' no
    return all(word[0].isupper() for word in words if word[0].isalpha() and len(word) > 3)


# ── Blocks -> chunks ──
def _pack(
    blocks: list[_Block], title: str | None, page_number: int | None, max_chars: int
) -> list[TextChunk]:
    prefix = f"{title}\n" if title else ""
    budget = max(max_chars - len(prefix), 200)

    pieces: list[str] = []
    for block in blocks:
        if block.kind == "table":
            pieces.extend(_split_table(block.lines, budget))
        else:
            pieces.extend(_split_text(block.lines, budget))

    chunks: list[TextChunk] = []
    current = ""
    for piece in pieces:
        candidate = f"{current}\n\n{piece}" if current else piece
        if current and len(candidate) > budget:
            chunks.append(_make_chunk(prefix + current, page_number, title))
            current = piece
        else:
            current = candidate
    if current:
        chunks.append(_make_chunk(prefix + current, page_number, title))
    return chunks


def _split_table(rows: list[str], budget: int) -> list[str]:
    """Split between rows only, repeating the header row in every piece."""
    if len("\n".join(rows)) <= budget:
        return ["\n".join(rows)]
    header, body = rows[0], rows[1:]
    pieces: list[str] = []
    current = [header]
    for row in body:
        if len(current) > 1 and len("\n".join([*current, row])) > budget:
            pieces.append("\n".join(current))
            current = [header]
        current.append(row)
    pieces.append("\n".join(current))
    return pieces


def _split_text(lines: list[str], budget: int) -> list[str]:
    """Split between lines; only a single line longer than the budget is cut further."""
    pieces: list[str] = []
    current: list[str] = []
    for line in lines:
        for part in _split_long_line(line, budget):
            if current and len("\n".join([*current, part])) > budget:
                pieces.append("\n".join(current))
                current = []
            current.append(part)
    if current:
        pieces.append("\n".join(current))
    return pieces


def _split_long_line(line: str, budget: int) -> list[str]:
    if len(line) <= budget:
        return [line]
    parts: list[str] = []
    current = ""
    for unit in _SENTENCE_END.split(line):
        words = [unit] if len(unit) <= budget else unit.split()
        for word in words:
            while len(word) > budget:  # one enormous "word": hard cut
                parts.append(word[:budget])
                word = word[budget:]
            candidate = f"{current} {word}" if current else word
            if len(candidate) > budget:
                parts.append(current)
                current = word
            else:
                current = candidate
    if current:
        parts.append(current)
    return parts


def _make_chunk(content: str, page_number: int | None, title: str | None) -> TextChunk:
    return TextChunk(
        content=content,
        page_number=page_number,
        section_title=title,
        token_count=estimate_tokens(content),
    )


def estimate_tokens(text: str) -> int:
    """Rough count (about 4 characters a token) for stats; the model's own count may differ."""
    return max(1, math.ceil(len(text) / 4))
