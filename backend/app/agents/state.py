"""What flows through the chat graph, and what each run is given."""

import operator
import uuid
from dataclasses import dataclass, field
from typing import Annotated, Literal, TypedDict

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.db.session import SessionLocal
from app.prompts import Prompts, get_prompts
from app.services.ingestion.embedder import Embedder
from app.services.llm import LLMCall, LLMClient
from app.services.retrieval.hybrid import RetrievedChunk

AnswerStatus = Literal["answered", "not_in_docs"]


class ChatState(TypedDict, total=False):
    question: str
    retrieved: list[RetrievedChunk]  # hybrid search results, best first
    context: list[RetrievedChunk]  # the ones that answer the question; these are cited
    answer: str
    answer_status: AnswerStatus
    llm_calls: Annotated[list[LLMCall], operator.add]  # every LLM call of this turn


@dataclass(frozen=True)
class ChatDeps:
    """Per-run context (LangGraph `context`). The clinic is fixed for the whole run."""

    clinic_id: uuid.UUID
    clinic_name: str
    handoff_contact: str | None
    llm: LLMClient
    embedder: Embedder
    prompts: Prompts = field(default_factory=get_prompts)
    session_factory: async_sessionmaker[AsyncSession] = SessionLocal
