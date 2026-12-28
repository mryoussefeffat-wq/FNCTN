"""JWT access tokens (PyJWT) and cryptographically secure opaque tokens."""

from datetime import datetime, timedelta, timezone
import hashlib
import secrets
import uuid
from typing import Any, Dict, Iterable, Optional

import jwt
from jwt import InvalidTokenError

from config import (
    ACCESS_TOKEN_EXPIRE_MINUTES,
    JWT_ALGORITHM,
    JWT_AUDIENCE,
    JWT_ISSUER,
    JWT_SECRET,
)


VALID_PORTALS = {"athlete", "staff", "university", "scout"}


def create_access_token(
    user_id: str,
    roles: Iterable[str],
    token_version: int,
    portal: str = "athlete",
    expires_minutes: Optional[int] = None,
) -> str:
    """Mint a short-lived signed access JWT carrying sub, roles, ver, portal, and strict type='access'."""
    clean_portal = str(portal or "athlete").strip().lower()
    if clean_portal not in VALID_PORTALS:
        raise ValueError(f"Invalid portal claim: {portal}")
    now = datetime.now(timezone.utc)
    ttl = expires_minutes if expires_minutes is not None else ACCESS_TOKEN_EXPIRE_MINUTES
    payload: Dict[str, Any] = {
        "sub": str(user_id),
        "roles": [str(r).upper() for r in roles],
        "ver": int(token_version),
        "portal": clean_portal,
        "type": "access",
        "iss": JWT_ISSUER,
        "aud": JWT_AUDIENCE,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=ttl)).timestamp()),
        "jti": str(uuid.uuid4()),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def decode_access_token(token: str) -> Dict[str, Any]:
    """Decode and strictly validate an access JWT. Raises InvalidTokenError on any violation."""
    claims = jwt.decode(
        token,
        JWT_SECRET,
        algorithms=[JWT_ALGORITHM],
        audience=JWT_AUDIENCE,
        issuer=JWT_ISSUER,
        options={"require": ["sub", "roles", "ver", "portal", "type", "exp", "iat"]},
    )
    if claims.get("type") != "access":
        raise InvalidTokenError("Token is not an access token")
    if not isinstance(claims.get("roles"), list):
        raise InvalidTokenError("Invalid roles claim")
    if not isinstance(claims.get("ver"), int):
        raise InvalidTokenError("Invalid token_version claim")
    if str(claims.get("portal") or "").lower() not in VALID_PORTALS:
        raise InvalidTokenError("Invalid portal claim")
    return claims


def generate_opaque_token(nbytes: int = 48) -> str:
    """Generate a high-entropy URL-safe opaque token (for refresh, invites, verify/reset)."""
    return secrets.token_urlsafe(nbytes)


def hash_opaque_token(raw_token: str) -> str:
    """Return lowercase 64-char SHA-256 hex digest of an opaque token for DB storage."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def generate_csrf_token() -> str:
    """Generate a 32-byte URL-safe CSRF token."""
    return secrets.token_urlsafe(32)
