"""One chat turn: save the question, run the graph (streaming its tokens), save the answer.

Each database step uses its own short session, scoped to the clinic with set_tenant, so no
transaction stays open while the LLM is answering. The answer, its citations, the
language and intent of both messages and, for a question that was not answered from the
documents (not_in_docs or handed_off), the entry in `unanswered_questions` are saved in one
transaction. A handoff also emails the clinic (services/alerts.py).

If the patient disconnects mid-answer, the question is saved and the answer is not.
"""

import logging
import re
import time
import uuid
from collections.abc import AsyncIterator
from dataclasses import dataclass
from decimal import Decimal
from typing import Any

from sqlalchemy import case, func, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.agents.graph import build_graph
from app.agents.state import ChatDeps, ChatState
from app.db.models import Clinic, Conversation, Message, MessageCitation, UnansweredQuestion
from app.db.session import SessionLocal, set_tenant
from app.services import alerts
from app.services.ingestion.embedder import Embedder, EmbeddingError
from app.services.language import LANGUAGES
from app.services.llm import LLMCall, LLMClient, LLMError

log = logging.getLogger(__name__)

SAMPLE_MAX_LENGTH = 500
FAILED_REPLY = "Sorry, something went wrong on our side. Please try again in a moment."
# Replies the owner should see in the unanswered list; the status is also the reason
LOGGED_STATUSES = frozenset({"not_in_docs", "handed_off"})


@dataclass(frozen=True)
class ChatEvent:
    """One server-sent event: `token` (part of the answer), `done` or `error`."""

    kind: str
    data: dict[str, Any]


async def run_turn(
    clinic_id: uuid.UUID,
    conversation_id: uuid.UUID,
    question: str,
    *,
    llm: LLMClient,
    embedder: Embedder,
    session_factory: async_sessionmaker[AsyncSession] = SessionLocal,
) -> AsyncIterator[ChatEvent]:
    started = time.perf_counter()
    async with session_factory() as session:
        await set_tenant(session, clinic_id)
        clinic = await session.get_one(Clinic, clinic_id)
        deps = ChatDeps(
            clinic_id=clinic_id,
            clinic_name=clinic.name,
            handoff_contact=clinic.handoff_contact,
            emergency_message=clinic.emergency_message,
            default_language=(
                clinic.default_language if clinic.default_language in LANGUAGES else "en"
            ),
            llm=llm,
            embedder=embedder,
            session_factory=session_factory,
        )
        question_id = uuid.uuid4()
        session.add(
            Message(
                id=question_id,
                clinic_id=clinic_id,
                conversation_id=conversation_id,
                role="user",
                content=question,
            )
        )
        await _touch_conversation(session, clinic_id, conversation_id)
        await session.commit()

    final: ChatState = {}
    try:
        async for mode, payload in build_graph().astream(
            {"question": question}, context=deps, stream_mode=["custom", "values"]
        ):
            if mode == "custom":
                yield ChatEvent("token", {"text": payload["token"]})
            else:
                final = payload
    except (LLMError, EmbeddingError) as exc:
        log.warning("Chat turn failed for conversation %s: %s", conversation_id, exc)
        detail = str(exc) if isinstance(exc, LLMError) else FAILED_REPLY
        yield ChatEvent("error", {"detail": detail})
        return
    except Exception:
        log.exception("Chat turn failed for conversation %s", conversation_id)
        yield ChatEvent("error", {"detail": FAILED_REPLY})
        return

    latency_ms = round((time.perf_counter() - started) * 1000)
    async with session_factory() as session:
        await set_tenant(session, clinic_id)
        message = await _save_answer(
            session, clinic_id, conversation_id, question_id, question, final, latency_ms
        )
        alert_due = bool(clinic.notification_email) and await alerts.is_due(session, message)
        await session.commit()

    # After the commit, and in the background: the patient never waits for an email
    if alert_due:
        alerts.send_handoff_alert(
            clinic.notification_email,
            clinic_id=clinic_id,
            clinic_name=clinic.name,
            intent=final.get("intent"),
            masked_question=mask_identifiers(question),
            handoff_contact=clinic.handoff_contact,
        )

    yield ChatEvent(
        "done",
        {
            "message_id": str(message.id),
            "answer_status": final["answer_status"],
            "intent": final.get("intent"),
            "language": final.get("language"),
            "content": final["answer"],
            "citations": [
                {
                    "rank": rank,
                    "chunk_id": str(chunk.id),
                    "document_id": str(chunk.document_id),
                    "document_title": chunk.document_title,
                    "page_number": chunk.page_number,
                    "section_title": chunk.section_title,
                }
                for rank, chunk in enumerate(final.get("context", []), start=1)
            ],
        },
    )


async def _save_answer(
    session: AsyncSession,
    clinic_id: uuid.UUID,
    conversation_id: uuid.UUID,
    question_id: uuid.UUID,
    question: str,
    final: ChatState,
    latency_ms: int,
) -> Message:
    calls = final.get("llm_calls", [])
    language, intent = final.get("language"), final.get("intent")
    # The question's language and intent are known only now; both messages carry them
    await session.execute(
        update(Message)
        .where(Message.clinic_id == clinic_id, Message.id == question_id)
        .values(language=language, intent=intent)
    )
    message = Message(
        clinic_id=clinic_id,
        conversation_id=conversation_id,
        role="assistant",
        content=final["answer"],
        language=language,
        intent=intent,
        answer_status=final["answer_status"],
        model=calls[-1].model if calls else None,
        input_tokens=_total(c.input_tokens for c in calls),
        output_tokens=_total(c.output_tokens for c in calls),
        cost_usd=_total_cost(calls),
        latency_ms=latency_ms,
    )
    session.add(message)
    await session.flush()

    for rank, chunk in enumerate(final.get("context", []), start=1):
        session.add(
            MessageCitation(
                clinic_id=clinic_id,
                message_id=message.id,
                chunk_id=chunk.id,
                rank=rank,
                score=chunk.score,
            )
        )
    if final["answer_status"] in LOGGED_STATUSES:
        await log_unanswered(
            session, clinic_id, question, reason=final["answer_status"], language=language
        )
    await _touch_conversation(session, clinic_id, conversation_id)
    return message


async def log_unanswered(
    session: AsyncSession,
    clinic_id: uuid.UUID,
    question: str,
    *,
    reason: str,
    language: str | None = None,
) -> None:
    """Add the question to the owner's list, or count one more ask of it.

    A question the owner marked resolved that still can't be answered goes back to open.
    An ignored one stays ignored."""
    reopened = UnansweredQuestion.status == "resolved"
    await session.execute(
        insert(UnansweredQuestion)
        .values(
            clinic_id=clinic_id,
            question_normalized=normalize_question(question),
            sample_question=mask_identifiers(question.strip())[:SAMPLE_MAX_LENGTH],
            language=language,
            reason=reason,
        )
        .on_conflict_do_update(
            constraint="uq_unanswered_question",
            set_={
                "occurrences": UnansweredQuestion.occurrences + 1,
                "last_asked_at": func.now(),
                "status": case((reopened, "open"), else_=UnansweredQuestion.status),
                "resolved_by_document_id": case(
                    (reopened, None), else_=UnansweredQuestion.resolved_by_document_id
                ),
            },
        )
    )


async def _touch_conversation(
    session: AsyncSession, clinic_id: uuid.UUID, conversation_id: uuid.UUID
) -> None:
    await session.execute(
        update(Conversation)
        .where(Conversation.clinic_id == clinic_id, Conversation.id == conversation_id)
        .values(last_message_at=func.now())
    )


# ── Unanswered question keys ──
_CNIC = re.compile(r"\b\d{5}-?\d{7}-?\d\b")
_PHONE = re.compile(r"\+?\d[\d\s-]{7,}\d")
_SPACES = re.compile(r"\s+")
_TRAILING = re.compile(r"[\s?!.,۔؟]+$")


def mask_identifiers(text: str) -> str:
    """Hide CNICs and phone numbers before a question is stored for the owner."""
    return _PHONE.sub("[phone]", _CNIC.sub("[cnic]", text))


def normalize_question(text: str) -> str:
    """Same question, same key: masked, lowercased, spaces collapsed, end punctuation dropped."""
    masked = mask_identifiers(text).lower()
    return _TRAILING.sub("", _SPACES.sub(" ", masked).strip())[:SAMPLE_MAX_LENGTH]


def _total(values) -> int | None:
    known = [v for v in values if v is not None]
    return sum(known) if known else None


def _total_cost(calls: list[LLMCall]) -> Decimal | None:
    if not calls or any(c.cost_usd is None for c in calls):
        return None
    return sum((c.cost_usd for c in calls), Decimal("0"))
