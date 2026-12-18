"""gemini embeddings: chunks.embedding becomes halfvec(3072)

gemini-embedding-001 returns 3072 dimensions. pgvector's HNSW index supports `vector`
only up to 2000 dimensions, so the column is stored as halfvec (16-bit floats, up to
4000 dimensions), which loses almost nothing for similarity search.

Embeddings from another model cannot be converted, so existing chunks are deleted (and
their citations with them). Re-ingest documents after upgrading or downgrading.

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-18
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0003"
down_revision: str | Sequence[str] | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _set_embedding_type(column_type: str, opclass: str) -> None:
    op.execute("DROP INDEX IF EXISTS idx_chunks_embedding")
    op.execute("DELETE FROM chunks")
    op.execute(f"ALTER TABLE chunks ALTER COLUMN embedding TYPE {column_type} USING NULL")
    op.execute(
        f"CREATE INDEX idx_chunks_embedding ON chunks "
        f"USING hnsw (embedding {opclass}) WHERE is_active"
    )


def upgrade() -> None:
    _set_embedding_type("halfvec(3072)", "halfvec_cosine_ops")


def downgrade() -> None:
    _set_embedding_type("vector(1536)", "vector_cosine_ops")
