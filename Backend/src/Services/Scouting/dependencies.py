"""Dependency provider for Scouting Service."""

from typing import Optional
from config import SUPABASE_URL, SUPABASE_KEY
from Scouting.Repositories.Interfaces.scoutRepositoryInterface import ScoutRepositoryInterface
from Scouting.Repositories.Implementations.SupaBase.supaBase_scoutRepository import (
    SupaBaseScoutRepository,
)

_repo_instance: Optional[ScoutRepositoryInterface] = None


def get_scout_repo() -> ScoutRepositoryInterface:
    global _repo_instance
    if _repo_instance is None:
        if not SUPABASE_URL or not SUPABASE_KEY:
            raise RuntimeError("Supabase credentials not configured in config.py")
        _repo_instance = SupaBaseScoutRepository(SUPABASE_URL, SUPABASE_KEY)
    return _repo_instance
