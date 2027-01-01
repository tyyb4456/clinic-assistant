"""Prompts live here as files, so they can be changed without touching code.

Placeholders are written {{name}}. They are filled with `render`, which fails loudly if a
placeholder has no value (a typo in a prompt file must not reach a patient).

`replies.toml` holds the fixed replies (not in the docs, emergency, medical advice,
refused, small talk) in every language; `get_replies()` checks each has all of them.
"""

import re
import tomllib
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from app.services.language import LANGUAGES, Language

PROMPT_DIR = Path(__file__).resolve().parent
_PLACEHOLDER = re.compile(r"\{\{(\w+)\}\}")


@dataclass(frozen=True)
class Prompts:
    system: str
    safety: str
    grade: str
    answer: str
    judge: str  # evals/judge.py, not the chat
    judge_context: str  # evals/judge.py: was the right text found, is the answer based on it
    transcribe: str  # voice notes


@lru_cache
def get_prompts() -> Prompts:
    """Read every prompt file once. Called at startup, so a missing file stops the app."""
    return Prompts(
        **{
            name: (PROMPT_DIR / f"{name}.md").read_text(encoding="utf-8").strip()
            for name in Prompts.__dataclass_fields__
        }
    )


class Replies:
    """Fixed patient replies: `replies.get("not_in_docs", "ur", contact_line=...)`."""

    NAMES = (
        "contact",
        "no_contact",
        "not_in_docs",
        "emergency",
        "emergency_contact",
        "medical_advice",
        "refused",
        "smalltalk",
    )

    def __init__(self, table: dict[str, dict[str, str]]) -> None:
        problems = [
            f"{name}.{language}"
            for name in self.NAMES
            for language in LANGUAGES
            if not str(table.get(name, {}).get(language, "")).strip()
        ]
        if problems:
            raise ValueError(f"replies.toml is missing: {', '.join(problems)}")
        self._table = {n: {lang: table[n][lang].strip() for lang in LANGUAGES} for n in self.NAMES}

    def get(self, name: str, language: Language, **values: str) -> str:
        return render(self._table[name][language], **values)

    def contact_line(self, language: Language, contact: str | None) -> str:
        if contact:
            return self.get("contact", language, contact=contact)
        return self.get("no_contact", language)


@lru_cache
def get_replies() -> Replies:
    """Read replies.toml once. Called at startup, so a missing reply stops the app."""
    with (PROMPT_DIR / "replies.toml").open("rb") as f:
        return Replies(tomllib.load(f))


def render(template: str, **values: str) -> str:
    missing = set(_PLACEHOLDER.findall(template)) - values.keys()
    if missing:
        raise KeyError(f"No value for prompt placeholder(s): {', '.join(sorted(missing))}")
    return _PLACEHOLDER.sub(lambda m: values[m.group(1)], template)
