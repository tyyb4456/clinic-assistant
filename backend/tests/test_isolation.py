"""Database-level tenant isolation, tested as clinic_app (the API's role).

These queries deliberately leave out `WHERE clinic_id = ...`: row-level security alone
must keep each clinic's data separate.
"""

import pytest
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError, IntegrityError

from app.db.models import TENANT_TABLES
from app.db.session import SessionLocal, set_tenant


@pytest.mark.parametrize("table", [*TENANT_TABLES, "clinics"])
async def test_no_clinic_set_sees_nothing(clinics, app_session, table):
    count = await app_session.scalar(text(f"SELECT count(*) FROM {table}"))
    assert count == 0


@pytest.mark.parametrize("table", TENANT_TABLES)
async def test_clinic_sees_only_its_own_rows(clinics, app_session, table):
    a, b = clinics
    await set_tenant(app_session, b.id)
    rows = (await app_session.execute(text(f"SELECT clinic_id FROM {table}"))).scalars().all()
    assert rows == [b.id]


async def test_clinics_table_shows_only_own_clinic(clinics, app_session):
    a, b = clinics
    await set_tenant(app_session, b.id)
    slugs = (await app_session.execute(text("SELECT slug FROM clinics"))).scalars().all()
    assert slugs == [b.slug]


async def test_cannot_insert_row_for_another_clinic(clinics, app_session):
    a, b = clinics
    await set_tenant(app_session, b.id)
    with pytest.raises(DBAPIError, match="row-level security"):
        await app_session.execute(
            text("INSERT INTO conversations (clinic_id, session_id) VALUES (:a, 'x')"),
            {"a": a.id},
        )


async def test_cannot_move_own_row_to_another_clinic(clinics, app_session):
    a, b = clinics
    await set_tenant(app_session, b.id)
    with pytest.raises(DBAPIError, match="row-level security"):
        await app_session.execute(
            text("UPDATE conversations SET clinic_id = :a WHERE id = :id"),
            {"a": a.id, "id": b.conversation_id},
        )


@pytest.mark.parametrize(
    "sql",
    [
        "UPDATE documents SET title = 'hacked' WHERE id = :id",
        "DELETE FROM documents WHERE id = :id",
    ],
)
async def test_cannot_change_another_clinics_rows(clinics, app_session, owner_engine, sql):
    a, b = clinics
    await set_tenant(app_session, b.id)
    result = await app_session.execute(text(sql), {"id": a.document_id})
    await app_session.commit()
    assert result.rowcount == 0

    async with owner_engine.connect() as conn:
        title = await conn.scalar(
            text("SELECT title FROM documents WHERE id = :id"), {"id": a.document_id}
        )
    assert title == "Fees"


@pytest.mark.parametrize(
    ("sql", "foreign_key"),
    [
        (
            "INSERT INTO message_citations (clinic_id, message_id, chunk_id, rank) "
            "VALUES (:b, :b_message, :a_chunk, 1)",
            "fk_message_citations_chunk_id",
        ),
        (
            "INSERT INTO messages (clinic_id, conversation_id, role, content) "
            "VALUES (:b, :a_conversation, 'user', 'hi')",
            "fk_messages_conversation_id",
        ),
        (
            "UPDATE documents SET replaces_document_id = :a_document WHERE id = :b_document",
            "fk_documents_replaces_document_id",
        ),
        (
            "INSERT INTO eval_results (clinic_id, run_id, question_id) "
            "VALUES (:b, :b_run, :a_question)",
            "fk_eval_results_question_id",
        ),
    ],
)
async def test_cross_clinic_links_are_rejected(clinics, owner_engine, sql, foreign_key):
    """Even the owner role (which bypasses RLS) cannot link rows across clinics."""
    a, b = clinics
    params = {
        "b": b.id,
        "b_message": b.message_id,
        "b_document": b.document_id,
        "a_chunk": a.chunk_id,
        "a_conversation": a.conversation_id,
        "a_document": a.document_id,
        "b_run": b.eval_run_id,
        "a_question": a.eval_question_id,
    }
    with pytest.raises(IntegrityError, match=foreign_key):
        async with owner_engine.begin() as conn:
            await conn.execute(text(sql), params)


@pytest.mark.parametrize(
    ("sql", "error"),
    [
        ("ALTER TABLE documents DISABLE ROW LEVEL SECURITY", "must be owner"),
        ("SET row_security = off; SELECT count(*) FROM documents", "row-level security"),
        ("INSERT INTO clinics (name, slug) VALUES ('Fake', 'fake')", "permission denied"),
        ("DELETE FROM clinics", "permission denied"),
        ("SELECT * FROM alembic_version", "permission denied"),
    ],
)
async def test_app_role_cannot_escape(clinics, sql, error):
    async with SessionLocal() as session:
        await set_tenant(session, clinics[1].id)
        with pytest.raises(DBAPIError, match=error):
            for statement in sql.split(";"):
                await session.execute(text(statement))


async def test_clinic_survives_commit(clinics, app_session):
    a, b = clinics
    await set_tenant(app_session, b.id)
    await app_session.commit()  # a new transaction starts after this
    rows = (await app_session.execute(text("SELECT clinic_id FROM documents"))).scalars().all()
    assert rows == [b.id]


async def test_clinic_does_not_leak_to_next_session(clinics):
    """Connections are pooled; the next request must not inherit the previous clinic."""
    a, b = clinics
    async with SessionLocal() as first:
        await set_tenant(first, a.id)
        assert await first.scalar(text("SELECT count(*) FROM documents")) == 1
    async with SessionLocal() as second:
        assert await second.scalar(text("SELECT count(*) FROM documents")) == 0


async def test_lookup_functions_work_before_clinic_is_set(clinics, app_session):
    a, b = clinics
    by_slug = await app_session.scalar(text("SELECT clinic_id_for_slug(:s)"), {"s": a.slug})
    by_org = await app_session.scalar(
        text("SELECT clinic_id_for_clerk_org(:o)"), {"o": b.clerk_org_id}
    )
    unknown = await app_session.scalar(text("SELECT clinic_id_for_slug('no-such-clinic')"))
    assert (by_slug, by_org, unknown) == (a.id, b.id, None)
