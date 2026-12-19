"""The owner's list of questions the documents don't cover.

The chat adds to it (services/chat.py: log_unanswered). This module reads it and lets the
owner resolve, ignore or reopen an entry. The session must be scoped to the clinic, and
every query also filters by clinic_id.
"""

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Document, UnansweredQuestion
from app.schemas.unanswered import Status, UnansweredOut


class UnknownDocument(Exception):
    """The linked document does not exist in this clinic."""


async def list_questions(
    session: AsyncSession, clinic_id: uuid.UUID, status: Status | None = None
) -> list[UnansweredOut]:
    """Most asked first, then most recently asked."""
    query = (
        select(UnansweredQuestion, Document.title)
        .outerjoin(
            Document,
            (Document.clinic_id == UnansweredQuestion.clinic_id)
            & (Document.id == UnansweredQuestion.resolved_by_document_id),
        )
        .where(UnansweredQuestion.clinic_id == clinic_id)
        .order_by(
            UnansweredQuestion.occurrences.desc(),
            UnansweredQuestion.last_asked_at.desc(),
            UnansweredQuestion.id,
        )
    )
    if status is not None:
        query = query.where(UnansweredQuestion.status == status)
    rows = await session.execute(query)
    return [_out(question, title) for question, title in rows.all()]


async def set_status(
    session: AsyncSession,
    question: UnansweredQuestion,
    status: Status,
    document_id: uuid.UUID | None = None,
) -> UnansweredOut:
    title = None
    if document_id is not None:
        title = await session.scalar(
            select(Document.title).where(
                Document.clinic_id == question.clinic_id, Document.id == document_id
            )
        )
        if title is None:
            raise UnknownDocument("That document was not found")

    question.status = status
    question.resolved_by_document_id = document_id
    await session.commit()
    return _out(question, title)


def _out(question: UnansweredQuestion, document_title: str | None) -> UnansweredOut:
    return UnansweredOut.model_validate(question).model_copy(
        update={"resolved_by_document_title": document_title}
    )
