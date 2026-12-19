"""The unanswered questions log. Staff can read it; only the owner resolves or ignores."""

import uuid
from typing import Literal

from fastapi import APIRouter, HTTPException
from fastapi import status as http_status

from app.core.tenant import OwnerContext, StaffContext, get_or_404
from app.db.models import UnansweredQuestion
from app.db.session import DbSession
from app.schemas.unanswered import UnansweredOut, UnansweredUpdate
from app.services import unanswered as service

router = APIRouter(prefix="/admin/unanswered", tags=["unanswered"])


@router.get("")
async def list_unanswered(
    ctx: StaffContext,
    session: DbSession,
    status: Literal["open", "resolved", "ignored", "all"] = "open",
) -> list[UnansweredOut]:
    """Most asked first. `status=all` lists every entry."""
    return await service.list_questions(session, ctx.clinic_id, None if status == "all" else status)


@router.patch("/{question_id}")
async def update_unanswered(
    question_id: uuid.UUID, body: UnansweredUpdate, ctx: OwnerContext, session: DbSession
) -> UnansweredOut:
    """Owner only. Mark as resolved (optionally linking the document that now answers it),
    ignored, or open again. If a resolved question is asked again and still can't be
    answered, it goes back to open."""
    question = await get_or_404(session, ctx, UnansweredQuestion, question_id)
    try:
        return await service.set_status(
            session, question, body.status, body.resolved_by_document_id
        )
    except service.UnknownDocument as exc:
        raise HTTPException(http_status.HTTP_422_UNPROCESSABLE_CONTENT, str(exc)) from exc
