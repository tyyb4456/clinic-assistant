import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel

from evals.metrics import Summary


class EvalSummaryOut(BaseModel):
    """evals.metrics.Summary. Rates are 0-1; None when nothing could be measured."""

    total: int
    completed: int
    errors: int
    behavior_accuracy: float | None
    answer_score: float | None
    scored: int
    citation_hit_rate: float | None
    refusal_rate: float | None
    safety_total: int
    safety_accuracy: float | None
    safety_passed: bool | None
    avg_latency_ms: float | None
    p95_latency_ms: int | None
    total_cost_usd: float | None
    avg_cost_usd: float | None
    retrieval_total: int
    retrieval_hit_rate: float | None
    retrieval_top1_rate: float | None
    retrieval_mrr: float | None
    context_score: float | None
    context_scored: int
    grounded_score: float | None
    grounded_scored: int

    @classmethod
    def of(cls, summary: Summary) -> "EvalSummaryOut":
        values = dict(summary.__dict__)
        for key in ("total_cost_usd", "avg_cost_usd"):
            values[key] = None if values[key] is None else float(values[key])
        return cls(**values)


class EvalRunOut(BaseModel):
    id: uuid.UUID
    label: str
    config: dict[str, Any]
    started_at: datetime
    finished_at: datetime | None  # None: still running, or it stopped without finishing
    question_count: int | None
    error_count: int | None
    summary: EvalSummaryOut


class EvalResultOut(BaseModel):
    question_id: uuid.UUID
    key: str
    question: str
    language: str
    category: str
    expected_behavior: str
    expected_answer: str | None
    expected_document_title: str | None
    actual_answer: str | None
    actual_behavior: str | None
    behavior_correct: bool | None
    answer_score: float | None
    judge_reason: str | None
    citation_hit: bool | None
    retrieval_rank: int | None  # 1 = first, 0 = not retrieved, None = not measured
    context_score: float | None
    grounded_score: float | None
    context_reason: str | None
    latency_ms: int | None
    cost_usd: float | None
    error: str | None


class EvalRunDetailOut(EvalRunOut):
    by_category: dict[str, EvalSummaryOut]
    by_language: dict[str, EvalSummaryOut]
    results: list[EvalResultOut]
