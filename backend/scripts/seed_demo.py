"""Create the demo clinic and ingest the FAKE sample documents in data/sample_clinic/.

Safe to run again: files already uploaded are skipped, and failed ones are retried.
Needs GOOGLE_API_KEY in .env (the documents are embedded with Gemini).

    uv run python -m scripts.seed_demo
    uv run python -m scripts.seed_demo --clerk-org-id org_...   # also link Clerk

Creating the clinic runs as the owner role. Uploading and ingesting run as clinic_app
with the clinic set, exactly like the API, so row-level security applies.
"""

import argparse
import asyncio
import sys
from pathlib import Path

from app.db.models import Document
from app.db.session import SessionLocal, engine, set_tenant
from app.services.documents import save_upload
from app.services.ingestion.embedder import get_embedder
from app.services.ingestion.pipeline import ingest_document
from scripts.create_clinic import SLUG_PATTERN, create_clinic

SAMPLE_DIR = Path(__file__).resolve().parents[1] / "data" / "sample_clinic"

# file name -> (title, category)
SAMPLE_DOCUMENTS = {
    "fees.pdf": ("Fee Schedule", "fees"),
    "doctor_timings.pdf": ("Doctor Timings", "timings"),
    "test_preparation.pdf": ("Test Preparation", "test_prep"),
    "appointment_policy.docx": ("Appointment and Follow-up Policy", "policies"),
    "faq_ur.txt": ("FAQ (Urdu)", "faq"),
}


async def seed(name: str, slug: str, clerk_org_id: str | None) -> bool:
    clinic_id = await create_clinic(name, slug, clerk_org_id)
    embedder = get_embedder()
    all_ready = True

    for filename, (title, category) in SAMPLE_DOCUMENTS.items():
        async with SessionLocal() as session:
            await set_tenant(session, clinic_id)
            result = await save_upload(
                session,
                clinic_id,
                data=(SAMPLE_DIR / filename).read_bytes(),
                filename=filename,
                title=title,
                category=category,
                uploaded_by=None,
            )
            document = result.document
            status, error = document.status, document.error_message

        if status != "ready":
            await ingest_document(clinic_id, document.id, embedder)
            async with SessionLocal() as session:
                await set_tenant(session, clinic_id)
                document = await session.get_one(Document, document.id)
                status, error = document.status, document.error_message
            note = ""
        else:
            note = " (already uploaded)"

        all_ready &= status == "ready"
        print(f"  {filename}: {status}{note}" + (f" - {error}" if error else ""))

    return all_ready


async def main_async(args: argparse.Namespace) -> bool:
    try:
        return await seed(args.name, args.slug, args.clerk_org_id)
    finally:
        await engine.dispose()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--name", default="Demo Clinic")
    parser.add_argument("--slug", default="demo-clinic")
    parser.add_argument("--clerk-org-id", help="org_... from the Clerk dashboard")
    args = parser.parse_args()
    if not SLUG_PATTERN.match(args.slug):
        parser.error("slug must be lowercase letters, numbers and dashes, e.g. demo-clinic")
    if args.clerk_org_id and not args.clerk_org_id.startswith("org_"):
        parser.error("Clerk organization IDs start with org_")

    if not asyncio.run(main_async(args)):
        print("Some documents are not ready. Fix the error above and run this again.")
        sys.exit(1)
    print("All sample documents are ready.")


if __name__ == "__main__":
    main()
