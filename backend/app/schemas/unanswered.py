import uuid
from datetime import datetime
from typing import Literal, Self

from pydantic import BaseModel, ConfigDict, model_validator

Reason = Literal["not_in_docs", "low_confidence", "handed_off"]
Status = Literal["open", "resolved", "ignored"]


class UnansweredOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    sample_question: str
    language: str | None
    reason: Reason
    occurrences: int
    status: Status
    resolved_by_document_id: uuid.UUID | None
    resolved_by_document_title: str | None = None
    first_asked_at: datetime
    last_asked_at: datetime


class UnansweredUpdate(BaseModel):
    """Resolve (optionally naming the document that now answers it), ignore, or reopen."""

    model_config = ConfigDict(extra="forbid")

    status: Status
    resolved_by_document_id: uuid.UUID | None = None

    @model_validator(mode="after")
    def _document_only_when_resolved(self) -> Self:
        if self.resolved_by_document_id is not None and self.status != "resolved":
            raise ValueError("A document can only be linked when resolving")
        return self
