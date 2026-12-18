"""Load -> chunk -> embed -> store, for one uploaded document.

Runs as clinic_app with the clinic set (row-level security applies), from a background
task or a script. The document goes pending -> processing -> ready | failed.

The slow part (embedding) runs with no transaction open. Storing is one transaction:
the new chunks, `status = ready`, and, for a replacement, switching the old version and
its chunks to inactive. Patients therefore see either the old fee list or the new one,
never both and never neither.
"""

import asyncio
import logging
import uuid
from pathlib import Path

from sqlalchemy import delete, insert, update
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.db.models import Chunk, Document
from app.db.session import SessionLocal, set_tenant
from app.services.ingestion.chunker import TextChunk, chunk_pages
from app.services.ingestion.embedder import Embedder, EmbeddingError
from app.services.ingestion.loaders import LoaderError, load_file

log = logging.getLogger(__name__)

UNEXPECTED_ERROR = "Processing failed because of an unexpected error. Try again."
DELETED_WHILE_PROCESSING = "The document was deleted before processing finished."


async def ingest_document(
    clinic_id: uuid.UUID,
    document_id: uuid.UUID,
    embedder: Embedder,
    session_factory: async_sessionmaker[AsyncSession] = SessionLocal,
) -> str | None:
    """Process one document. Returns its final status, or None if there was nothing to do."""
    async with session_factory() as session:
        await set_tenant(session, clinic_id)
        document = await session.get(Document, document_id)
        if document is None or not document.is_active or document.status == "ready":
            return None
        document.status = "processing"
        document.error_message = None
        await session.commit()

        try:
            loaded = await asyncio.to_thread(load_file, Path(document.storage_path))
            chunks = chunk_pages(loaded.pages)
            if not chunks:
                raise LoaderError("No text found to index")
            vectors = await embedder.embed_documents(
                [embedding_text(document.title, chunk) for chunk in chunks]
            )
            return await _store(session, document_id, loaded.page_count, chunks, vectors)
        except (LoaderError, EmbeddingError) as exc:
            log.warning("Ingestion of document %s failed: %s", document_id, exc)
            return await _fail(session, document_id, str(exc))
        except Exception:
            log.exception("Ingestion of document %s failed", document_id)
            return await _fail(session, document_id, UNEXPECTED_ERROR)


def embedding_text(document_title: str, chunk: TextChunk) -> str:
    """What gets embedded: the document title gives a short chunk its context."""
    return f"{document_title}\n{chunk.content}"


async def _store(
    session: AsyncSession,
    document_id: uuid.UUID,
    page_count: int | None,
    chunks: list[TextChunk],
    vectors: list[list[float]],
) -> str:
    # Lock the row: a delete or another replacement waits until this transaction ends
    document = await session.get(
        Document, document_id, with_for_update=True, populate_existing=True
    )
    if document is None or not document.is_active:
        await session.rollback()
        return await _fail(session, document_id, DELETED_WHILE_PROCESSING)

    # A retry after a failure may find chunks from the earlier attempt
    await session.execute(delete(Chunk).where(Chunk.document_id == document_id))
    await session.execute(
        insert(Chunk),
        [
            {
                "clinic_id": document.clinic_id,
                "document_id": document_id,
                "chunk_index": index,
                "content": chunk.content,
                "page_number": chunk.page_number,
                "section_title": chunk.section_title,
                "token_count": chunk.token_count,
                "embedding": vector,
            }
            for index, (chunk, vector) in enumerate(zip(chunks, vectors, strict=True))
        ],
    )
    document.status = "ready"
    document.page_count = page_count
    document.error_message = None

    if document.replaces_document_id is not None:
        await deactivate(session, document.clinic_id, document.replaces_document_id)

    await session.commit()
    log.info("Document %s ready: %d chunks", document_id, len(chunks))
    return "ready"


async def deactivate(session: AsyncSession, clinic_id: uuid.UUID, document_id: uuid.UUID) -> None:
    """Take a document and its chunks out of search. Call inside the caller's transaction."""
    await session.execute(
        update(Document)
        .where(Document.clinic_id == clinic_id, Document.id == document_id)
        .values(is_active=False)
    )
    await session.execute(
        update(Chunk)
        .where(Chunk.clinic_id == clinic_id, Chunk.document_id == document_id)
        .values(is_active=False)
    )


async def _fail(session: AsyncSession, document_id: uuid.UUID, message: str) -> str:
    await session.rollback()
    await session.execute(
        update(Document)
        .where(Document.id == document_id)
        .values(status="failed", error_message=message)
    )
    await session.commit()
    return "failed"
