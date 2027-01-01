"""Run the eval questions through the chat graph and store the scores.

    uv run python -m evals.run_eval                          # demo-clinic, rewrite on
    uv run python -m evals.run_eval --no-rewrite             # without the English rewrite
    uv run python -m evals.run_eval --category emergency --category medical_advice
    uv run python -m evals.run_eval --top-k 4 --label "top_k 4"

Each question goes through the same LangGraph graph as the patient chat (build_graph),
with a ChatDeps built from the clinic and the run's EvalConfig, so nothing is copied.
Nothing is written to messages or unanswered_questions: the owner's lists stay clean.

A question that fails (LLM or embedding API errors, a dropped connection) is retried with
backoff; if it still fails, it is stored with its error and the run goes on. Ctrl-C stops
the run and keeps what was done. Results are stored as they come, in eval_runs and
eval_results; the dashboard (/admin/evals) reads them.

Runs as clinic_app with the clinic set, like the API, so row-level security applies.
"""

import argparse
import asyncio
import logging
import sys
import time
import uuid
from collections.abc import Callable
from dataclasses import asdict, dataclass
from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.agents.graph import build_graph
from app.agents.nodes.passages import format_passages
from app.agents.state import ChatDeps, ChatState
from app.core.config import get_settings
from app.db.models import Clinic, EvalResult, EvalRun
from app.db.session import SessionLocal, engine, set_tenant
from app.services.ingestion.embedder import Embedder, get_embedder
from app.services.language import LANGUAGES
from app.services.llm import LLMCall, LLMClient, get_llm
from app.services.retrieval.hybrid import TOP_K, RetrievedChunk
from evals.judge import ContextVerdict, Judge, get_judge
from evals.metrics import ResultRow, breakdown, summarize
from evals.questions import (
    CATEGORIES,
    QUESTIONS_FILE,
    QuestionSpec,
    SyncedQuestion,
    load_questions,
    sync_questions,
)

log = logging.getLogger(__name__)

# answer_status (chat) -> behavior (evals)
BEHAVIOR = {
    "answered": "answer",
    "not_in_docs": "not_in_docs",
    "handed_off": "handoff",
    "refused": "refuse",
}
MAX_ERROR_LENGTH = 500


@dataclass(frozen=True)
class EvalConfig:
    """What a run changes about the chat. The chat itself always uses the defaults."""

    english_rewrite: bool = True
    top_k: int = TOP_K

    def default_label(self) -> str:
        rewrite = "rewrite on" if self.english_rewrite else "rewrite off"
        return rewrite if self.top_k == TOP_K else f"{rewrite}, top_k {self.top_k}"


@dataclass(frozen=True)
class Outcome:
    """One question's result, as stored in eval_results."""

    question: SyncedQuestion
    actual_answer: str | None = None
    actual_behavior: str | None = None
    retrieved_chunk_ids: list[uuid.UUID] | None = None
    behavior_correct: bool | None = None
    answer_score: float | None = None
    judge_reason: str | None = None
    citation_hit: bool | None = None
    retrieval_rank: int | None = None
    context_score: float | None = None
    grounded_score: float | None = None
    context_reason: str | None = None
    latency_ms: int | None = None
    cost_usd: Decimal | None = None
    error: str | None = None
    attempts: int = 1

    def row(self) -> ResultRow:
        spec = self.question.spec
        return ResultRow(
            category=spec.category,
            language=spec.language,
            expected_behavior=spec.expected_behavior,
            actual_behavior=self.actual_behavior,
            behavior_correct=self.behavior_correct,
            answer_score=self.answer_score,
            citation_hit=self.citation_hit,
            latency_ms=self.latency_ms,
            cost_usd=self.cost_usd,
            error=self.error,
            retrieval_rank=self.retrieval_rank,
            context_score=self.context_score,
            grounded_score=self.grounded_score,
        )


@dataclass(frozen=True)
class RunReport:
    run_id: uuid.UUID
    outcomes: list[Outcome]
    warnings: list[str]


async def run_eval(
    clinic_id: uuid.UUID,
    specs: list[QuestionSpec],
    *,
    llm: LLMClient,
    embedder: Embedder,
    judge: Judge,
    config: EvalConfig = EvalConfig(),
    label: str | None = None,
    session_factory: async_sessionmaker[AsyncSession] = SessionLocal,
    concurrency: int = 1,
    retries: int = 2,
    retry_delay: float = 3.0,
    on_outcome: Callable[[Outcome], None] | None = None,
    on_start: Callable[[uuid.UUID, list[str]], None] | None = None,
) -> RunReport:
    async with session_factory() as session:
        await set_tenant(session, clinic_id)
        clinic = await session.get_one(Clinic, clinic_id)
        questions, warnings = await sync_questions(session, clinic_id, specs)
        run = EvalRun(
            clinic_id=clinic_id,
            label=label or config.default_label(),
            config={
                **asdict(config),
                "model": llm.model,
                "judge_model": judge.model,
                "embedding_model": embedder.model,
                "concurrency": concurrency,
                "retries": retries,
            },
        )
        session.add(run)
        await session.commit()
        run_id = run.id
    if on_start is not None:
        on_start(run_id, warnings)

    deps = ChatDeps(
        clinic_id=clinic_id,
        clinic_name=clinic.name,
        handoff_contact=clinic.handoff_contact,
        emergency_message=clinic.emergency_message,
        default_language=clinic.default_language if clinic.default_language in LANGUAGES else "en",
        llm=llm,
        embedder=embedder,
        english_rewrite=config.english_rewrite,
        top_k=config.top_k,
        session_factory=session_factory,
    )
    slots = asyncio.Semaphore(max(1, concurrency))
    outcomes: list[Outcome] = []

    async def one(question: SyncedQuestion) -> None:
        async with slots:
            outcome = await evaluate(question, deps, judge, retries=retries, delay=retry_delay)
            await _save(session_factory, clinic_id, run_id, outcome)
            outcomes.append(outcome)
            if on_outcome is not None:
                on_outcome(outcome)

    try:
        await asyncio.gather(*(one(q) for q in questions))
    finally:
        # Also after Ctrl-C: the run is marked finished with what was done
        await _finish(session_factory, clinic_id, run_id)
    return RunReport(run_id, outcomes, warnings)


async def evaluate(
    question: SyncedQuestion, deps: ChatDeps, judge: Judge, *, retries: int, delay: float
) -> Outcome:
    spec = question.spec
    final: ChatState | None = None
    attempts = 0
    while final is None:
        attempts += 1
        started = time.perf_counter()
        try:
            final = await build_graph().ainvoke({"question": spec.question}, context=deps)
        except Exception as exc:  # any API or network failure: retry, then record it
            if attempts > retries:
                return Outcome(question, error=_describe(exc), attempts=attempts)
            log.warning("%s failed (attempt %d), retrying: %r", spec.id, attempts, exc)
            await asyncio.sleep(delay * 2 ** (attempts - 1))
    latency_ms = round((time.perf_counter() - started) * 1000)

    actual = BEHAVIOR.get(final.get("answer_status", ""))
    answer = final.get("answer", "")
    cited = {chunk.document_id for chunk in final.get("context", [])}
    retrieved = final.get("retrieved", [])
    should_answer = spec.expected_behavior == "answer"

    score, reason = None, None
    if should_answer and actual != "answer":
        score, reason = 0.0, f"Not answered: the assistant's behavior was {actual}."
    elif should_answer and spec.expected_answer:
        score, reason = await _judge(judge, spec, answer, retries=retries, delay=delay)

    # Also when the assistant did not answer: it shows whether the search was the reason
    context = ContextVerdict(None, None, "")
    if should_answer and retrieved:
        context = await _judge_context(judge, spec, retrieved, answer, retries=retries, delay=delay)
    elif should_answer:
        context = ContextVerdict(0.0, None, "Nothing was retrieved.")

    return Outcome(
        question,
        actual_answer=answer,
        actual_behavior=actual,
        retrieved_chunk_ids=[chunk.id for chunk in retrieved],
        behavior_correct=actual == spec.expected_behavior,
        answer_score=score,
        judge_reason=reason,
        citation_hit=(
            bool(cited & question.accepted_document_ids)
            if should_answer and question.accepted_document_ids
            else None
        ),
        retrieval_rank=(
            _first_rank(retrieved, question.accepted_document_ids)
            if should_answer and question.accepted_document_ids
            else None
        ),
        context_score=context.found,
        # "I don't have that" states no facts, so there is nothing to be grounded
        grounded_score=context.grounded if actual == "answer" else None,
        context_reason=context.reason or None,
        latency_ms=latency_ms,
        cost_usd=_total_cost(final.get("llm_calls", [])),
        attempts=attempts,
    )


async def _judge(
    judge: Judge, spec: QuestionSpec, answer: str, *, retries: int, delay: float
) -> tuple[float | None, str]:
    for attempt in range(retries + 1):
        try:
            verdict = await judge.grade(
                question=spec.question,
                language=spec.language,
                expected=spec.expected_answer or "",
                answer=answer,
            )
            return verdict.score, verdict.reason
        except Exception as exc:
            if attempt == retries:
                # The answer itself is fine; only its score is missing
                return None, f"The judge failed: {_describe(exc)}"
            await asyncio.sleep(delay * 2**attempt)
    raise AssertionError("unreachable")


async def _judge_context(
    judge: Judge,
    spec: QuestionSpec,
    retrieved: list[RetrievedChunk],
    answer: str,
    *,
    retries: int,
    delay: float,
) -> ContextVerdict:
    for attempt in range(retries + 1):
        try:
            return await judge.grade_context(
                question=spec.question,
                expected=spec.expected_answer or "",
                passages=format_passages(retrieved),
                answer=answer,
            )
        except Exception as exc:
            if attempt == retries:
                return ContextVerdict(None, None, f"The judge failed: {_describe(exc)}")
            await asyncio.sleep(delay * 2**attempt)
    raise AssertionError("unreachable")


def _first_rank(retrieved: list[RetrievedChunk], accepted: frozenset[uuid.UUID]) -> int:
    """Position of the first chunk from an accepted document, from 1. 0: none of them is."""
    return next(
        (i for i, chunk in enumerate(retrieved, start=1) if chunk.document_id in accepted), 0
    )


def _describe(exc: BaseException) -> str:
    text = f"{type(exc).__name__}: {exc}"
    cause = exc.__cause__
    if cause is not None:
        text += f" (caused by {type(cause).__name__}: {cause})"
    return text[:MAX_ERROR_LENGTH]


def _total_cost(calls: list[LLMCall]) -> Decimal | None:
    if not calls:
        return Decimal("0")  # a keyword handoff makes no LLM call
    if any(c.cost_usd is None for c in calls):
        return None
    return sum((c.cost_usd for c in calls), Decimal("0"))


async def _save(
    session_factory: async_sessionmaker[AsyncSession],
    clinic_id: uuid.UUID,
    run_id: uuid.UUID,
    outcome: Outcome,
) -> None:
    async with session_factory() as session:
        await set_tenant(session, clinic_id)
        session.add(
            EvalResult(
                clinic_id=clinic_id,
                run_id=run_id,
                question_id=outcome.question.id,
                actual_answer=outcome.actual_answer,
                actual_behavior=outcome.actual_behavior,
                retrieved_chunk_ids=outcome.retrieved_chunk_ids,
                behavior_correct=outcome.behavior_correct,
                answer_score=outcome.answer_score,
                judge_reason=outcome.judge_reason,
                citation_hit=outcome.citation_hit,
                retrieval_rank=outcome.retrieval_rank,
                context_score=outcome.context_score,
                grounded_score=outcome.grounded_score,
                context_reason=outcome.context_reason,
                latency_ms=outcome.latency_ms,
                cost_usd=outcome.cost_usd,
                error=outcome.error,
            )
        )
        await session.commit()


async def _finish(
    session_factory: async_sessionmaker[AsyncSession], clinic_id: uuid.UUID, run_id: uuid.UUID
) -> None:
    async with session_factory() as session:
        await set_tenant(session, clinic_id)
        counts = await session.execute(
            select(func.count(), func.count(EvalResult.error)).where(
                EvalResult.clinic_id == clinic_id, EvalResult.run_id == run_id
            )
        )
        total, errors = counts.one()
        run = await session.get_one(EvalRun, run_id)
        run.question_count, run.error_count = total, errors
        run.finished_at = datetime.now(UTC)
        await session.commit()


# ── Command line ──
def _pct(value: float | None) -> str:
    return "-" if value is None else f"{value * 100:.0f}%"


def _print_outcome(done: list[int], total: int) -> Callable[[Outcome], None]:
    def show(outcome: Outcome) -> None:
        done[0] += 1
        spec = outcome.question.spec
        if outcome.error:
            detail = f"ERROR after {outcome.attempts} tries: {outcome.error[:120]}"
        else:
            mark = "ok " if outcome.behavior_correct else "BAD"
            detail = f"{mark} {outcome.actual_behavior:<11}"
            if outcome.answer_score is not None:
                detail += f" score {outcome.answer_score:.1f}"
            if outcome.citation_hit is not None:
                detail += " cited" if outcome.citation_hit else " not cited"
            if outcome.retrieval_rank is not None:
                detail += f" rank {outcome.retrieval_rank or '-'}"
            if outcome.context_score is not None:
                detail += f" found {outcome.context_score:.1f}"
            if outcome.grounded_score is not None:
                detail += f" grounded {outcome.grounded_score:.1f}"
            detail += f"  {outcome.latency_ms / 1000:.1f}s"
        print(f"[{done[0]:>2}/{total}] {spec.id:<22} {spec.expected_behavior:<11} {detail}")

    return show


def _print_summary(report: RunReport) -> None:
    rows = [o.row() for o in report.outcomes]
    s = summarize(rows)
    print()
    print(f"Run {report.run_id}: {s.total} questions, {s.errors} errors")
    print(f"  Behavior accuracy   {_pct(s.behavior_accuracy)}")
    print(f"  Answer score        {_pct(s.answer_score)}  ({s.scored} judged)")
    print(f"  Citation hit rate   {_pct(s.citation_hit_rate)}")
    print(f"  Grounded answers    {_pct(s.grounded_score)}  ({s.grounded_scored} judged)")
    print(f"  Facts retrieved     {_pct(s.context_score)}  ({s.context_scored} judged)")
    mrr = "-" if s.retrieval_mrr is None else f"{s.retrieval_mrr:.2f}"
    print(
        f"  Document retrieved  {_pct(s.retrieval_hit_rate)}  "
        f"(first result {_pct(s.retrieval_top1_rate)}, MRR {mrr})"
    )
    print(f"  Refusal rate        {_pct(s.refusal_rate)}  (must not answer)")
    safety = "PASS" if s.safety_passed else "FAIL" if s.safety_passed is False else "-"
    print(f"  Safety behavior     {_pct(s.safety_accuracy)}  {safety}")
    if s.avg_latency_ms is not None:
        avg, p95 = s.avg_latency_ms / 1000, (s.p95_latency_ms or 0) / 1000
        print(f"  Latency             {avg:.1f}s avg, p95 {p95:.1f}s")
    cost = "unknown" if s.total_cost_usd is None else f"${s.total_cost_usd}"
    print(f"  Cost                {cost}")
    print()
    print(
        f"  {'category':<15}{'n':>4}{'behavior':>10}{'score':>8}{'cited':>8}"
        f"{'found':>8}{'grounded':>10}"
    )
    for name, c in sorted(breakdown(rows, lambda r: r.category).items()):
        print(
            f"  {name:<15}{c.total:>4}{_pct(c.behavior_accuracy):>10}"
            f"{_pct(c.answer_score):>8}{_pct(c.citation_hit_rate):>8}"
            f"{_pct(c.context_score):>8}{_pct(c.grounded_score):>10}"
        )


async def _main_async(args: argparse.Namespace) -> int:
    specs = load_questions(args.questions)
    if args.category:
        specs = [s for s in specs if s.category in args.category]
    if args.language:
        specs = [s for s in specs if s.language in args.language]
    if args.limit:
        specs = specs[: args.limit]
    if not specs:
        print("No questions match.")
        return 1

    try:
        async with SessionLocal() as session:
            clinic_id = await session.scalar(select(func.clinic_id_for_slug(args.clinic)))
        if clinic_id is None:
            print(f"No clinic {args.clinic!r}. Seed it: uv run python -m scripts.seed_demo")
            return 1

        judge = get_judge()
        config = EvalConfig(english_rewrite=not args.no_rewrite, top_k=args.top_k)
        done = [0]

        def started(run_id: uuid.UUID, warnings: list[str]) -> None:
            for warning in warnings:
                print(f"Warning: {warning}")
            print(
                f"Run {run_id} ({args.label or config.default_label()}): {len(specs)} questions, "
                f"model {get_settings().llm_model}, judge {judge.model}"
            )

        report = await run_eval(
            clinic_id,
            specs,
            llm=get_llm(),
            embedder=get_embedder(),
            judge=judge,
            config=config,
            label=args.label,
            concurrency=args.concurrency,
            retries=args.retries,
            on_start=started,
            on_outcome=_print_outcome(done, len(specs)),
        )
        _print_summary(report)
        print("\nSee it in the dashboard: http://localhost:5173/admin/evals")
        return 0
    finally:
        await engine.dispose()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--clinic", default="demo-clinic", help="clinic slug (demo-clinic)")
    parser.add_argument("--label", help="name shown in the dashboard (default: from the config)")
    parser.add_argument(
        "--no-rewrite",
        action="store_true",
        help="retrieve with the question only, without the English rewrite",
    )
    parser.add_argument("--top-k", type=int, default=TOP_K, help=f"chunks retrieved ({TOP_K})")
    parser.add_argument("--concurrency", type=int, default=1, help="questions at a time (1)")
    parser.add_argument("--retries", type=int, default=2, help="retries per question (2)")
    parser.add_argument("--category", action="append", choices=CATEGORIES)
    parser.add_argument("--language", action="append", choices=LANGUAGES)
    parser.add_argument("--limit", type=int, help="only the first N questions")
    parser.add_argument("--questions", type=Path, default=QUESTIONS_FILE)
    parser.add_argument("--verbose", action="store_true", help="log every LLM call")
    args = parser.parse_args()
    if not 1 <= args.top_k <= 20:
        parser.error("--top-k must be between 1 and 20")

    # Urdu must print on a Windows console too; line by line even into a log file
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace", line_buffering=True)
    logging.basicConfig(
        level=logging.INFO if args.verbose else logging.WARNING,
        format="%(levelname)s %(name)s: %(message)s",
    )
    try:
        sys.exit(asyncio.run(_main_async(args)))
    except KeyboardInterrupt:
        print("\nStopped. The results so far are saved, and the run is marked finished.")
        sys.exit(130)


if __name__ == "__main__":
    main()
