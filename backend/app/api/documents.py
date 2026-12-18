"""Staff document endpoints: upload, list, get, replace, retry, delete.

The clinic comes from the Clerk token (StaffContext). HTTP only; the logic lives in
services/documents.py and services/ingestion/.
"""

import uuid
from typing import Annotated

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    Form,
    HTTPException,
    Response,
    UploadFile,
    status,
)
from sqlalchemy import func, select

from app.core.config import get_settings
from app.core.tenant import StaffContext, TenantContext, get_or_404
from app.db.models import Chunk, Document
from app.db.session import DbSession
from app.schemas.documents import Category, DocumentOut, UploadResponse
from app.services import documents as service
from app.services.ingestion.embedder import Embedder, EmbeddingsNotConfigured, get_embedder
from app.workers.ingest_task import run_ingestion

router = APIRouter(prefix="/admin/documents", tags=["documents"])


def require_embedder() -> Embedder:
    try:
        return get_embedder()
    except EmbeddingsNotConfigured as exc:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, "Document processing is not configured"
        ) from exc


EmbedderDep = Annotated[Embedder, Depends(require_embedder)]
Title = Annotated[str | None, Form(max_length=service.MAX_TITLE_LENGTH)]

_ERROR_STATUS = {
    service.UnsupportedUpload: status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
    service.InvalidUpload: status.HTTP_422_UNPROCESSABLE_CONTENT,
    service.DocumentConflict: status.HTTP_409_CONFLICT,
}


def _http_error(exc: service.DocumentError) -> HTTPException:
    return HTTPException(_ERROR_STATUS.get(type(exc), status.HTTP_400_BAD_REQUEST), str(exc))


async def _read_limited(file: UploadFile) -> bytes:
    limit = get_settings().max_upload_mb * 1024 * 1024
    data = await file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(
            status.HTTP_413_CONTENT_TOO_LARGE,
            f"Files can be at most {get_settings().max_upload_mb} MB",
        )
    return data


async def _with_chunk_counts(session: DbSession, ctx: TenantContext, *conditions) -> list:
    chunk_count = (
        select(func.count(Chunk.id))
        .where(Chunk.clinic_id == ctx.clinic_id, Chunk.document_id == Document.id)
        .scalar_subquery()
    )
    rows = await session.execute(
        select(Document, chunk_count)
        .where(Document.clinic_id == ctx.clinic_id, *conditions)
        .order_by(Document.created_at.desc())
    )
    return [
        DocumentOut.model_validate(document).model_copy(update={"chunk_count": count})
        for document, count in rows.all()
    ]


async def _one(session: DbSession, ctx: TenantContext, document_id: uuid.UUID) -> DocumentOut:
    await get_or_404(session, ctx, Document, document_id)
    (document,) = await _with_chunk_counts(session, ctx, Document.id == document_id)
    return document


async def _upload(
    ctx: TenantContext,
    session: DbSession,
    background: BackgroundTasks,
    response: Response,
    embedder: Embedder,
    file: UploadFile,
    title: str | None,
    category: str,
    replaces: Document | None = None,
) -> UploadResponse:
    data = await _read_limited(file)
    try:
        result = await service.save_upload(
            session,
            ctx.clinic_id,
            data=data,
            filename=file.filename or "",
            title=title,
            category=category,
            uploaded_by=ctx.user_id,
            replaces=replaces,
        )
    except service.DocumentError as exc:
        raise _http_error(exc) from exc

    if result.duplicate:
        response.status_code = status.HTTP_200_OK
    else:
        background.add_task(run_ingestion, ctx.clinic_id, result.document.id, embedder)
    return UploadResponse(
        document=await _one(session, ctx, result.document.id), duplicate=result.duplicate
    )


@router.post("", status_code=status.HTTP_202_ACCEPTED)
async def upload_document(
    ctx: StaffContext,
    session: DbSession,
    background: BackgroundTasks,
    response: Response,
    embedder: EmbedderDep,
    file: UploadFile,
    title: Title = None,
    category: Annotated[Category, Form()] = "other",
) -> UploadResponse:
    """Upload a document. 202: stored and queued for processing (poll GET /{id} for the
    status). 200 with `duplicate: true`: this exact file is already uploaded."""
    return await _upload(ctx, session, background, response, embedder, file, title, category)


@router.get("")
async def list_documents(
    ctx: StaffContext, session: DbSession, include_inactive: bool = False
) -> list[DocumentOut]:
    """Active documents, newest first. `include_inactive` adds replaced and deleted ones."""
    conditions = () if include_inactive else (Document.is_active,)
    return await _with_chunk_counts(session, ctx, *conditions)


@router.get("/{document_id}")
async def get_document(
    document_id: uuid.UUID, ctx: StaffContext, session: DbSession
) -> DocumentOut:
    return await _one(session, ctx, document_id)


@router.post("/{document_id}/replace", status_code=status.HTTP_202_ACCEPTED)
async def replace_document(
    document_id: uuid.UUID,
    ctx: StaffContext,
    session: DbSession,
    background: BackgroundTasks,
    response: Response,
    embedder: EmbedderDep,
    file: UploadFile,
    title: Title = None,
    category: Annotated[Category | None, Form()] = None,
) -> UploadResponse:
    """Upload a new version. The old version keeps answering questions until the new one
    is ready; then both switch in one transaction. Title and category default to the old
    version's."""
    old = await get_or_404(session, ctx, Document, document_id)
    return await _upload(
        ctx,
        session,
        background,
        response,
        embedder,
        file,
        title,
        category or old.category,
        replaces=old,
    )


@router.post("/{document_id}/retry", status_code=status.HTTP_202_ACCEPTED)
async def retry_document(
    document_id: uuid.UUID,
    ctx: StaffContext,
    session: DbSession,
    background: BackgroundTasks,
    embedder: EmbedderDep,
) -> DocumentOut:
    """Process a failed document again, e.g. after the embedding service was rate limited."""
    document = await get_or_404(session, ctx, Document, document_id)
    try:
        await service.mark_for_retry(session, document)
    except service.DocumentError as exc:
        raise _http_error(exc) from exc
    background.add_task(run_ingestion, ctx.clinic_id, document.id, embedder)
    return await _one(session, ctx, document.id)


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_document(document_id: uuid.UUID, ctx: StaffContext, session: DbSession) -> None:
    """Remove a document from search. It stays in the history (include_inactive)."""
    document = await get_or_404(session, ctx, Document, document_id)
    await service.delete_document(session, document)
