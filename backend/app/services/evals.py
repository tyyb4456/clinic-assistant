"""Eval runs for the dashboard: list them with their scores, show one, delete one.

Runs are made by the command line (evals/run_eval.py); this module only reads them. The
numbers are computed from eval_results on every read (evals/metrics.py), so a run that
is still going shows what it has so far. The session must be scoped to the clinic, and
every query also filters by clinic_id.
"""

import uuid
from collections import defaultdict
from decimal import Decimal

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Document, EvalQuestion, EvalResult, EvalRun
from app.schemas.evals import EvalResultOut, EvalRunDetailOut, EvalRunOut, EvalSummaryOut
from evals.metrics import ResultRow, breakdown, summarize


async def list_runs(session: AsyncSession, clinic_id: uuid.UUID) -> list[EvalRunOut]:
    """Newest first."""
    runs = (
        await session.scalars(
            select(EvalRun)
            .where(EvalRun.clinic_id == clinic_id)
            .order_by(EvalRun.started_at.desc(), EvalRun.id)
        )
    ).all()
    results = await _results(session, clinic_id, [run.id for run in runs])
    by_run: dict[uuid.UUID, list[EvalResultOut]] = defaultdict(list)
    for run_id, result in results:
        by_run[run_id].append(result)
    return [_run_out(run, by_run[run.id]) for run in runs]


async def run_detail(session: AsyncSession, run: EvalRun) -> EvalRunDetailOut:
    results = [result for _, result in await _results(session, run.clinic_id, [run.id])]
    rows = [_row(r) for r in results]
    return EvalRunDetailOut(
        **_run_out(run, results).model_dump(),
        by_category={k: EvalSummaryOut.of(v) for k, v in breakdown(rows, _category).items()},
        by_language={k: EvalSummaryOut.of(v) for k, v in breakdown(rows, _language).items()},
        results=results,
    )


async def delete_run(session: AsyncSession, run: EvalRun) -> None:
    """Its results go with it (ON DELETE CASCADE). The questions stay."""
    await session.execute(
        delete(EvalRun).where(EvalRun.clinic_id == run.clinic_id, EvalRun.id == run.id)
    )
    await session.commit()


async def _results(
    session: AsyncSession, clinic_id: uuid.UUID, run_ids: list[uuid.UUID]
) -> list[tuple[uuid.UUID, EvalResultOut]]:
    if not run_ids:
        return []
    rows = await session.execute(
        select(EvalResult, EvalQuestion, Document.title)
        .join(
            EvalQuestion,
            (EvalQuestion.clinic_id == EvalResult.clinic_id)
            & (EvalQuestion.id == EvalResult.question_id),
        )
        .outerjoin(
            Document,
            (Document.clinic_id == EvalQuestion.clinic_id)
            & (Document.id == EvalQuestion.expected_document_id),
        )
        .where(EvalResult.clinic_id == clinic_id, EvalResult.run_id.in_(run_ids))
        .order_by(EvalQuestion.key)
    )
    return [
        (
            result.run_id,
            EvalResultOut(
                question_id=question.id,
                key=question.key,
                question=question.question,
                language=question.language,
                category=question.category,
                expected_behavior=question.expected_behavior,
                expected_answer=question.expected_answer,
                expected_document_title=title,
                actual_answer=result.actual_answer,
                actual_behavior=result.actual_behavior,
                behavior_correct=result.behavior_correct,
                answer_score=result.answer_score,
                judge_reason=result.judge_reason,
                citation_hit=result.citation_hit,
                retrieval_rank=result.retrieval_rank,
                context_score=result.context_score,
                grounded_score=result.grounded_score,
                context_reason=result.context_reason,
                latency_ms=result.latency_ms,
                cost_usd=None if result.cost_usd is None else float(result.cost_usd),
                error=result.error,
            ),
        )
        for result, question, title in rows.all()
    ]


def _row(r: EvalResultOut) -> ResultRow:
    return ResultRow(
        category=r.category,
        language=r.language,
        expected_behavior=r.expected_behavior,
        actual_behavior=r.actual_behavior,
        behavior_correct=r.behavior_correct,
        answer_score=r.answer_score,
        citation_hit=r.citation_hit,
        latency_ms=r.latency_ms,
        cost_usd=None if r.cost_usd is None else Decimal(str(r.cost_usd)),
        error=r.error,
        retrieval_rank=r.retrieval_rank,
        context_score=r.context_score,
        grounded_score=r.grounded_score,
    )


def _category(row: ResultRow) -> str:
    return row.category


def _language(row: ResultRow) -> str:
    return row.language


def _run_out(run: EvalRun, results: list[EvalResultOut]) -> EvalRunOut:
    return EvalRunOut(
        id=run.id,
        label=run.label,
        config=run.config,
        started_at=run.started_at,
        finished_at=run.finished_at,
        question_count=run.question_count,
        error_count=run.error_count,
        summary=EvalSummaryOut.of(summarize(_row(r) for r in results)),
    )
