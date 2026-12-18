"""Checks Clerk session tokens (staff sign-in).

Follows Clerk's manual JWT verification steps: RS256 signature against the instance's
JWKS, `exp`/`nbf`, issuer, `azp` against our allowed origins, and an active organization.
Supports session token v2 (`o` claim, role without the `org:` prefix) and v1
(`org_id` / `org_role`, role with the prefix).
"""

import logging
from dataclasses import dataclass
from functools import lru_cache
from typing import Literal

import jwt
from fastapi.concurrency import run_in_threadpool

from app.core.config import get_settings

logger = logging.getLogger(__name__)

Role = Literal["owner", "staff"]

# Clerk's default organization roles. Any other (custom) role gets the lowest rights.
_ROLE_MAP: dict[str, Role] = {"admin": "owner", "member": "staff"}


class ClerkAuthError(Exception):
    """The token is missing, invalid or expired (HTTP 401)."""


class NoActiveOrganization(Exception):
    """The token is valid but has no active organization (HTTP 403)."""


@dataclass(frozen=True)
class ClerkIdentity:
    user_id: str
    org_id: str
    role: Role
    session_id: str | None


class KeySource:
    """Where signing keys come from. Tests swap in a local key."""

    def signing_key(self, token: str) -> jwt.PyJWK:
        raise NotImplementedError


class JwksKeySource(KeySource):
    def __init__(self, jwks_url: str) -> None:
        # Caches keys and refetches when it sees an unknown key ID
        self._client = jwt.PyJWKClient(jwks_url, cache_keys=True, lifespan=3600)

    def signing_key(self, token: str) -> jwt.PyJWK:
        return self._client.get_signing_key_from_jwt(token)


def _map_role(raw: str | None) -> Role:
    if not raw:
        return "staff"
    return _ROLE_MAP.get(raw.removeprefix("org:"), "staff")


class ClerkVerifier:
    def __init__(self, issuer: str, authorized_parties: list[str], keys: KeySource) -> None:
        if not issuer:
            raise RuntimeError("CLERK_ISSUER is not set")
        self.issuer = issuer.rstrip("/")
        self.authorized_parties = set(authorized_parties)
        self.keys = keys

    def verify_sync(self, token: str) -> ClerkIdentity:
        try:
            key = self.keys.signing_key(token)
            claims = jwt.decode(
                token,
                key.key,
                algorithms=["RS256"],
                issuer=self.issuer,
                options={"require": ["exp", "iat", "iss", "sub"], "verify_aud": False},
                leeway=5,
            )
        except jwt.PyJWTError as exc:
            raise ClerkAuthError(str(exc)) from exc

        # azp is the browser origin. Clerk omits it for some backend-only tokens.
        azp = claims.get("azp")
        if azp is not None and azp not in self.authorized_parties:
            raise ClerkAuthError(f"origin {azp!r} is not allowed")

        # A pending session has not finished sign-in steps (e.g. choosing an organization)
        if claims.get("sts") == "pending":
            raise NoActiveOrganization("session is pending")

        org = claims.get("o") if isinstance(claims.get("o"), dict) else None
        org_id = org.get("id") if org else claims.get("org_id")
        org_role = org.get("rol") if org else claims.get("org_role")
        if not org_id:
            raise NoActiveOrganization("no active organization")

        return ClerkIdentity(
            user_id=claims["sub"],
            org_id=org_id,
            role=_map_role(org_role),
            session_id=claims.get("sid"),
        )

    async def verify(self, token: str) -> ClerkIdentity:
        # Fetching keys does network I/O the first time, so keep it off the event loop
        return await run_in_threadpool(self.verify_sync, token)


@lru_cache
def get_clerk_verifier() -> ClerkVerifier:
    settings = get_settings()
    return ClerkVerifier(
        issuer=settings.clerk_issuer,
        authorized_parties=settings.clerk_authorized_party_list,
        keys=JwksKeySource(settings.clerk_jwks_url),
    )
