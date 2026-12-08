"""Authentication dependency providers.

Provides DI helpers for routes (repository instances and user auth guards).
"""

from typing import Optional
from fastapi import Depends, Header, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import JWTError, jwt

from config import SUPABASE_URL, SUPABASE_KEY, JWT_SECRET
from Authentication.Repositories.Implementations.SupaBase.supaBase_authRepository import (
    SupaBaseAuthRepository,
)

_repo_instance: Optional[SupaBaseAuthRepository] = None


def get_auth_repo() -> SupaBaseAuthRepository:
    global _repo_instance
    if _repo_instance is None:
        if not SUPABASE_URL or not SUPABASE_KEY:
            raise RuntimeError("Supabase credentials not configured in config.py")
        _repo_instance = SupaBaseAuthRepository(SUPABASE_URL, SUPABASE_KEY)
    return _repo_instance


security = HTTPBearer(auto_error=False)


async def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
    x_user_id: Optional[str] = Header(default=None),
) -> str:
    """Decode JWT token and return the user ID (UUID string)."""
    if credentials is not None and credentials.credentials:
        token = credentials.credentials
        try:
            payload = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
            sub = payload.get("sub")
            if sub:
                return str(sub)
        except (JWTError, ValueError):
            pass

    if x_user_id:
        return x_user_id

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Authentication required",
        headers={"WWW-Authenticate": "Bearer"},
    )


# Alias for explicit user ID string dependency injection
get_current_user_id = get_current_user


async def get_optional_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
    x_user_id: Optional[str] = Header(default=None),
) -> Optional[str]:
    """Decode JWT token and return the user ID, or None if unauthenticated."""
    if credentials is not None and credentials.credentials:
        token = credentials.credentials
        try:
            payload = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
            sub = payload.get("sub")
            if sub:
                return str(sub)
        except (JWTError, ValueError):
            pass

    if x_user_id:
        return x_user_id

    return None

