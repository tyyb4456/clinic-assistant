"""Uploading, replacing and deleting a clinic's documents.

The session must already be scoped to the clinic (`set_tenant`). Every query also filters
by clinic_id: row-level security is the second layer, not the only one.
Processing (chunk + embed) happens afterwards in `ingestion.pipeline`.
"""

import asyncio
import hashlib
import uuid
from dataclasses import dataclass
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Document
from app.services.ingestion.loaders import MIME_TYPES, LoaderError, check_signature
from app.services.ingestion.pipeline import deactivate
from app.services.storage import upload_path

CATEGORIES = ("fees", "timings", "test_prep", "policies", "faq", "other")
MAX_TITLE_LENGTH = 200


class DocumentError(Exception):
    """A problem with the request. The message is shown to staff."""


class UnsupportedUpload(DocumentError):
    pass


class InvalidUpload(DocumentError):
    pass


class DocumentConflict(DocumentError):
    pass


@dataclass(frozen=True)
class UploadResult:
    document: Document
    duplicate: bool  # the same file is already active; nothing new was stored


def default_title(filename: str) -> str:
    stem = " ".join(Path(filename).stem.replace("_", " ").replace("-", " ").split())
    return (stem[:1].upper() + stem[1:]) if stem else "Untitled document"


async def save_upload(
    session: AsyncSession,
    clinic_id: uuid.UUID,
    *,
    data: bytes,
    filename: str,
    title: str | None,
    category: str,
    uploaded_by: uuid.UUID | None,
    replaces: Document | None = None,
) -> UploadResult:
    """Store the file and a `pending` document row. Does not process it."""
    filename = Path(filename or "").name[:255]
    extension = Path(filename).suffix.lower()
    if extension not in MIME_TYPES:
        supported = ", ".join(sorted(MIME_TYPES))
        raise UnsupportedUpload(f"Only these file types are supported: {supported}")
    if not data:
        raise InvalidUpload("The file is empty")
    try:
        check_signature(data, extension)
    except LoaderError as exc:
        raise InvalidUpload(str(exc)) from exc
    if category not in CATEGORIES:
        raise InvalidUpload(f"Category must be one of: {', '.join(CATEGORIES)}")

    if replaces is not None:
        await _check_can_replace(session, clinic_id, replaces)

    file_hash = hashlib.sha256(data).hexdigest()
    existing = await _active_with_hash(session, clinic_id, file_hash)
    if existing is not None:
        return UploadResult(existing, duplicate=True)

    title = " ".join((title or "").split())[:MAX_TITLE_LENGTH]
    if not title:
        title = replaces.title if replaces is not None else default_title(filename)

    path = upload_path(clinic_id, filename)
    await asyncio.to_thread(_write_file, path, data)

    document = Document(
        clinic_id=clinic_id,
        title=title,
        category=category,
        original_filename=filename,
        storage_path=path.as_posix(),
        mime_type=MIME_TYPES[extension],
        file_hash=file_hash,
        status="pending",
        version=replaces.version + 1 if replaces is not None else 1,
        replaces_document_id=replaces.id if replaces is not None else None,
        uploaded_by=uploaded_by,
    )
    session.add(document)
    try:
        await session.commit()
    except IntegrityError:
        # The same file was uploaded at the same moment by another request
        await session.rollback()
        path.unlink(missing_ok=True)
        existing = await _active_with_hash(session, clinic_id, file_hash)
        if existing is None:
            raise
        return UploadResult(existing, duplicate=True)
    return UploadResult(document, duplicate=False)


async def delete_document(session: AsyncSession, document: Document) -> None:
    """Soft delete: the document and its chunks leave search, but stay for history
    (past answers cite them). Uploading the same file again later works."""
    if not document.is_active:
        return
    await deactivate(session, document.clinic_id, document.id)
    await session.commit()


async def mark_for_retry(session: AsyncSession, document: Document) -> None:
    if not document.is_active:
        raise DocumentConflict("This document was deleted or replaced")
    if document.status != "failed":
        raise DocumentConflict("Only a document that failed to process can be retried")
    document.status = "pending"
    document.error_message = None
    await session.commit()


async def _check_can_replace(
    session: AsyncSession, clinic_id: uuid.UUID, replaces: Document
) -> None:
    if not replaces.is_active:
        raise DocumentConflict("This document was already deleted or replaced")
    in_progress = await session.scalar(
        select(Document.id).where(
            Document.clinic_id == clinic_id,
            Document.replaces_document_id == replaces.id,
            Document.is_active,
            Document.status.in_(("pending", "processing")),
        )
    )
    if in_progress is not None:
        raise DocumentConflict("A replacement for this document is already being processed")


async def _active_with_hash(
    session: AsyncSession, clinic_id: uuid.UUID, file_hash: str
) -> Document | None:
    return await session.scalar(
        select(Document).where(
            Document.clinic_id == clinic_id,
            Document.file_hash == file_hash,
            Document.is_active,
        )
    )


def _write_file(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
