"""The documents behind an answer: what a patient sees when they open a source.

    GET /c/{slug}/messages/{message_id}/sources/{document_id}        the cited passages
    GET /c/{slug}/messages/{message_id}/sources/{document_id}/file   the original file

A patient can open a document only through an answer of their own conversation that cites
it. Anything else (another session's message, a document the answer doesn't cite, another
clinic) is 404, so nobody can browse a clinic's files by guessing. A document the clinic
has since deleted or replaced is 410: staff took it down, so it is no longer handed out.
"""

import asyncio
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse
from sqlalchemy import select

from app.core.tenant import PatientContext, PatientConversation
from app.db.models import Chunk, Document, Message, MessageCitation
from app.db.session import DbSession
from app.schemas.chat import SourceOut, SourcePassage

router = APIRouter(prefix="/c/{slug}/messages/{message_id}/sources/{document_id}", tags=["patient"])

# Browsers can show these; a Word file is downloaded
INLINE_TYPES = frozenset({"application/pdf", "text/plain"})


@dataclass(frozen=True)
class CitedSource:
    document: Document
    chunks: list[Chunk]


async def get_cited_source(
    message_id: uuid.UUID,
    document_id: uuid.UUID,
    ctx: PatientContext,
    conversation: PatientConversation,
    session: DbSession,
) -> CitedSource:
    rows = (
        await session.execute(
            select(Document, Chunk)
            .join(Chunk, Chunk.document_id == Document.id)
            .join(MessageCitation, MessageCitation.chunk_id == Chunk.id)
            .join(Message, Message.id == MessageCitation.message_id)
            .where(
                Document.clinic_id == ctx.clinic_id,
                Chunk.clinic_id == ctx.clinic_id,
                MessageCitation.clinic_id == ctx.clinic_id,
                Message.clinic_id == ctx.clinic_id,
                Message.conversation_id == conversation.id,
                Message.id == message_id,
                Document.id == document_id,
            )
            .order_by(MessageCitation.rank)
        )
    ).all()
    if not rows:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Source not found")
    document = rows[0][0]
    if not document.is_active:
        raise HTTPException(
            status.HTTP_410_GONE, "The clinic has since updated or removed this document"
        )
    return CitedSource(document, [chunk for _, chunk in rows])


Source = Annotated[CitedSource, Depends(get_cited_source)]


@router.get("")
async def get_source(source: Source) -> SourceOut:
    document = source.document
    return SourceOut(
        document_id=document.id,
        document_title=document.title,
        original_filename=document.original_filename,
        mime_type=document.mime_type,
        passages=[
            SourcePassage(
                chunk_id=chunk.id,
                page_number=chunk.page_number,
                section_title=chunk.section_title,
                content=chunk.content,
            )
            for chunk in source.chunks
        ],
    )


@router.get("/file", response_class=FileResponse)
async def get_source_file(source: Source) -> FileResponse:
    document = source.document
    path = Path(document.storage_path)
    if not await asyncio.to_thread(path.is_file):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "The file is not available")
    inline = document.mime_type in INLINE_TYPES
    return FileResponse(
        path,
        media_type=document.mime_type,
        filename=document.original_filename,
        content_disposition_type="inline" if inline else "attachment",
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
    )
