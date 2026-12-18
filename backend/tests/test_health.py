import pytest
from httpx import ASGITransport, AsyncClient

from app.db.session import get_session
from app.main import app


@pytest.fixture
async def client():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c
    app.dependency_overrides.clear()


async def test_health_ok_with_database(client):
    """Needs the database running: docker compose up -d db"""
    response = await client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "db": "ok"}


async def test_health_reports_database_down(client):
    class BrokenSession:
        async def execute(self, *_args, **_kwargs):
            raise ConnectionError("database unreachable")

    async def broken_session():
        yield BrokenSession()

    app.dependency_overrides[get_session] = broken_session
    response = await client.get("/health")
    assert response.status_code == 503
    assert response.json() == {"status": "degraded", "db": "error"}
