"""Pieces shared by the grade and answer prompts."""

from app.agents.state import ChatState
from app.services.language import Language
from app.services.retrieval.hybrid import RetrievedChunk

LANGUAGE_NAMES: dict[Language, str] = {
    "en": "English",
    "ur": "Urdu, in Urdu script (اردو)",
    "roman_ur": "Roman Urdu (Urdu written in English letters, like the patient's message)",
}


def format_passages(chunks: list[RetrievedChunk]) -> str:
    """Numbered passages for a prompt: [1] (Fee Schedule, page 1) ..."""
    blocks = []
    for number, chunk in enumerate(chunks, start=1):
        source = chunk.document_title
        if chunk.page_number is not None:
            source += f", page {chunk.page_number}"
        blocks.append(f"[{number}] ({source})\n{chunk.content.strip()}")
    return "\n\n".join(blocks)


def english_hint(state: ChatState) -> str:
    """A line giving the English rewrite of a non-English question, or nothing."""
    english = state.get("english_question")
    return f"\nIn English: {english}\n" if english else ""
