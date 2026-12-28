"""Password hashing and timing-safe verification using bcrypt + SHA-256 pre-hashing."""

import hashlib
from typing import Optional
import bcrypt

# Precomputed dummy hash used to equalize response time when a user does not exist
_DUMMY_DIGEST = hashlib.sha256(b"fnctn-dummy-timing-safe-password").digest()
_DUMMY_HASH: bytes = bcrypt.hashpw(_DUMMY_DIGEST, bcrypt.gensalt(rounds=12))


def hash_password(password: str) -> str:
    """Hash a plaintext password using SHA-256 pre-hash + bcrypt (avoids 72-byte truncation)."""
    digest = hashlib.sha256(password.encode("utf-8")).digest()
    hashed = bcrypt.hashpw(digest, bcrypt.gensalt(rounds=12))
    return hashed.decode("utf-8")


def verify_password(password: str, stored_hash: Optional[str]) -> bool:
    """Verify password against stored bcrypt hash. Never accepts empty/missing hashes."""
    digest = hashlib.sha256(password.encode("utf-8")).digest()
    if not stored_hash or not isinstance(stored_hash, str) or not stored_hash.strip():
        # Perform dummy check so empty-hash accounts take the same CPU time as real accounts
        bcrypt.checkpw(digest, _DUMMY_HASH)
        return False
    try:
        return bcrypt.checkpw(digest, stored_hash.encode("utf-8"))
    except Exception:
        bcrypt.checkpw(digest, _DUMMY_HASH)
        return False


def perform_dummy_password_check(password: str) -> None:
    """Run a constant-work bcrypt verification for unknown emails to mitigate timing enumeration."""
    digest = hashlib.sha256(password.encode("utf-8")).digest()
    bcrypt.checkpw(digest, _DUMMY_HASH)
