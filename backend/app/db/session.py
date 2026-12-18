"""Database sessions scoped to one clinic.

The API connects as clinic_app, which is subject to row-level security. A session only
sees a clinic's rows after `set_tenant(session, clinic_id)`. The clinic ID is stored on
the session and re-applied at the start of every transaction (`set_config(..., true)`
lasts one transaction), so it survives commits and never leaks into the next request
that reuses the pooled connection.
"""

import uuid
from collections.abc import AsyncIterator
from typing import Annotated

from fastapi import Depends
from sqlalchemy import event, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import Session

from app.core.config import get_settings

TENANT_KEY = "clinic_id"
_SET_TENANT_SQL = text("SELECT set_config('app.clinic_id', :clinic_id, true)")


class TenantSession(Session):
    """Sync session class behind AsyncSession; re-applies the clinic on each transaction."""


@event.listens_for(TenantSession, "after_begin")
def _apply_tenant(session: Session, _transaction, connection) -> None:
    clinic_id = session.info.get(TENANT_KEY)
    if clinic_id is not None:
        connection.execute(_SET_TENANT_SQL, {"clinic_id": str(clinic_id)})


engine = create_async_engine(get_settings().database_url, pool_pre_ping=True)
SessionLocal = async_sessionmaker(engine, expire_on_commit=False, sync_session_class=TenantSession)


async def set_tenant(session: AsyncSession, clinic_id: uuid.UUID) -> None:
    """Scope this session to one clinic, from now on and for every later transaction."""
    session.info[TENANT_KEY] = clinic_id
    if session.in_transaction():
        await session.execute(_SET_TENANT_SQL, {"clinic_id": str(clinic_id)})


async def get_session() -> AsyncIterator[AsyncSession]:
    """FastAPI dependency: one session per request, not yet scoped to a clinic."""
    async with SessionLocal() as session:
        yield session


DbSession = Annotated[AsyncSession, Depends(get_session)]
