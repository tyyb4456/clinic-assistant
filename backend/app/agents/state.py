"""What flows through the chat graph, and what each run is given."""

import operator
import uuid
from dataclasses import dataclass, field
from typing import Annotated, Literal, TypedDict

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.db.session import SessionLocal
from app.prompts import Prompts, Replies, get_prompts, get_replies
from app.services.ingestion.embedder import Embedder
from app.services.language import Language
from app.services.llm import LLMCall, LLMClient
from app.services.retrieval.hybrid import TOP_K, RetrievedChunk

AnswerStatus = Literal["answered", "not_in_docs", "handed_off", "refused"]
Intent = Literal["info", "booking", "medical_advice", "emergency", "smalltalk", "unknown"]
INTENTS: tuple[Intent, ...] = (
    "info",
    "booking",
    "medical_advice",
    "emergency",
    "smalltalk",
    "unknown",
)


class ChatState(TypedDict, total=False):
    question: str
    language: Language  # the patient's language; every reply is written in it
    language_confident: bool  # False: the word lists could not tell; the LLM decides
    intent: Intent
    refused: bool  # the message tried to change the assistant's rules
    english_question: str | None  # English rewrite for retrieval; None if not needed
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
    emergency_message: str | None = None
    default_language: Language = "en"
    # Retrieve with the English rewrite as well as the question as written. Off = Phase 2
    # behaviour (for comparing in evals).
    english_rewrite: bool = True
    # How many chunks retrieval passes to the grader (evals compare settings; chat: TOP_K)
    top_k: int = TOP_K
    prompts: Prompts = field(default_factory=get_prompts)
    replies: Replies = field(default_factory=get_replies)
    session_factory: async_sessionmaker[AsyncSession] = SessionLocal
