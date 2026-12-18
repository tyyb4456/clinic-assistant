"""Patient chat: POST /c/{slug}/chat, answered over server-sent events.

The clinic comes from the URL slug and the conversation from the X-Session-Token header
(PatientConversation). HTTP only; the turn itself is in services/chat.py.

Events, in order:
    event: token   data: {"text": "..."}            (zero or more, the answer as it streams)
    event: done    data: {"message_id", "answer_status", "content", "citations": [...]}
or, if the answer could not be produced:
    event: error   data: {"detail": "..."}
"""

from collections.abc import AsyncIterable
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.sse import EventSourceResponse, ServerSentEvent

from app.core.tenant import PatientContext, PatientConversation
from app.db.session import DbSession
from app.schemas.chat import ChatRequest
from app.services import chat as service
from app.services.ingestion.embedder import Embedder, EmbeddingsNotConfigured, get_embedder
from app.services.llm import LLMClient, LLMNotConfigured, get_llm

router = APIRouter(prefix="/c/{slug}", tags=["patient"])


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
