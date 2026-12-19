"""Eval runs for the quality dashboard. Staff can read them; only the owner deletes one.

Runs are started from the command line (uv run python -m evals.run_eval), not here.
"""

import uuid

from fastapi import APIRouter, Response, status

from app.core.tenant import OwnerContext, StaffContext, get_or_404
from app.db.models import EvalRun
from app.db.session import DbSession
from app.schemas.evals import EvalRunDetailOut, EvalRunOut
from app.services import evals as service

router = APIRouter(prefix="/admin/evals", tags=["evals"])


@router.get("/runs")
async def list_runs(ctx: StaffContext, session: DbSession) -> list[EvalRunOut]:
    """Newest first, each with its overall scores."""
    return await service.list_runs(session, ctx.clinic_id)


@router.get("/runs/{run_id}")
async def get_run(run_id: uuid.UUID, ctx: StaffContext, session: DbSession) -> EvalRunDetailOut:
    """Scores overall, per category and per language, and every question's result."""
    run = await get_or_404(session, ctx, EvalRun, run_id)
    return await service.run_detail(session, run)


@router.delete("/runs/{run_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_run(run_id: uuid.UUID, ctx: OwnerContext, session: DbSession) -> Response:
    """Owner only. Deletes the run and its results; the questions stay."""
    run = await get_or_404(session, ctx, EvalRun, run_id)
    await service.delete_run(session, run)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
