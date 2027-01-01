"""Evals: score the retrieval and whether the answer is grounded, not only the answer

- eval_results.retrieval_rank: position (1 = first) of the first retrieved chunk that comes
  from an expected document; 0 = none was retrieved. NULL = not measured.
- eval_results.context_score: the judge's score for "do the retrieved chunks contain the
  facts of the expected answer?".
- eval_results.grounded_score: the judge's score for "is everything the answer says in the
  retrieved chunks?" (low = the model made something up).
- eval_results.context_reason: the judge's one-line explanation of those two.

Runs made before this migration keep NULL here; the dashboard shows them as not measured.

Revision ID: 0007
Revises: 0006
Create Date: 2027-01-02
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0007"
down_revision: str | Sequence[str] | None = "0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("eval_results", sa.Column("retrieval_rank", sa.Integer(), nullable=True))
    op.add_column("eval_results", sa.Column("context_score", sa.REAL(), nullable=True))
    op.add_column("eval_results", sa.Column("grounded_score", sa.REAL(), nullable=True))
    op.add_column("eval_results", sa.Column("context_reason", sa.Text(), nullable=True))
    op.create_check_constraint(
        "ck_eval_results_retrieval_rank", "eval_results", "retrieval_rank >= 0"
    )
    op.create_check_constraint(
        "ck_eval_results_context_score", "eval_results", "context_score BETWEEN 0 AND 1"
    )
    op.create_check_constraint(
        "ck_eval_results_grounded_score", "eval_results", "grounded_score BETWEEN 0 AND 1"
    )


def downgrade() -> None:
    op.drop_constraint("ck_eval_results_grounded_score", "eval_results", type_="check")
    op.drop_constraint("ck_eval_results_context_score", "eval_results", type_="check")
    op.drop_constraint("ck_eval_results_retrieval_rank", "eval_results", type_="check")
    op.drop_column("eval_results", "context_reason")
    op.drop_column("eval_results", "grounded_score")
    op.drop_column("eval_results", "context_score")
    op.drop_column("eval_results", "retrieval_rank")
