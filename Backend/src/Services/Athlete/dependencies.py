"""Dependency provider for Athlete Service (delegates strictly to canonical auth guards)."""

from typing import Optional
from fastapi import Depends

from Authentication.dependencies import AuthenticatedUser, require_athlete_portal
from config import SUPABASE_ADMIN_KEY, SUPABASE_KEY, SUPABASE_URL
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
    current_user: AuthenticatedUser = Depends(require_athlete_portal),
) -> str:
    """Return authenticated athlete's user ID verified via portal-scoped HttpOnly cookie guard."""
    return current_user.id
