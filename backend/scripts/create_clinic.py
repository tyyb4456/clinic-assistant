"""Create a clinic, or update one, and link it to its Clerk organization.

Runs as the owner role (MIGRATION_DATABASE_URL): creating clinics is a platform admin
task, and the API's clinic_app role is not allowed to do it.

    uv run python -m scripts.create_clinic "Demo Clinic" demo-clinic --clerk-org-id org_...
"""

import argparse
import asyncio
import re
import uuid

from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

from app.core.config import get_settings

SLUG_PATTERN = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")


async def create_clinic(name: str, slug: str, clerk_org_id: str | None) -> uuid.UUID:
    engine = create_async_engine(get_settings().migration_database_url)
    try:
        async with engine.begin() as conn:
            row = await conn.execute(
                text(
                    """
                    INSERT INTO clinics (name, slug, clerk_org_id)
                    VALUES (:name, :slug, :org)
                    ON CONFLICT (slug) DO UPDATE
                        SET name = EXCLUDED.name,
                            clerk_org_id = COALESCE(EXCLUDED.clerk_org_id, clinics.clerk_org_id)
                    RETURNING id, (xmax = 0) AS created
                    """
                ),
                {"name": name, "slug": slug, "org": clerk_org_id},
            )
            clinic_id, created = row.one()
    finally:
        await engine.dispose()

    print(f"{'Created' if created else 'Updated'} clinic {name!r} ({slug}) id={clinic_id}")
    print(f"Patient chat: /c/{slug}")
    if clerk_org_id:
        print(f"Linked to Clerk organization {clerk_org_id}")
    return clinic_id


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("name")
    parser.add_argument("slug", help="lowercase letters, numbers and dashes")
    parser.add_argument("--clerk-org-id", help="org_... from the Clerk dashboard")
    args = parser.parse_args()

    if not SLUG_PATTERN.match(args.slug):
        parser.error("slug must be lowercase letters, numbers and dashes, e.g. demo-clinic")
    if args.clerk_org_id and not args.clerk_org_id.startswith("org_"):
        parser.error("Clerk organization IDs start with org_")

    asyncio.run(create_clinic(args.name, args.slug, args.clerk_org_id))


if __name__ == "__main__":
    main()
