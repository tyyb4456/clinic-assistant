import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict

Category = Literal["fees", "timings", "test_prep", "policies", "faq", "other"]
Status = Literal["pending", "processing", "ready", "failed"]


class DocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    category: Category
    original_filename: str
    mime_type: str
    page_count: int | None
    status: Status
    error_message: str | None
    version: int
    is_active: bool
    replaces_document_id: uuid.UUID | None
    chunk_count: int = 0
    created_at: datetime
    updated_at: datetime


class UploadResponse(BaseModel):
    document: DocumentOut
    # True when this exact file is already active: nothing new was stored or processed
    duplicate: bool
