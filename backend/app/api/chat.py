"""Patient chat: POST /c/{slug}/chat, answered over server-sent events.

The clinic comes from the URL slug and the conversation from the X-Session-Token header
(PatientConversation). HTTP only; the turn itself is in services/chat.py.

Events, in order:
    event: token   data: {"text": "..."}            (zero or more, the answer as it streams)
    event: done    data: {"message_id", "answer_status", "content", "citations": [...]}
or, if the answer could not be produced:
    event: error   data: {"detail": "..."}

GET /c/{slug}/messages returns the conversation so far, so the chat survives a page reload.
"""

import uuid
from collections.abc import AsyncIterable
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.sse import EventSourceResponse, ServerSentEvent
from sqlalchemy import select

from app.core.tenant import PatientContext, PatientConversation
from app.db.models import Chunk, Document, Message, MessageCitation
from app.db.session import DbSession
from app.schemas.chat import ChatRequest, CitationOut, MessageOut
from app.services import chat as service
from app.services.ingestion.embedder import Embedder, EmbeddingsNotConfigured, get_embedder
from app.services.llm import LLMClient, LLMNotConfigured, get_llm

router = APIRouter(prefix="/c/{slug}", tags=["patient"])

HISTORY_LIMIT = 200


def require_llm() -> LLMClient:
    try:
        return get_llm()
    except LLMNotConfigured as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Chat is not available") from exc


def require_query_embedder() -> Embedder:
    try:
        return get_embedder()
    except EmbeddingsNotConfigured as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Chat is not available") from exc


@router.post("/chat", response_class=EventSourceResponse)
async def chat(
    body: ChatRequest,
    ctx: PatientContext,
    conversation: PatientConversation,
    llm: Annotated[LLMClient, Depends(require_llm)],
    embedder: Annotated[Embedder, Depends(require_query_embedder)],
    session: DbSession,
) -> AsyncIterable[ServerSentEvent]:
    # The clinic and conversation are checked. Give the request's connection back to the
    # pool now: the turn uses short sessions of its own and may stream for a while.
    await session.close()
    async for event in service.run_turn(
        ctx.clinic_id, conversation.id, body.message, llm=llm, embedder=embedder
    ):
        yield ServerSentEvent(event=event.kind, data=event.data)


@router.get("/messages")
async def list_messages(
    ctx: PatientContext, conversation: PatientConversation, session: DbSession
) -> list[MessageOut]:
    """This session's messages, oldest first (the most recent HISTORY_LIMIT)."""
    latest = (
        select(Message)
        .where(Message.clinic_id == ctx.clinic_id, Message.conversation_id == conversation.id)
        # On a tie, 'assistant' sorts first here, so after reversing the question comes first
        .order_by(Message.created_at.desc(), Message.role.asc())
        .limit(HISTORY_LIMIT)
    )
    messages = list(reversed((await session.scalars(latest)).all()))

    citations: dict[uuid.UUID, list[CitationOut]] = {m.id: [] for m in messages}
    if messages:
        rows = await session.execute(
            select(
                MessageCitation.message_id,
                MessageCitation.rank,
                Chunk.id,
                Chunk.document_id,
                Document.title,
                Chunk.page_number,
                Chunk.section_title,
            )
            .join(Chunk, Chunk.id == MessageCitation.chunk_id)
            .join(Document, Document.id == Chunk.document_id)
            .where(
                MessageCitation.clinic_id == ctx.clinic_id,
                MessageCitation.message_id.in_(citations),
            )
            .order_by(MessageCitation.message_id, MessageCitation.rank)
        )
        for message_id, rank, chunk_id, document_id, title, page, section in rows:
            citations[message_id].append(
                CitationOut(
                    rank=rank,
                    chunk_id=chunk_id,
                    document_id=document_id,
                    document_title=title,
                    page_number=page,
                    section_title=section,
                )
            )

    return [
        MessageOut(
            id=m.id,
            role=m.role,
            content=m.content,
            created_at=m.created_at,
            answer_status=m.answer_status,
            intent=m.intent,
            language=m.language,
            citations=citations[m.id],
        )
        for m in messages
    ]
