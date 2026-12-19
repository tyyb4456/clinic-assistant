"""Clerk-style session tokens for tests, signed with a key generated in the test run."""

import time

import jwt

from app.core.clerk import KeySource

ISSUER = "https://test.clerk.example"
ORIGIN = "http://localhost:5173"


class StaticKeySource(KeySource):
    def __init__(self, public_key) -> None:
        self._key = jwt.PyJWK.from_dict(
            {**jwt.algorithms.RSAAlgorithm.to_jwk(public_key, as_dict=True), "alg": "RS256"}
        )

    def signing_key(self, token: str) -> jwt.PyJWK:
        return self._key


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


def auth_headers(key, org_id: str, role: str = "admin", sub: str = "user_test_1") -> dict:
    """Bearer header for a staff member of `org_id` (role "admin" = owner, "member" = staff)."""
    return {"Authorization": f"Bearer {make_token(key, org_id=org_id, role=role, sub=sub)}"}
