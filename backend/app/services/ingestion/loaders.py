"""Turn an uploaded file into plain text, page by page.

The text keeps the structure the chunker needs:
- headings as Markdown (`# Title`, `## Section`) where the format has them (DOCX, TXT)
- table rows on one line, cells separated by ` | `
- blank lines between paragraphs

PDFs have no heading or table markup; the chunker finds those from the layout.
"""

import io
from dataclasses import dataclass
from pathlib import Path

from docx import Document as DocxDocument
from docx.table import Table
from docx.text.paragraph import Paragraph
from pypdf import PdfReader
from pypdf.errors import PdfReadError

# Formats we can read now. Images (PNG/JPG) need OCR, which comes later.
MIME_TYPES = {
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".txt": "text/plain",
}


class LoaderError(ValueError):
    """The file cannot be read. The message is shown to staff."""


@dataclass(frozen=True)
class Page:
    number: int | None  # 1-based for PDFs; None for formats without pages
    text: str


@dataclass(frozen=True)
class LoadedFile:
    pages: list[Page]
    page_count: int | None


def load_file(path: Path) -> LoadedFile:
    return load_bytes(path.read_bytes(), path.suffix.lower())


def load_bytes(data: bytes, extension: str) -> LoadedFile:
    if extension == ".pdf":
        loaded = _load_pdf(data)
    elif extension == ".docx":
        loaded = LoadedFile(pages=[Page(None, _load_docx(data))], page_count=None)
    elif extension == ".txt":
        loaded = LoadedFile(pages=[Page(None, _load_txt(data))], page_count=None)
    else:
        raise LoaderError(f"{extension or 'This file type'} files are not supported yet")

    if not any(page.text.strip() for page in loaded.pages):
        if extension == ".pdf":
            raise LoaderError(
                "No text found in this PDF. Scanned PDFs need OCR, which is not supported yet."
            )
        raise LoaderError("The file has no text")
    return loaded


def check_signature(data: bytes, extension: str) -> None:
    """Reject a file whose content does not match its extension (e.g. an .exe named .pdf)."""
    if extension == ".pdf" and not data.startswith(b"%PDF-"):
        raise LoaderError("This file is not a valid PDF")
    if extension == ".docx" and not data.startswith(b"PK\x03\x04"):
        raise LoaderError("This file is not a valid Word (.docx) document")
    if extension == ".txt":
        _load_txt(data)


# ── PDF ──
def _load_pdf(data: bytes) -> LoadedFile:
    try:
        reader = PdfReader(io.BytesIO(data))
        if reader.is_encrypted:
            raise LoaderError("This PDF is password-protected. Upload a copy without a password.")
        # Layout mode keeps table columns apart with runs of spaces, so a table row stays
        # one line and the chunker can recognise it.
        pages = [
            Page(number, page.extract_text(extraction_mode="layout") or "")
            for number, page in enumerate(reader.pages, start=1)
        ]
    except PdfReadError as exc:
        raise LoaderError("This PDF could not be read. It may be damaged.") from exc
    return LoadedFile(pages=pages, page_count=len(pages))


# ── DOCX ──
def _load_docx(data: bytes) -> str:
    try:
        document = DocxDocument(io.BytesIO(data))
    except Exception as exc:  # python-docx raises several unrelated types for bad files
        raise LoaderError("This Word document could not be read. It may be damaged.") from exc

    blocks: list[str] = []
    for item in document.iter_inner_content():
        if isinstance(item, Paragraph):
            line = _docx_paragraph(item)
            if line:
                blocks.append(line)
        elif isinstance(item, Table):
            rows = _docx_table(item)
            if rows:
                blocks.append("\n".join(rows))
    return "\n\n".join(blocks)


def _docx_paragraph(paragraph: Paragraph) -> str:
    text = paragraph.text.strip()
    if not text:
        return ""
    style = (paragraph.style.name if paragraph.style is not None else "") or ""
    if style == "Title":
        return f"# {text}"
    if style.startswith("Heading"):
        level = style.removeprefix("Heading").strip()
        depth = int(level) if level.isdigit() else 1
        return f"{'#' * min(depth + 1, 6)} {text}"
    if style.startswith("List"):
        return f"- {text}"
    return text


def _docx_table(table: Table) -> list[str]:
    rows = []
    for row in table.rows:
        cells: list[str] = []
        previous = None
        for cell in row.cells:
            if previous is not None and cell._tc is previous:  # a merged cell repeats
                continue
            previous = cell._tc
            cells.append(" ".join(cell.text.split()))
        if any(cells):
            rows.append(" | ".join(cells))
    return rows


# ── TXT ──
def _load_txt(data: bytes) -> str:
    try:
        return data.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise LoaderError("Text files must be saved as UTF-8") from exc
