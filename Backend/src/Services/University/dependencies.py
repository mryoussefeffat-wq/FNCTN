"""Dependency provider for University Service."""

from typing import Optional
from config import SUPABASE_URL, SUPABASE_KEY
from University.Repositories.Interfaces.universityRepositoryInterface import (
    UniversityRepositoryInterface,
)
from University.Repositories.Implementations.SupaBase.supaBase_universityRepository import (
    SupaBaseUniversityRepository,
)

_repo_instance: Optional[UniversityRepositoryInterface] = None


def get_university_repo() -> UniversityRepositoryInterface:
    global _repo_instance
    if _repo_instance is None:
        if not SUPABASE_URL or not SUPABASE_KEY:
            raise RuntimeError("Supabase credentials not configured in config.py")
        _repo_instance = SupaBaseUniversityRepository(SUPABASE_URL, SUPABASE_KEY)
    return _repo_instance
