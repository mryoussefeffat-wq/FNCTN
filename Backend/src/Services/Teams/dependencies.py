"""Dependency provider for Teams Service."""

from typing import Optional
from config import SUPABASE_URL, SUPABASE_KEY
from Teams.Repositories.Interfaces.teamRepositoryInterface import TeamRepositoryInterface
from Teams.Repositories.Implementations.SupaBase.supaBase_teamRepository import (
    SupaBaseTeamRepository,
)

_repo_instance: Optional[TeamRepositoryInterface] = None


def get_team_repo() -> TeamRepositoryInterface:
    global _repo_instance
    if _repo_instance is None:
        if not SUPABASE_URL or not SUPABASE_KEY:
            raise RuntimeError("Supabase credentials not configured in config.py")
        _repo_instance = SupaBaseTeamRepository(SUPABASE_URL, SUPABASE_KEY)
    return _repo_instance
