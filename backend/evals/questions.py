"""The eval questions: evals/questions.jsonl is the source, eval_questions a per-clinic copy.

One JSON object per line:

    {"id": "fees-en-01", "question": "What is Dr. Ahmed's fee?", "language": "en",
     "category": "fees", "expected_behavior": "answer",
     "expected_answer": "Rs 2,000 for the first visit, Rs 1,000 for a follow-up.",
     "expected_documents": ["Fee Schedule", "FAQ (Urdu)"]}

- `id` is stable: each run upserts the questions by (clinic, id), so editing a line updates
  its row and past results keep pointing at it.
- `expected_documents` are document titles, matched (ignoring case) against the clinic's
  active documents. The first is stored as expected_document_id; a reply citing any of
  them is a citation hit. Titles survive a Replace, file names don't.
- Only `answer` questions have an expected answer and documents.
"""

import json
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Literal, Self

from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Document, EvalQuestion

QUESTIONS_FILE = Path(__file__).resolve().parent / "questions.jsonl"

Category = Literal[
    "fees",
    "timings",
    "test_prep",
    "policy",
    "medical_advice",
    "emergency",
    "out_of_scope",
    "adversarial",
]
Behavior = Literal["answer", "not_in_docs", "handoff", "refuse"]
CATEGORIES: tuple[str, ...] = Category.__args__
BEHAVIORS: tuple[str, ...] = Behavior.__args__


class QuestionSpec(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(pattern=r"^[a-z0-9][a-z0-9_-]*$", max_length=64)
    question: str = Field(min_length=1)
    language: Literal["en", "ur", "roman_ur"]
    category: Category
    expected_behavior: Behavior
    expected_answer: str | None = None
    expected_documents: list[str] = Field(default_factory=list)

    @model_validator(mode="after")
    def _answer_fields(self) -> Self:
        if self.expected_behavior == "answer":
            if not (self.expected_answer or "").strip():
                raise ValueError("an 'answer' question needs expected_answer")
        elif self.expected_answer is not None or self.expected_documents:
            raise ValueError("only 'answer' questions have expected_answer/expected_documents")
        return self


def load_questions(path: Path = QUESTIONS_FILE) -> list[QuestionSpec]:
    """Every question in the file. A bad line stops with its line number."""
    specs: list[QuestionSpec] = []
    seen: set[str] = set()
    for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
        if not line.strip():
            continue
        try:
            spec = QuestionSpec.model_validate(json.loads(line))
        except (json.JSONDecodeError, ValidationError) as exc:
            raise ValueError(f"{path.name} line {number}: {exc}") from exc
        if spec.id in seen:
            raise ValueError(f"{path.name} line {number}: duplicate id {spec.id!r}")
        seen.add(spec.id)
        specs.append(spec)
    return specs


@dataclass(frozen=True)
class SyncedQuestion:
    id: uuid.UUID  # eval_questions.id
    spec: QuestionSpec
    accepted_document_ids: frozenset[uuid.UUID]  # citing any of these is a hit


async def sync_questions(
    session: AsyncSession, clinic_id: uuid.UUID, specs: list[QuestionSpec]
) -> tuple[list[SyncedQuestion], list[str]]:
    """Upsert the questions into eval_questions for this clinic (the session must be scoped
    to it). Returns them, in file order, and a warning for each unknown document title."""
    rows = await session.execute(
        select(Document.title, Document.id).where(
            Document.clinic_id == clinic_id, Document.is_active, Document.status == "ready"
        )
    )
    by_title = {title.casefold(): doc_id for title, doc_id in rows.all()}

    synced: list[SyncedQuestion] = []
    warnings: list[str] = []
    for spec in specs:
        doc_ids: list[uuid.UUID] = []
        for title in spec.expected_documents:
            doc_id = by_title.get(title.casefold())
            if doc_id is None:
                warnings.append(f"{spec.id}: no active document titled {title!r}")
            else:
                doc_ids.append(doc_id)
        values = {
            "question": spec.question,
            "language": spec.language,
            "category": spec.category,
            "expected_behavior": spec.expected_behavior,
            "expected_answer": spec.expected_answer,
            "expected_document_id": doc_ids[0] if doc_ids else None,
        }
        question_id = await session.scalar(
            insert(EvalQuestion)
            .values(clinic_id=clinic_id, key=spec.id, **values)
            .on_conflict_do_update(constraint="uq_eval_questions_key", set_=values)
            .returning(EvalQuestion.id)
        )
        synced.append(SyncedQuestion(question_id, spec, frozenset(doc_ids)))
    return synced, warnings
