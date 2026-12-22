"""Show the pilot requests sent from the landing page, newest first.

Runs as the owner role (MIGRATION_DATABASE_URL): the API's role cannot read them.

    uv run python -m scripts.list_pilot_requests
"""

import asyncio
import sys

from sqlalchemy import select
from sqlalchemy.ext.asyncio import create_async_engine

from app.core.config import get_settings
from app.db.models import PilotRequest


async def main() -> None:
    engine = create_async_engine(get_settings().migration_database_url)
    try:
        async with engine.connect() as conn:
            query = select(PilotRequest.__table__).order_by(PilotRequest.created_at.desc())
            requests = (await conn.execute(query)).all()
    finally:
        await engine.dispose()

    print(f"{len(requests)} pilot request(s)")
    for r in requests:
        print(f"\n{r.created_at:%Y-%m-%d %H:%M}  {r.clinic_name} ({r.doctors} doctors)")
        print(f"  {r.contact_name}, {r.contact}")
        if r.message:
            print(f"  {r.message}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # Urdu names on a Windows console
    asyncio.run(main())
