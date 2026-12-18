"""Hybrid search: vector similarity + keyword match, merged with reciprocal rank fusion.

The query from DATABASE_SCHEMA.md. Every part of it filters by clinic_id and is_active,
on top of row-level security (the session must already be scoped with set_tenant).

Keyword search ORs the question's words instead of ANDing them (plainto_tsquery): a
natural question ("What is Dr. Ahmed's fee?") almost never has every one of its words in
a single chunk, so AND would leave the keyword side empty for most questions. Chunks
that match more words still rank higher.
"""

import re
import uuid
from dataclasses import dataclass, replace

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

RRF_K = 60
CANDIDATES = 20  # from each side, before merging
TOP_K = 8

# Words too common to help keyword search (English and Roman Urdu)
STOPWORDS = frozenset(
    """
    a an and are be can do does for from how i in is it me my of on or please tell the
    there this to what when where which who will with you your
    aap ap hai hain ho hota hoti ka kab ke ki kia kitna kitni ko kya main mein mujhe se
    wo woh ye yeh
    """.split()
)
_WORD = re.compile(r"[^\W_]+")

_SQL = text(
    """
    WITH vec AS (
        SELECT id,
               ROW_NUMBER() OVER (ORDER BY embedding <=> CAST(:query_embedding AS halfvec)) AS rnk
        FROM chunks
        WHERE clinic_id = :clinic_id AND is_active
        ORDER BY embedding <=> CAST(:query_embedding AS halfvec)
        LIMIT :candidates
    ),
    kw AS (
        SELECT id, ROW_NUMBER() OVER (ORDER BY ts_rank_cd(tsv, q) DESC) AS rnk
        FROM chunks, to_tsquery('simple', :keyword_query) q
        WHERE clinic_id = :clinic_id AND is_active AND tsv @@ q
        ORDER BY ts_rank_cd(tsv, q) DESC
        LIMIT :candidates
    )
    SELECT c.id, c.document_id, d.title AS document_title, c.content, c.page_number,
           c.section_title,
           COALESCE(1.0 / (:rrf_k + vec.rnk), 0) + COALESCE(1.0 / (:rrf_k + kw.rnk), 0)
               AS rrf_score
    FROM chunks c
    JOIN documents d ON d.clinic_id = c.clinic_id AND d.id = c.document_id
    LEFT JOIN vec ON vec.id = c.id
    LEFT JOIN kw  ON kw.id  = c.id
    WHERE c.clinic_id = :clinic_id AND d.clinic_id = :clinic_id
      AND c.is_active AND d.is_active
      AND (vec.id IS NOT NULL OR kw.id IS NOT NULL)
    ORDER BY rrf_score DESC, c.id
    LIMIT :top_k
    """
)


@dataclass(frozen=True)
class RetrievedChunk:
    id: uuid.UUID
    document_id: uuid.UUID
    document_title: str
    content: str
    page_number: int | None
    section_title: str | None
    score: float


def keyword_query(question: str) -> str:
    """The question's useful words as an OR tsquery, e.g. 'dr | ahmed | fee'.

    Only letters and digits survive, so the result is always valid tsquery syntax.
    Empty when no useful word is left (the keyword side then matches nothing).
    """
    words = dict.fromkeys(
        w for w in (m.lower() for m in _WORD.findall(question)) if len(w) > 1 and w not in STOPWORDS
    )
    return " | ".join(words)


def vector_literal(vector: list[float]) -> str:
    return "[" + ",".join(repr(float(x)) for x in vector) + "]"


async def hybrid_search(
    session: AsyncSession,
    clinic_id: uuid.UUID,
    question: str,
    query_embedding: list[float],
    *,
    top_k: int = TOP_K,
) -> list[RetrievedChunk]:
    """The best `top_k` active chunks of one clinic for this question, best first."""
    # The HNSW index is shared by all clinics; keep scanning it until enough rows of
    # this clinic are found (pgvector 0.8 iterative scans). Lasts this transaction only.
    await session.execute(text("SET LOCAL hnsw.iterative_scan = relaxed_order"))
    rows = await session.execute(
        _SQL,
        {
            "clinic_id": clinic_id,
            "query_embedding": vector_literal(query_embedding),
            "keyword_query": keyword_query(question),
            "candidates": CANDIDATES,
            "rrf_k": RRF_K,
            "top_k": top_k,
        },
    )
    return [
        RetrievedChunk(
            id=row.id,
            document_id=row.document_id,
            document_title=row.document_title,
            content=row.content,
            page_number=row.page_number,
            section_title=row.section_title,
            score=float(row.rrf_score),
        )
        for row in rows
    ]


def merge_results(*rankings: list[RetrievedChunk], top_k: int = TOP_K) -> list[RetrievedChunk]:
    """Fuse the results of several searches (e.g. the question as written and its English
    rewrite). Each search's score is already an RRF score, so adding them up is RRF over
    all their rankings: a chunk found by both searches rises to the top."""
    totals: dict[uuid.UUID, float] = {}
    chunks: dict[uuid.UUID, RetrievedChunk] = {}
    for ranking in rankings:
        for chunk in ranking:
            totals[chunk.id] = totals.get(chunk.id, 0.0) + chunk.score
            chunks.setdefault(chunk.id, chunk)
    order = sorted(totals, key=lambda chunk_id: (-totals[chunk_id], str(chunk_id)))
    return [replace(chunks[chunk_id], score=totals[chunk_id]) for chunk_id in order[:top_k]]
