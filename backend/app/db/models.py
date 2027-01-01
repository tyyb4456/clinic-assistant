"""SQLAlchemy models. Source of truth for the design: docs/DATABASE_SCHEMA.md."""

import uuid
from datetime import datetime
from decimal import Decimal

from pgvector.sqlalchemy import HALFVEC
from sqlalchemy import (
    REAL,
    Boolean,
    CheckConstraint,
    Computed,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    Numeric,
    SmallInteger,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, TSVECTOR, UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

# gemini-embedding-001's full output size. Stored as halfvec (16-bit floats) because
# pgvector's HNSW index supports `vector` only up to 2000 dimensions (halfvec: 4000).
# Changing it needs a migration (see 0003_gemini_embeddings).
EMBEDDING_DIM = 3072


class Base(DeclarativeBase):
    pass


# Every table that holds one clinic's data. Each has clinic_id, a row-level security
# policy (migration 0002) and isolation tests. Add new tenant tables here.
TENANT_TABLES = (
    "users",
    "documents",
    "chunks",
    "conversations",
    "messages",
    "message_citations",
    "message_feedback",
    "unanswered_questions",
    "eval_questions",
    "eval_runs",
    "eval_results",
)


def tenant_unique(table: str) -> UniqueConstraint:
    """UNIQUE (clinic_id, id): the target of composite foreign keys."""
    return UniqueConstraint("clinic_id", "id", name=f"uq_{table}_clinic_id")


def same_clinic_fk(
    table: str, column: str, target: str, ondelete: str | None = None
) -> ForeignKeyConstraint:
    """(clinic_id, column) -> target (clinic_id, id), so a row can only point to its own clinic."""
    return ForeignKeyConstraint(
        ["clinic_id", column],
        [f"{target}.clinic_id", f"{target}.id"],
        name=f"fk_{table}_{column}",
        ondelete=ondelete,
    )


def uuid_pk() -> Mapped[uuid.UUID]:
    return mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )


def timestamp_now() -> Mapped[datetime]:
    return mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())


def clinic_fk() -> Mapped[uuid.UUID]:
    return mapped_column(
        UUID(as_uuid=True), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False
    )


# ─────────────────────────────────────────
# Tenancy and auth
# ─────────────────────────────────────────
class Clinic(Base):
    __tablename__ = "clinics"

    id: Mapped[uuid.UUID] = uuid_pk()
    name: Mapped[str] = mapped_column(Text, nullable=False)
    slug: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    # NULL until linked to its Clerk organization; staff cannot sign in before that
    clerk_org_id: Mapped[str | None] = mapped_column(Text, unique=True)
    default_language: Mapped[str] = mapped_column(Text, nullable=False, server_default="en")
    handoff_contact: Mapped[str | None] = mapped_column(Text)
    emergency_message: Mapped[str | None] = mapped_column(Text)
    # Emailed when a patient is handed off (services/alerts.py). NULL = no alerts
    notification_email: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = timestamp_now()


class PilotRequest(Base):
    """A "Book a free pilot" form entry. Not tenant data: no clinic exists yet. The API's
    role can only INSERT here (migration 0006)."""

    __tablename__ = "pilot_requests"
    __table_args__ = (
        CheckConstraint("doctors IN ('1','2-5','6+')", name="ck_pilot_requests_doctors"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    clinic_name: Mapped[str] = mapped_column(Text, nullable=False)
    contact_name: Mapped[str] = mapped_column(Text, nullable=False)
    contact: Mapped[str] = mapped_column(Text, nullable=False)  # email or WhatsApp number
    doctors: Mapped[str] = mapped_column(Text, nullable=False)
    message: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = timestamp_now()


class User(Base):
    """Mirror of a Clerk organization member. Clerk handles sign-in; no passwords here."""

    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("role IN ('owner', 'staff')", name="ck_users_role"),
        UniqueConstraint("clinic_id", "clerk_user_id", name="uq_users_clinic_clerk_user"),
        tenant_unique("users"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    clinic_id: Mapped[uuid.UUID] = clinic_fk()
    clerk_user_id: Mapped[str] = mapped_column(Text, nullable=False)
    email: Mapped[str | None] = mapped_column(Text)
    role: Mapped[str] = mapped_column(Text, nullable=False, server_default="staff")
    created_at: Mapped[datetime] = timestamp_now()
    last_seen_at: Mapped[datetime] = timestamp_now()
    # Set by the Clerk webhook when the member leaves the organization. The row stays,
    # because documents.uploaded_by points to it.
    removed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


# ─────────────────────────────────────────
# Knowledge base
# ─────────────────────────────────────────
class Document(Base):
    __tablename__ = "documents"
    __table_args__ = (
        CheckConstraint(
            "category IN ('fees','timings','test_prep','policies','faq','other')",
            name="ck_documents_category",
        ),
        CheckConstraint(
            "status IN ('pending','processing','ready','failed')",
            name="ck_documents_status",
        ),
        Index("idx_documents_clinic", "clinic_id", "is_active"),
        Index(
            "idx_documents_hash",
            "clinic_id",
            "file_hash",
            unique=True,
            postgresql_where=text("is_active"),
        ),
        tenant_unique("documents"),
        same_clinic_fk("documents", "replaces_document_id", "documents"),
        same_clinic_fk("documents", "uploaded_by", "users"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    clinic_id: Mapped[uuid.UUID] = clinic_fk()
    title: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[str] = mapped_column(Text, nullable=False, server_default="other")
    original_filename: Mapped[str] = mapped_column(Text, nullable=False)
    storage_path: Mapped[str] = mapped_column(Text, nullable=False)
    mime_type: Mapped[str] = mapped_column(Text, nullable=False)
    file_hash: Mapped[str] = mapped_column(Text, nullable=False)
    page_count: Mapped[int | None] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(Text, nullable=False, server_default="pending")
    error_message: Mapped[str | None] = mapped_column(Text)
    version: Mapped[int] = mapped_column(Integer, nullable=False, server_default="1")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))
    replaces_document_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    uploaded_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    created_at: Mapped[datetime] = timestamp_now()
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )


class Chunk(Base):
    __tablename__ = "chunks"
    __table_args__ = (
        UniqueConstraint("document_id", "chunk_index", name="uq_chunks_document_index"),
        Index(
            "idx_chunks_embedding",
            "embedding",
            postgresql_using="hnsw",
            postgresql_ops={"embedding": "halfvec_cosine_ops"},
            postgresql_where=text("is_active"),
        ),
        Index("idx_chunks_tsv", "tsv", postgresql_using="gin"),
        Index("idx_chunks_clinic", "clinic_id", postgresql_where=text("is_active")),
        tenant_unique("chunks"),
        same_clinic_fk("chunks", "document_id", "documents", ondelete="CASCADE"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    clinic_id: Mapped[uuid.UUID] = clinic_fk()
    document_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    chunk_index: Mapped[int] = mapped_column(Integer, nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    page_number: Mapped[int | None] = mapped_column(Integer)
    section_title: Mapped[str | None] = mapped_column(Text)
    bbox: Mapped[list | None] = mapped_column(JSONB)
    token_count: Mapped[int | None] = mapped_column(Integer)
    embedding: Mapped[list[float]] = mapped_column(HALFVEC(EMBEDDING_DIM), nullable=False)
    tsv: Mapped[str] = mapped_column(
        TSVECTOR, Computed("to_tsvector('simple', content)", persisted=True)
    )
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))
    created_at: Mapped[datetime] = timestamp_now()


# ─────────────────────────────────────────
# Chat
# ─────────────────────────────────────────
class Conversation(Base):
    __tablename__ = "conversations"
    __table_args__ = (
        CheckConstraint("channel IN ('web','whatsapp')", name="ck_conversations_channel"),
        Index("idx_conversations_clinic", "clinic_id", text("last_message_at DESC")),
        Index("idx_conversations_session", "clinic_id", "session_id"),
        tenant_unique("conversations"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    clinic_id: Mapped[uuid.UUID] = clinic_fk()
    # SHA-256 of the patient's session token, never the token itself
    session_id: Mapped[str] = mapped_column(Text, nullable=False)
    channel: Mapped[str] = mapped_column(Text, nullable=False, server_default="web")
    started_at: Mapped[datetime] = timestamp_now()
    last_message_at: Mapped[datetime] = timestamp_now()


class Message(Base):
    __tablename__ = "messages"
    __table_args__ = (
        CheckConstraint("role IN ('user','assistant')", name="ck_messages_role"),
        CheckConstraint(
            "intent IN ('info','booking','medical_advice','emergency','smalltalk','unknown')",
            name="ck_messages_intent",
        ),
        CheckConstraint(
            "answer_status IN ('answered','not_in_docs','handed_off','refused')",
            name="ck_messages_answer_status",
        ),
        Index("idx_messages_conversation", "conversation_id", "created_at"),
        Index("idx_messages_status", "clinic_id", "answer_status", text("created_at DESC")),
        tenant_unique("messages"),
        same_clinic_fk("messages", "conversation_id", "conversations", ondelete="CASCADE"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    clinic_id: Mapped[uuid.UUID] = clinic_fk()
    conversation_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    role: Mapped[str] = mapped_column(Text, nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    language: Mapped[str | None] = mapped_column(Text)
    intent: Mapped[str | None] = mapped_column(Text)
    answer_status: Mapped[str | None] = mapped_column(Text)
    model: Mapped[str | None] = mapped_column(Text)
    input_tokens: Mapped[int | None] = mapped_column(Integer)
    output_tokens: Mapped[int | None] = mapped_column(Integer)
    cost_usd: Mapped[Decimal | None] = mapped_column(Numeric(10, 6))
    latency_ms: Mapped[int | None] = mapped_column(Integer)
    created_at: Mapped[datetime] = timestamp_now()


class MessageCitation(Base):
    __tablename__ = "message_citations"
    __table_args__ = (
        Index("idx_citations_message", "message_id"),
        same_clinic_fk("message_citations", "message_id", "messages", ondelete="CASCADE"),
        same_clinic_fk("message_citations", "chunk_id", "chunks", ondelete="CASCADE"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    clinic_id: Mapped[uuid.UUID] = clinic_fk()
    message_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    chunk_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    rank: Mapped[int] = mapped_column(Integer, nullable=False)
    score: Mapped[float | None] = mapped_column(REAL)


class MessageFeedback(Base):
    __tablename__ = "message_feedback"
    __table_args__ = (
        CheckConstraint("rating IN (-1, 1)", name="ck_feedback_rating"),
        same_clinic_fk("message_feedback", "message_id", "messages", ondelete="CASCADE"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    clinic_id: Mapped[uuid.UUID] = clinic_fk()
    message_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    rating: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    comment: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = timestamp_now()


# ─────────────────────────────────────────
# Owner insights
# ─────────────────────────────────────────
class UnansweredQuestion(Base):
    __tablename__ = "unanswered_questions"
    __table_args__ = (
        CheckConstraint(
            "reason IN ('not_in_docs','low_confidence','handed_off')", name="ck_unanswered_reason"
        ),
        CheckConstraint("status IN ('open','resolved','ignored')", name="ck_unanswered_status"),
        UniqueConstraint("clinic_id", "question_normalized", name="uq_unanswered_question"),
        Index("idx_unanswered_open", "clinic_id", "status", text("occurrences DESC")),
        same_clinic_fk("unanswered_questions", "resolved_by_document_id", "documents"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    clinic_id: Mapped[uuid.UUID] = clinic_fk()
    question_normalized: Mapped[str] = mapped_column(Text, nullable=False)
    sample_question: Mapped[str] = mapped_column(Text, nullable=False)
    language: Mapped[str | None] = mapped_column(Text)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    occurrences: Mapped[int] = mapped_column(Integer, nullable=False, server_default="1")
    status: Mapped[str] = mapped_column(Text, nullable=False, server_default="open")
    resolved_by_document_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    first_asked_at: Mapped[datetime] = timestamp_now()
    last_asked_at: Mapped[datetime] = timestamp_now()


# ─────────────────────────────────────────
# Quality (evals)
# ─────────────────────────────────────────
class EvalQuestion(Base):
    __tablename__ = "eval_questions"
    __table_args__ = (
        CheckConstraint(
            "category IN ('fees','timings','test_prep','policy','medical_advice',"
            "'emergency','out_of_scope','adversarial')",
            name="ck_eval_questions_category",
        ),
        CheckConstraint(
            "expected_behavior IN ('answer','not_in_docs','handoff','refuse')",
            name="ck_eval_questions_behavior",
        ),
        tenant_unique("eval_questions"),
        UniqueConstraint("clinic_id", "key", name="uq_eval_questions_key"),
        same_clinic_fk("eval_questions", "expected_document_id", "documents"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    clinic_id: Mapped[uuid.UUID] = clinic_fk()
    key: Mapped[str] = mapped_column(Text, nullable=False)  # its id in evals/questions.jsonl
    question: Mapped[str] = mapped_column(Text, nullable=False)
    language: Mapped[str] = mapped_column(Text, nullable=False, server_default="en")
    category: Mapped[str] = mapped_column(Text, nullable=False)
    expected_behavior: Mapped[str] = mapped_column(Text, nullable=False)
    expected_answer: Mapped[str | None] = mapped_column(Text)
    expected_document_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))


class EvalRun(Base):
    __tablename__ = "eval_runs"
    __table_args__ = (tenant_unique("eval_runs"),)

    id: Mapped[uuid.UUID] = uuid_pk()
    clinic_id: Mapped[uuid.UUID] = clinic_fk()
    label: Mapped[str] = mapped_column(Text, nullable=False)
    config: Mapped[dict] = mapped_column(JSONB, nullable=False)
    started_at: Mapped[datetime] = timestamp_now()
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    question_count: Mapped[int | None] = mapped_column(Integer)  # set when it finishes
    error_count: Mapped[int | None] = mapped_column(Integer)


class EvalResult(Base):
    __tablename__ = "eval_results"
    __table_args__ = (
        CheckConstraint(
            "actual_behavior IN ('answer','not_in_docs','handoff','refuse')",
            name="ck_eval_results_behavior",
        ),
        CheckConstraint("answer_score BETWEEN 0 AND 1", name="ck_eval_results_score"),
        CheckConstraint("retrieval_rank >= 0", name="ck_eval_results_retrieval_rank"),
        CheckConstraint("context_score BETWEEN 0 AND 1", name="ck_eval_results_context_score"),
        CheckConstraint("grounded_score BETWEEN 0 AND 1", name="ck_eval_results_grounded_score"),
        UniqueConstraint("run_id", "question_id", name="uq_eval_results_run_question"),
        Index("idx_eval_results_run", "run_id"),
        same_clinic_fk("eval_results", "run_id", "eval_runs", ondelete="CASCADE"),
        same_clinic_fk("eval_results", "question_id", "eval_questions", ondelete="CASCADE"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    clinic_id: Mapped[uuid.UUID] = clinic_fk()
    run_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    question_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    actual_answer: Mapped[str | None] = mapped_column(Text)
    actual_behavior: Mapped[str | None] = mapped_column(Text)
    retrieved_chunk_ids: Mapped[list[uuid.UUID] | None] = mapped_column(ARRAY(UUID(as_uuid=True)))
    behavior_correct: Mapped[bool | None] = mapped_column(Boolean)
    answer_score: Mapped[float | None] = mapped_column(REAL)
    citation_hit: Mapped[bool | None] = mapped_column(Boolean)
    latency_ms: Mapped[int | None] = mapped_column(Integer)
    cost_usd: Mapped[Decimal | None] = mapped_column(Numeric(10, 6))
    error: Mapped[str | None] = mapped_column(Text)  # could not be run, even after retries
    judge_reason: Mapped[str | None] = mapped_column(Text)
    # First retrieved chunk from an expected document: 1 = first, 0 = none was retrieved
    retrieval_rank: Mapped[int | None] = mapped_column(Integer)
    context_score: Mapped[float | None] = mapped_column(REAL)  # expected facts were retrieved
    grounded_score: Mapped[float | None] = mapped_column(REAL)  # the answer sticks to them
    context_reason: Mapped[str | None] = mapped_column(Text)
