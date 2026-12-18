"""Prompts live here as files, so they can be changed without touching code.

Placeholders are written {{name}}. They are filled with `render`, which fails loudly if a
placeholder has no value (a typo in a prompt file must not reach a patient).
"""

import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

PROMPT_DIR = Path(__file__).resolve().parent
_PLACEHOLDER = re.compile(r"\{\{(\w+)\}\}")


@dataclass(frozen=True)
class Prompts:
    system: str
    grade: str
    answer: str
    not_in_docs: str


@lru_cache
def get_prompts() -> Prompts:
    """Read every prompt file once. Called at startup, so a missing file stops the app."""
    return Prompts(
        **{
            name: (PROMPT_DIR / f"{name}.md").read_text(encoding="utf-8").strip()
            for name in Prompts.__dataclass_fields__
        }
    )


def render(template: str, **values: str) -> str:
    missing = set(_PLACEHOLDER.findall(template)) - values.keys()
    if missing:
        raise KeyError(f"No value for prompt placeholder(s): {', '.join(sorted(missing))}")
    return _PLACEHOLDER.sub(lambda m: values[m.group(1)], template)
