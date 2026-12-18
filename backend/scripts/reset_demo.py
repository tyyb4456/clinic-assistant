"""Wipe one clinic's demo data: documents (and their chunks), uploaded files,
conversations and unanswered questions. The clinic, its Clerk link and its staff stay.

Runs as clinic_app with the clinic set, so row-level security guarantees that no other
clinic's rows can be touched. Without --yes it only shows what would be deleted.

    uv run python -m scripts.reset_demo --slug demo-clinic          # dry run
    uv run python -m scripts.reset_demo --slug demo-clinic --yes    # delete
    uv run python -m scripts.seed_demo                              # load the samples again
"""

import argparse
import asyncio
import shutil
import sys
from pathlib import Path

from sqlalchemy import func, select, text

from app.core.config import get_settings
from app.db.session import SessionLocal, engine, set_tenant

# Order matters: rows that point to documents go first. Conversations take their
# messages, citations and feedback with them (ON DELETE CASCADE).
COUNTS = {
    "documents": "SELECT count(*) FROM documents WHERE clinic_id = :c",
    "chunks": "SELECT count(*) FROM chunks WHERE clinic_id = :c",
    "conversations": "SELECT count(*) FROM conversations WHERE clinic_id = :c",
    "unanswered questions": "SELECT count(*) FROM unanswered_questions WHERE clinic_id = :c",
}
DELETES = (
    "DELETE FROM unanswered_questions WHERE clinic_id = :c",
    "DELETE FROM conversations WHERE clinic_id = :c",
    # Evals (Phase 6) are kept; they just stop pointing at the deleted documents
    "UPDATE eval_questions SET expected_document_id = NULL WHERE clinic_id = :c",
    "DELETE FROM documents WHERE clinic_id = :c",
)


async def reset(slug: str, confirmed: bool) -> bool:
    async with SessionLocal() as session:
        clinic_id = await session.scalar(select(func.clinic_id_for_slug(slug)))
        if clinic_id is None:
            print(f"No clinic with slug {slug!r}")
            return False
        await set_tenant(session, clinic_id)

        params = {"c": clinic_id}
        for label, sql in COUNTS.items():
            print(f"  {label}: {await session.scalar(text(sql), params)}")
        upload_dir = Path(get_settings().upload_dir) / str(clinic_id)
        print(f"  uploaded files in {upload_dir}")

        if not confirmed:
            print("Dry run. Add --yes to delete all of the above.")
            return True

        for sql in DELETES:
            await session.execute(text(sql), params)
        await session.commit()

    shutil.rmtree(upload_dir, ignore_errors=True)
    print(f"Reset clinic {slug!r}.")
    return True


async def main_async(args: argparse.Namespace) -> bool:
    try:
        return await reset(args.slug, args.yes)
    finally:
        await engine.dispose()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--slug", default="demo-clinic")
    parser.add_argument("--yes", action="store_true", help="really delete")
    args = parser.parse_args()
    if not asyncio.run(main_async(args)):
        sys.exit(1)


if __name__ == "__main__":
    main()
