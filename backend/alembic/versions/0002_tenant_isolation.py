"""tenant isolation: composite foreign keys, row-level security, clinic_app role, Clerk ids

See docs/DATABASE_SCHEMA.md, "Tenant isolation and auth".

Revision ID: 0002
Revises: 6b82654a560f
Create Date: 2026-12-18
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

from app.core.config import get_settings

revision: str = "0002"
down_revision: str | Sequence[str] | None = "6b82654a560f"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

APP_ROLE = "clinic_app"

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

# Tables other rows point to: they get UNIQUE (clinic_id, id)
REFERENCED_TABLES = (
    "users",
    "documents",
    "chunks",
    "conversations",
    "messages",
    "eval_questions",
    "eval_runs",
)

# Tables that only reached a clinic through a join until now
NEW_CLINIC_ID_TABLES = ("messages", "message_citations", "message_feedback", "eval_results")

# (table, column, target table, ON DELETE, old single-column FK name)
COMPOSITE_FKS = (
    ("documents", "replaces_document_id", "documents", None, "documents_replaces_document_id_fkey"),
    ("documents", "uploaded_by", "users", None, "documents_uploaded_by_fkey"),
    ("chunks", "document_id", "documents", "CASCADE", "chunks_document_id_fkey"),
    ("messages", "conversation_id", "conversations", "CASCADE", "messages_conversation_id_fkey"),
    ("message_citations", "message_id", "messages", "CASCADE", "message_citations_message_id_fkey"),
    ("message_citations", "chunk_id", "chunks", "CASCADE", "message_citations_chunk_id_fkey"),
    ("message_feedback", "message_id", "messages", "CASCADE", "message_feedback_message_id_fkey"),
    (
        "unanswered_questions",
        "resolved_by_document_id",
        "documents",
        None,
        "unanswered_questions_resolved_by_document_id_fkey",
    ),
    (
        "eval_questions",
        "expected_document_id",
        "documents",
        None,
        "eval_questions_expected_document_id_fkey",
    ),
    ("eval_results", "run_id", "eval_runs", "CASCADE", "eval_results_run_id_fkey"),
    ("eval_results", "question_id", "eval_questions", "CASCADE", "eval_results_question_id_fkey"),
)


def _sql_literal(value: str) -> str:
    return "'" + value.replace("'", "''") + "'"


def upgrade() -> None:
    # ── Clerk links ──
    op.add_column("clinics", sa.Column("clerk_org_id", sa.Text(), nullable=True))
    op.create_unique_constraint("clinics_clerk_org_id_key", "clinics", ["clerk_org_id"])

    op.drop_constraint("users_email_key", "users", type_="unique")
    op.drop_column("users", "password_hash")
    op.alter_column("users", "email", existing_type=sa.Text(), nullable=True)
    op.add_column("users", sa.Column("clerk_user_id", sa.Text(), nullable=False))
    op.add_column(
        "users",
        sa.Column(
            "last_seen_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
    )
    op.create_unique_constraint(
        "uq_users_clinic_clerk_user", "users", ["clinic_id", "clerk_user_id"]
    )

    # ── clinic_id on every tenant table ──
    for table in NEW_CLINIC_ID_TABLES:
        op.add_column(table, sa.Column("clinic_id", sa.UUID(), nullable=False))
        op.create_foreign_key(
            f"{table}_clinic_id_fkey", table, "clinics", ["clinic_id"], ["id"], ondelete="CASCADE"
        )

    # ── Composite foreign keys: a row can only point to rows of its own clinic ──
    for table in REFERENCED_TABLES:
        op.create_unique_constraint(f"uq_{table}_clinic_id", table, ["clinic_id", "id"])

    for table, column, target, ondelete, old_name in COMPOSITE_FKS:
        op.drop_constraint(old_name, table, type_="foreignkey")
        op.create_foreign_key(
            f"fk_{table}_{column}",
            table,
            target,
            ["clinic_id", column],
            ["clinic_id", "id"],
            ondelete=ondelete,
        )

    # ── Indexes ──
    op.create_index("idx_conversations_session", "conversations", ["clinic_id", "session_id"])
    op.drop_index("idx_messages_status", table_name="messages")
    op.create_index(
        "idx_messages_status",
        "messages",
        ["clinic_id", "answer_status", sa.literal_column("created_at DESC")],
    )

    # ── Functions ──
    op.execute(
        """
        CREATE FUNCTION current_clinic_id() RETURNS uuid
        LANGUAGE sql STABLE AS $$
            SELECT NULLIF(current_setting('app.clinic_id', true), '')::uuid
        $$
        """
    )
    # The only ways to find a clinic before one is set. They return the ID only.
    op.execute(
        """
        CREATE FUNCTION clinic_id_for_slug(p_slug text) RETURNS uuid
        LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
            SELECT id FROM clinics WHERE slug = p_slug
        $$
        """
    )
    op.execute(
        """
        CREATE FUNCTION clinic_id_for_clerk_org(p_org_id text) RETURNS uuid
        LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
            SELECT id FROM clinics WHERE clerk_org_id = p_org_id
        $$
        """
    )

    # ── Row-level security ──
    for table in TENANT_TABLES:
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
        op.execute(f"ALTER TABLE {table} FORCE ROW LEVEL SECURITY")
        op.execute(
            f"""
            CREATE POLICY tenant_isolation ON {table}
                USING (clinic_id = current_clinic_id())
                WITH CHECK (clinic_id = current_clinic_id())
            """
        )
    op.execute("ALTER TABLE clinics ENABLE ROW LEVEL SECURITY")
    op.execute("ALTER TABLE clinics FORCE ROW LEVEL SECURITY")
    op.execute(
        """
        CREATE POLICY tenant_isolation ON clinics
            USING (id = current_clinic_id())
            WITH CHECK (id = current_clinic_id())
        """
    )

    # ── App role: subject to RLS, can only read and write rows ──
    # Roles belong to the whole Postgres server, so create it only if it is missing.
    password = _sql_literal(get_settings().app_db_password)
    op.execute(
        f"""
        DO $$
        BEGIN
            IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '{APP_ROLE}') THEN
                CREATE ROLE {APP_ROLE} LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
            END IF;
        END $$
        """
    )
    op.execute(f"ALTER ROLE {APP_ROLE} PASSWORD {password}")
    op.execute(f"GRANT USAGE ON SCHEMA public TO {APP_ROLE}")
    op.execute(
        f"GRANT SELECT, INSERT, UPDATE, DELETE ON {', '.join(TENANT_TABLES)} TO {APP_ROLE}"
    )
    # The app reads and edits its own clinic's settings, but never creates or deletes clinics
    op.execute(f"GRANT SELECT, UPDATE ON clinics TO {APP_ROLE}")
    op.execute(
        "REVOKE EXECUTE ON FUNCTION clinic_id_for_slug(text), clinic_id_for_clerk_org(text) "
        "FROM PUBLIC"
    )
    op.execute(
        "GRANT EXECUTE ON FUNCTION clinic_id_for_slug(text), clinic_id_for_clerk_org(text) "
        f"TO {APP_ROLE}"
    )


def downgrade() -> None:
    # The role is shared by every database on the server, so only revoke its rights here.
    op.execute(f"REVOKE ALL ON {', '.join(TENANT_TABLES)}, clinics FROM {APP_ROLE}")
    op.execute(f"REVOKE USAGE ON SCHEMA public FROM {APP_ROLE}")

    for table in (*TENANT_TABLES, "clinics"):
        op.execute(f"DROP POLICY tenant_isolation ON {table}")
        op.execute(f"ALTER TABLE {table} NO FORCE ROW LEVEL SECURITY")
        op.execute(f"ALTER TABLE {table} DISABLE ROW LEVEL SECURITY")

    op.execute("DROP FUNCTION clinic_id_for_clerk_org(text)")
    op.execute("DROP FUNCTION clinic_id_for_slug(text)")
    op.execute("DROP FUNCTION current_clinic_id()")

    op.drop_index("idx_messages_status", table_name="messages")
    op.create_index(
        "idx_messages_status", "messages", ["answer_status", sa.literal_column("created_at DESC")]
    )
    op.drop_index("idx_conversations_session", table_name="conversations")

    for table, column, target, ondelete, old_name in reversed(COMPOSITE_FKS):
        op.drop_constraint(f"fk_{table}_{column}", table, type_="foreignkey")
        op.create_foreign_key(old_name, table, target, [column], ["id"], ondelete=ondelete)

    for table in reversed(REFERENCED_TABLES):
        op.drop_constraint(f"uq_{table}_clinic_id", table, type_="unique")

    for table in NEW_CLINIC_ID_TABLES:
        op.drop_constraint(f"{table}_clinic_id_fkey", table, type_="foreignkey")
        op.drop_column(table, "clinic_id")

    op.drop_constraint("uq_users_clinic_clerk_user", "users", type_="unique")
    op.drop_column("users", "last_seen_at")
    op.drop_column("users", "clerk_user_id")
    op.alter_column("users", "email", existing_type=sa.Text(), nullable=False)
    op.add_column("users", sa.Column("password_hash", sa.Text(), nullable=False))
    op.create_unique_constraint("users_email_key", "users", ["email"])

    op.drop_constraint("clinics_clerk_org_id_key", "clinics", type_="unique")
    op.drop_column("clinics", "clerk_org_id")
