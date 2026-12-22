"""Test setup: a separate `clinic_test` database, migrated from scratch on each run.

The app connects as clinic_app (row-level security applies), exactly like in dev.
Seeding uses the owner role, which bypasses row-level security.

Needs the database running: docker compose up -d
"""

import asyncio
import os
import re
import shutil
import subprocess
import sys
import tempfile
import uuid
from dataclasses import dataclass
from pathlib import Path

import pytest
from sqlalchemy.engine import make_url

# Set TEST_DB to run parts of the suite at the same time, each on its own database
TEST_DB = os.environ.get("TEST_DB", "clinic_test")
if not re.fullmatch(r"clinic_test\w*", TEST_DB):  # it is dropped and recreated
    raise RuntimeError("TEST_DB must start with clinic_test")
BACKEND_DIR = Path(__file__).resolve().parents[1]


def _asyncpg_dsn(url) -> str:
    return url.set(drivername="postgresql").render_as_string(hide_password=False)


async def _recreate_database(admin_url) -> None:
    import asyncpg

    conn = await asyncpg.connect(_asyncpg_dsn(admin_url.set(database="postgres")))
    try:
        await conn.execute(f"DROP DATABASE IF EXISTS {TEST_DB} WITH (FORCE)")
        await conn.execute(f"CREATE DATABASE {TEST_DB}")
    finally:
        await conn.close()


def pytest_configure(config) -> None:
    # Read the real settings once, then point everything at the test database.
    from app.core.config import Settings, get_settings

    settings = Settings()
    app_url = make_url(settings.database_url).set(database=TEST_DB)
    owner_url = make_url(settings.migration_database_url).set(database=TEST_DB)
    os.environ["DATABASE_URL"] = app_url.render_as_string(hide_password=False)
    os.environ["MIGRATION_DATABASE_URL"] = owner_url.render_as_string(hide_password=False)
    os.environ["CLERK_ISSUER"] = "https://test.clerk.example"
    os.environ["CLERK_AUTHORIZED_PARTIES"] = "http://localhost:5173"
    # The webhook is off unless a test turns it on with its own secret
    os.environ["CLERK_WEBHOOK_SIGNING_SECRET"] = ""
    # Uploads go to a throwaway folder; no test may call the real embedding API
    os.environ["UPLOAD_DIR"] = tempfile.mkdtemp(prefix="clinic-test-uploads-")
    os.environ["GOOGLE_API_KEY"] = ""
    # ...nor the real LLM API (LLM_API_KEY wins over XKIRO_API_KEY from .env)
    os.environ["LLM_API_KEY"] = ""
    # ...nor send email. Tests that need it turn it on and replace mailer.send_email
    os.environ["SMTP_HOST"] = ""
    os.environ["PILOT_NOTIFY_EMAIL"] = ""
    get_settings.cache_clear()

    asyncio.run(_recreate_database(owner_url))
    subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head"],
        cwd=BACKEND_DIR,
        env=os.environ.copy(),
        check=True,
        capture_output=True,
    )


def pytest_unconfigure(config) -> None:
    upload_dir = os.environ.get("UPLOAD_DIR", "")
    if "clinic-test-uploads-" in upload_dir:
        shutil.rmtree(upload_dir, ignore_errors=True)


@pytest.fixture(scope="session")
def signing_key():
    from cryptography.hazmat.primitives.asymmetric import rsa

    return rsa.generate_private_key(public_exponent=65537, key_size=2048)


@pytest.fixture(scope="session")
def other_key():
    from cryptography.hazmat.primitives.asymmetric import rsa

    return rsa.generate_private_key(public_exponent=65537, key_size=2048)


@pytest.fixture
async def client(signing_key):
    """API client whose Clerk tokens are checked against `signing_key`."""
    from httpx import ASGITransport, AsyncClient

    from app.core.clerk import ClerkVerifier, get_clerk_verifier
    from app.main import app
    from tests.clerk_tokens import ISSUER, ORIGIN, StaticKeySource

    verifier = ClerkVerifier(ISSUER, [ORIGIN], StaticKeySource(signing_key.public_key()))
    app.dependency_overrides[get_clerk_verifier] = lambda: verifier
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture
async def chat_client():
    """API client for the patient chat. Tests choose the fakes with chat_helpers.use_model."""
    from httpx import ASGITransport, AsyncClient

    from app.main import app

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture(scope="session")
async def owner_engine():
    """Owner connection (bypasses RLS) for seeding and cleanup."""
    from sqlalchemy.ext.asyncio import create_async_engine

    from app.core.config import get_settings

    engine = create_async_engine(get_settings().migration_database_url)
    yield engine
    await engine.dispose()


@dataclass
class SeededClinic:
    id: uuid.UUID
    slug: str
    clerk_org_id: str
    user_id: uuid.UUID
    document_id: uuid.UUID
    chunk_id: uuid.UUID
    conversation_id: uuid.UUID
    message_id: uuid.UUID
    eval_question_id: uuid.UUID
    eval_run_id: uuid.UUID


async def _seed_clinic(conn, name: str) -> SeededClinic:
    """One row in every tenant table, all belonging to the same clinic."""
    from sqlalchemy import text

    from app.db.models import EMBEDDING_DIM

    suffix = uuid.uuid4().hex[:8]
    ids = {key: uuid.uuid4() for key in SeededClinic.__dataclass_fields__ if key.endswith("id")}
    c = SeededClinic(
        id=ids["id"],
        slug=f"{name}-{suffix}",
        clerk_org_id=f"org_{name}_{suffix}",
        user_id=ids["user_id"],
        document_id=ids["document_id"],
        chunk_id=ids["chunk_id"],
        conversation_id=ids["conversation_id"],
        message_id=ids["message_id"],
        eval_question_id=ids["eval_question_id"],
        eval_run_id=ids["eval_run_id"],
    )
    zero_vector = "[" + ",".join(["0"] * EMBEDDING_DIM) + "]"
    statements = [
        (
            "INSERT INTO clinics (id, name, slug, clerk_org_id) VALUES (:id, :name, :slug, :org)",
            {"id": c.id, "name": f"Clinic {name}", "slug": c.slug, "org": c.clerk_org_id},
        ),
        (
            "INSERT INTO users (id, clinic_id, clerk_user_id, role) "
            "VALUES (:id, :c, :clerk, 'owner')",
            {"id": c.user_id, "c": c.id, "clerk": f"user_{name}_{suffix}"},
        ),
        (
            "INSERT INTO documents (id, clinic_id, title, original_filename, storage_path, "
            "mime_type, file_hash, uploaded_by) "
            "VALUES (:id, :c, 'Fees', 'fees.pdf', 'p', 'application/pdf', :h, :u)",
            {"id": c.document_id, "c": c.id, "h": suffix, "u": c.user_id},
        ),
        (
            "INSERT INTO chunks (id, clinic_id, document_id, chunk_index, content, embedding) "
            "VALUES (:id, :c, :d, 0, 'Consultation fee Rs 2000', CAST(:e AS halfvec))",
            {"id": c.chunk_id, "c": c.id, "d": c.document_id, "e": zero_vector},
        ),
        (
            "INSERT INTO conversations (id, clinic_id, session_id) VALUES (:id, :c, :s)",
            {"id": c.conversation_id, "c": c.id, "s": f"hash-{suffix}"},
        ),
        (
            "INSERT INTO messages (id, clinic_id, conversation_id, role, content) "
            "VALUES (:id, :c, :conv, 'user', 'What is the fee?')",
            {"id": c.message_id, "c": c.id, "conv": c.conversation_id},
        ),
        (
            "INSERT INTO message_citations (clinic_id, message_id, chunk_id, rank) "
            "VALUES (:c, :m, :ch, 1)",
            {"c": c.id, "m": c.message_id, "ch": c.chunk_id},
        ),
        (
            "INSERT INTO message_feedback (clinic_id, message_id, rating) VALUES (:c, :m, 1)",
            {"c": c.id, "m": c.message_id},
        ),
        (
            "INSERT INTO unanswered_questions (clinic_id, question_normalized, sample_question, "
            "reason) VALUES (:c, 'parking?', 'Parking?', 'not_in_docs')",
            {"c": c.id},
        ),
        (
            "INSERT INTO eval_questions (id, clinic_id, key, question, category, "
            "expected_behavior) VALUES (:id, :c, 'fees-en-01', 'Fee?', 'fees', 'answer')",
            {"id": c.eval_question_id, "c": c.id},
        ),
        (
            "INSERT INTO eval_runs (id, clinic_id, label, config) VALUES (:id, :c, 'r', '{}')",
            {"id": c.eval_run_id, "c": c.id},
        ),
        (
            "INSERT INTO eval_results (clinic_id, run_id, question_id) VALUES (:c, :r, :q)",
            {"c": c.id, "r": c.eval_run_id, "q": c.eval_question_id},
        ),
    ]
    for sql, params in statements:
        await conn.execute(text(sql), params)
    return c


@pytest.fixture
async def clinics(owner_engine):
    """Two clinics, A and B, each with one row in every tenant table."""
    from sqlalchemy import text

    async with owner_engine.begin() as conn:
        a = await _seed_clinic(conn, "a")
        b = await _seed_clinic(conn, "b")
    yield a, b
    async with owner_engine.begin() as conn:
        await conn.execute(text("DELETE FROM clinics WHERE id IN (:a, :b)"), {"a": a.id, "b": b.id})


@pytest.fixture
async def app_session():
    """A session as clinic_app, the role the API uses. No clinic set yet."""
    from app.db.session import SessionLocal

    async with SessionLocal() as session:
        yield session


SAMPLE_DIR = BACKEND_DIR / "data" / "sample_clinic"
SAMPLE_FILES = {
    "fees.pdf": ("Fee Schedule", "fees"),
    "doctor_timings.pdf": ("Doctor Timings", "timings"),
    "test_preparation.pdf": ("Test Preparation", "test_prep"),
    "appointment_policy.docx": ("Appointment and Follow-up Policy", "policies"),
    "faq_ur.txt": ("FAQ (Urdu)", "faq"),
}


@dataclass
class SampleClinic:
    id: uuid.UUID
    slug: str
    documents: dict[str, uuid.UUID]  # filename -> document id


@pytest.fixture(scope="session")
async def sample_clinic(owner_engine):
    """A clinic with the fake sample documents ingested (bag-of-words embeddings)."""
    from sqlalchemy import text

    from tests.fakes import ingest

    slug = f"sample-{uuid.uuid4().hex[:8]}"
    async with owner_engine.begin() as conn:
        clinic_id = await conn.scalar(
            text(
                "INSERT INTO clinics (name, slug, handoff_contact) "
                "VALUES ('Sample Clinic', :slug, '0300-0000000') RETURNING id"
            ),
            {"slug": slug},
        )
    files = {
        name: (title, category, (SAMPLE_DIR / name).read_bytes())
        for name, (title, category) in SAMPLE_FILES.items()
    }
    documents = await ingest(clinic_id, files)
    yield SampleClinic(id=clinic_id, slug=slug, documents=documents)
    async with owner_engine.begin() as conn:
        await conn.execute(text("DELETE FROM clinics WHERE id = :id"), {"id": clinic_id})
