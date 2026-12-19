"""Evals: question keys, errors, judge reasons and run counts

- eval_questions.key: the question's stable id in evals/questions.jsonl. Each run upserts
  the file's questions by (clinic_id, key), so editing a question updates its row.
- eval_results.error: why a question could not be run (after retries). Such a result
  has no behavior and is left out of the accuracy figures, but counted.
- eval_results.judge_reason: the judge's one-line explanation of answer_score.
- eval_runs.question_count / error_count: filled when the run finishes.

The tables already have clinic_id, row-level security and composite foreign keys
(migrations 0001 and 0002); nothing here changes that.

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-19
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0005"
down_revision: str | Sequence[str] | None = "0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("eval_questions", sa.Column("key", sa.Text(), nullable=True))
    op.execute("UPDATE eval_questions SET key = id::text WHERE key IS NULL")
    op.alter_column("eval_questions", "key", nullable=False)
    op.create_unique_constraint("uq_eval_questions_key", "eval_questions", ["clinic_id", "key"])

    op.add_column("eval_results", sa.Column("error", sa.Text(), nullable=True))
    op.add_column("eval_results", sa.Column("judge_reason", sa.Text(), nullable=True))

    op.add_column("eval_runs", sa.Column("question_count", sa.Integer(), nullable=True))
    op.add_column("eval_runs", sa.Column("error_count", sa.Integer(), nullable=True))


def downgrade() -> None:
    op.drop_column("eval_runs", "error_count")
    op.drop_column("eval_runs", "question_count")
    op.drop_column("eval_results", "judge_reason")
    op.drop_column("eval_results", "error")
    op.drop_constraint("uq_eval_questions_key", "eval_questions", type_="unique")
    op.drop_column("eval_questions", "key")
