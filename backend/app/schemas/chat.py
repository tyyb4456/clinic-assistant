import uuid
from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, StringConstraints

MAX_MESSAGE_LENGTH = 1000


class ChatRequest(BaseModel):
    message: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=MAX_MESSAGE_LENGTH)
    ]


class TranscriptOut(BaseModel):
    """A voice note as text. Empty when nobody spoke."""

    text: str


class CitationOut(BaseModel):
    """One source of an answer, as in the `done` event."""

    rank: int
    chunk_id: uuid.UUID
    document_id: uuid.UUID
    document_title: str
    page_number: int | None
    section_title: str | None


class SourcePassage(BaseModel):
    """A piece of a document that an answer was written from."""

    chunk_id: uuid.UUID
    page_number: int | None
    section_title: str | None
    content: str


class SourceOut(BaseModel):
    """A cited document, for the source viewer. The file itself is at `.../file`."""

    document_id: uuid.UUID
    document_title: str
    original_filename: str
    mime_type: str
    passages: list[SourcePassage]  # only those this answer cites, best first


class MessageOut(BaseModel):
    """A message of the patient's conversation, for showing the chat again after a reload."""

    id: uuid.UUID
    role: Literal["user", "assistant"]
    content: str
    created_at: datetime
    answer_status: str | None  # assistant only
    intent: str | None
    language: str | None
    citations: list[CitationOut]
