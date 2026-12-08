"""Dependency provider for Organizer Service."""

from typing import Optional
from config import SUPABASE_URL, SUPABASE_KEY
from Organizer.Repositories.Interfaces.organizerRepositoryInterface import (
    OrganizerRepositoryInterface,
)
from Organizer.Repositories.Implementations.SupaBase.supaBase_organizerRepository import (
    SupaBaseOrganizerRepository,
)

_repo_instance: Optional[OrganizerRepositoryInterface] = None


def get_organizer_repo() -> OrganizerRepositoryInterface:
    global _repo_instance
    if _repo_instance is None:
        if not SUPABASE_URL or not SUPABASE_KEY:
            raise RuntimeError("Supabase credentials not configured in config.py")
        _repo_instance = SupaBaseOrganizerRepository(SUPABASE_URL, SUPABASE_KEY)
    return _repo_instance
