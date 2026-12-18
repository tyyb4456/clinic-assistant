"""scripts/reset_demo.py wipes one clinic's data and nothing of any other clinic."""

from pathlib import Path

from sqlalchemy import text

from app.core.config import get_settings
from scripts.reset_demo import reset

TABLES = ("documents", "chunks", "conversations", "messages", "unanswered_questions")


async def counts(owner_engine, clinic_id) -> dict[str, int]:
    async with owner_engine.connect() as conn:
        return {
            table: await conn.scalar(
                text(f"SELECT count(*) FROM {table} WHERE clinic_id = :c"), {"c": clinic_id}
            )
            for table in TABLES
        }


async def test_dry_run_deletes_nothing(clinics, owner_engine):
    a, _ = clinics
    before = await counts(owner_engine, a.id)
    assert await reset(a.slug, confirmed=False)
    assert await counts(owner_engine, a.id) == before


async def test_reset_wipes_only_that_clinic(clinics, owner_engine):
    a, b = clinics
    upload_dir = Path(get_settings().upload_dir) / str(a.id)
    upload_dir.mkdir(parents=True, exist_ok=True)
    (upload_dir / "old.pdf").write_bytes(b"%PDF-")
    b_before = await counts(owner_engine, b.id)

    assert await reset(a.slug, confirmed=True)

    assert set((await counts(owner_engine, a.id)).values()) == {0}
    assert await counts(owner_engine, b.id) == b_before
    assert not upload_dir.exists()
    async with owner_engine.connect() as conn:
        assert await conn.scalar(text("SELECT count(*) FROM clinics WHERE id = :c"), {"c": a.id})
        users = text("SELECT count(*) FROM users WHERE clinic_id = :c")
        assert await conn.scalar(users, {"c": a.id})


async def test_unknown_slug_fails(clinics):
    assert not await reset("no-such-clinic", confirmed=True)
