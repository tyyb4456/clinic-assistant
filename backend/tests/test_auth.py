"""Staff auth: Clerk token checks and the clinic each token maps to.

Tokens are signed with an RSA key generated here, so no network or Clerk account is needed.
"""

import time
import uuid

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import HTTPException
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

from app.core.clerk import ClerkVerifier, KeySource, get_clerk_verifier
from app.core.tenant import TenantContext, get_or_404, require_owner
from app.db.models import Document
from app.db.session import set_tenant
from app.main import app

ISSUER = "https://test.clerk.example"
ORIGIN = "http://localhost:5173"


class StaticKeySource(KeySource):
    def __init__(self, public_key) -> None:
        self._key = jwt.PyJWK.from_dict(
            {**jwt.algorithms.RSAAlgorithm.to_jwk(public_key, as_dict=True), "alg": "RS256"}
        )

    def signing_key(self, token: str) -> jwt.PyJWK:
        return self._key


@pytest.fixture(scope="module")
def signing_key():
    return rsa.generate_private_key(public_exponent=65537, key_size=2048)


@pytest.fixture(scope="module")
def other_key():
    return rsa.generate_private_key(public_exponent=65537, key_size=2048)


def make_token(key, *, org_id: str | None, role: str = "admin", version: int = 2, **overrides):
    now = int(time.time())
    claims = {
        "sub": "user_test_1",
        "sid": "sess_1",
        "iss": ISSUER,
        "azp": ORIGIN,
        "iat": now,
        "nbf": now,
        "exp": now + 60,
        "sts": "active",
    }
    if org_id and version == 2:
        claims |= {"v": 2, "o": {"id": org_id, "rol": role, "slg": "demo"}}
    elif org_id:
        claims |= {"org_id": org_id, "org_role": f"org:{role}"}
    claims |= overrides
    claims = {k: v for k, v in claims.items() if v is not None}
    return jwt.encode(claims, key, algorithm="RS256")


@pytest.fixture
async def client(signing_key):
    verifier = ClerkVerifier(ISSUER, [ORIGIN], StaticKeySource(signing_key.public_key()))
    app.dependency_overrides[get_clerk_verifier] = lambda: verifier
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c
    app.dependency_overrides.clear()


async def get_me(client, token: str | None):
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    return await client.get("/admin/me", headers=headers)


# ── Valid tokens ──
async def test_v2_admin_token_maps_to_owner_of_its_clinic(client, clinics, signing_key):
    a, b = clinics
    response = await get_me(client, make_token(signing_key, org_id=b.clerk_org_id))
    assert response.status_code == 200
    body = response.json()
    assert body["role"] == "owner"
    assert body["clinic"] == {"id": str(b.id), "name": "Clinic b", "slug": b.slug}


async def test_v1_member_token_maps_to_staff(client, clinics, signing_key):
    a, _ = clinics
    token = make_token(signing_key, org_id=a.clerk_org_id, role="member", version=1)
    response = await get_me(client, token)
    assert response.status_code == 200
    assert response.json()["role"] == "staff"
    assert response.json()["clinic"]["id"] == str(a.id)


async def test_first_sign_in_creates_one_user_row(client, clinics, signing_key, owner_engine):
    a, _ = clinics
    token = make_token(signing_key, org_id=a.clerk_org_id, sub="user_new")
    first = await get_me(client, token)
    second = await get_me(client, token)
    assert first.json()["user_id"] == second.json()["user_id"]
    async with owner_engine.connect() as conn:
        count = await conn.scalar(
            text("SELECT count(*) FROM users WHERE clinic_id = :c AND clerk_user_id = 'user_new'"),
            {"c": a.id},
        )
    assert count == 1


async def test_token_without_azp_is_accepted(client, clinics, signing_key):
    a, _ = clinics
    response = await get_me(client, make_token(signing_key, org_id=a.clerk_org_id, azp=None))
    assert response.status_code == 200


# ── Rejected tokens ──
@pytest.mark.parametrize(
    ("overrides", "expected_status"),
    [
        ({"exp": int(time.time()) - 60}, 401),  # expired
        ({"nbf": int(time.time()) + 300}, 401),  # not valid yet
        ({"iss": "https://evil.example"}, 401),  # another Clerk instance
        ({"azp": "https://evil.example"}, 401),  # token taken from another site
        ({"sts": "pending"}, 403),  # sign-in not finished
    ],
)
async def test_bad_tokens_are_rejected(client, clinics, signing_key, overrides, expected_status):
    a, _ = clinics
    token = make_token(signing_key, org_id=a.clerk_org_id, **overrides)
    assert (await get_me(client, token)).status_code == expected_status


async def test_token_signed_with_another_key_is_rejected(client, clinics, other_key):
    a, _ = clinics
    response = await get_me(client, make_token(other_key, org_id=a.clerk_org_id))
    assert response.status_code == 401


async def test_hs256_token_is_rejected(client, clinics):
    a, _ = clinics
    token = jwt.encode(
        {
            "sub": "u",
            "iss": ISSUER,
            "iat": int(time.time()),
            "exp": int(time.time()) + 60,
            "o": {"id": a.clerk_org_id, "rol": "admin"},
        },
        "a-shared-secret-that-is-long-enough-for-hs256",
        algorithm="HS256",
    )
    assert (await get_me(client, token)).status_code == 401


@pytest.mark.parametrize("header", [None, "Bearer", "Basic abc", "Bearer not-a-jwt"])
async def test_missing_or_malformed_header(client, header):
    headers = {"Authorization": header} if header else {}
    response = await client.get("/admin/me", headers=headers)
    assert response.status_code == 401


async def test_token_without_organization_is_forbidden(client, signing_key):
    response = await get_me(client, make_token(signing_key, org_id=None))
    assert response.status_code == 403


async def test_unlinked_organization_is_forbidden(client, signing_key):
    response = await get_me(client, make_token(signing_key, org_id="org_not_linked"))
    assert response.status_code == 403


# ── Permissions ──
async def test_other_clinics_record_is_not_found(clinics, app_session):
    a, b = clinics
    await set_tenant(app_session, b.id)
    ctx = TenantContext(clinic_id=b.id, kind="staff", role="owner")
    assert (await get_or_404(app_session, ctx, Document, b.document_id)).id == b.document_id
    with pytest.raises(HTTPException) as exc:
        await get_or_404(app_session, ctx, Document, a.document_id)
    assert exc.value.status_code == 404


def test_require_owner():
    owner = TenantContext(clinic_id=uuid.uuid4(), kind="staff", role="owner")
    staff = TenantContext(clinic_id=uuid.uuid4(), kind="staff", role="staff")
    assert require_owner(owner) is owner
    with pytest.raises(HTTPException) as exc:
        require_owner(staff)
    assert exc.value.status_code == 403
