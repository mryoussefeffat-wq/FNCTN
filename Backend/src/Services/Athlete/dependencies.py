"""Dependency provider for Athlete Service."""

from typing import Optional
from fastapi import Header, HTTPException, Request, status
from jose import JWTError, jwt
from config import SUPABASE_URL, SUPABASE_KEY, SUPABASE_ADMIN_KEY, JWT_SECRET
from Athlete.Repositories.Interfaces.athleteRepositoryInterface import AthleteRepositoryInterface
from Athlete.Repositories.Implementations.SupaBase.supaBase_athleteRepository import (
    SupaBaseAthleteRepository,
)

_repo_instance: Optional[AthleteRepositoryInterface] = None


def get_athlete_repo() -> AthleteRepositoryInterface:
    global _repo_instance
    if _repo_instance is None:
        if not SUPABASE_URL or not SUPABASE_KEY:
            raise RuntimeError("Supabase credentials not configured in config.py")
        _repo_instance = SupaBaseAthleteRepository(SUPABASE_URL, SUPABASE_ADMIN_KEY)
    return _repo_instance


async def get_current_athlete_id(
    request: Request,
    x_user_id: Optional[str] = Header(default=None),
) -> str:
    """Extract authenticated user ID from Authorization Bearer token or X-User-Id fallback header."""
    auth_header = request.headers.get("Authorization") or request.headers.get("authorization")
    if auth_header:
        parts = auth_header.strip().split(" ", 1)
        if len(parts) == 2 and parts[0].lower() == "bearer":
            token = parts[1].strip().strip('"').strip("'")
            try:
                payload = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
                sub = payload.get("sub")
                if sub:
                    return str(sub)
            except JWTError as e:
                print(f"[AUTH DEBUG in get_current_athlete_id] JWT decode error: {e}")
            except Exception as ex:
                print(f"[AUTH DEBUG in get_current_athlete_id] Unexpected decode error: {ex}")
        else:
            print(f"[AUTH DEBUG in get_current_athlete_id] Authorization header format invalid: {auth_header}")
    else:
        print(f"[AUTH DEBUG in get_current_athlete_id] Missing Authorization header in request")

    resolved_x_user_id = (
        x_user_id
        or request.headers.get("X-User-Id")
        or request.headers.get("x-user-id")
    )
    if resolved_x_user_id:
        return resolved_x_user_id

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Authentication token required or expired",
        headers={"WWW-Authenticate": "Bearer"},
    )
