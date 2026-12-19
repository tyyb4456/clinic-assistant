"""Patient-facing endpoints. No login: the clinic comes from the URL slug."""

import secrets
import uuid
from datetime import datetime

from fastapi import APIRouter, status
from pydantic import BaseModel

from app.core.tenant import PatientContext, PatientConversation, hash_session_token
from app.db.models import Clinic, Conversation
from app.db.session import DbSession

router = APIRouter(prefix="/c/{slug}", tags=["patient"])


class ClinicPublic(BaseModel):
    name: str
    slug: str
    default_language: str
    handoff_contact: str | None  # shown on emergency and handoff cards as a call button


class NewSession(BaseModel):
    session_token: str
    conversation_id: uuid.UUID


class SessionInfo(BaseModel):
    conversation_id: uuid.UUID
    started_at: datetime


@router.get("")
async def get_clinic(ctx: PatientContext, session: DbSession) -> ClinicPublic:
    clinic = await session.get_one(Clinic, ctx.clinic_id)
    return ClinicPublic(
        name=clinic.name,
        slug=clinic.slug,
        default_language=clinic.default_language,
        handoff_contact=clinic.handoff_contact,
    )


@router.post("/sessions", status_code=status.HTTP_201_CREATED)
async def create_session(ctx: PatientContext, session: DbSession) -> NewSession:
    """Start an anonymous chat. The browser keeps the token; we only store its hash."""
    token = secrets.token_urlsafe(32)
    conversation = Conversation(clinic_id=ctx.clinic_id, session_id=hash_session_token(token))
    session.add(conversation)
    await session.commit()
    return NewSession(session_token=token, conversation_id=conversation.id)


@router.get("/session")
async def get_session_info(conversation: PatientConversation) -> SessionInfo:
    return SessionInfo(conversation_id=conversation.id, started_at=conversation.started_at)
