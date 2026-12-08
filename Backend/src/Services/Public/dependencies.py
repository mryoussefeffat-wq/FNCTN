"""Dependency provider for Public Service."""

from typing import Optional
from config import SUPABASE_URL, SUPABASE_KEY
from Public.Repositories.Interfaces.publicRepositoryInterface import PublicRepositoryInterface
from Public.Repositories.Implementations.SupaBase.supaBase_publicRepository import (
    SupaBasePublicRepository,
)

_repo_instance: Optional[PublicRepositoryInterface] = None


def get_public_repo() -> PublicRepositoryInterface:
    global _repo_instance
    if _repo_instance is None:
        if not SUPABASE_URL or not SUPABASE_KEY:
            raise RuntimeError("Supabase credentials not configured in config.py")
        _repo_instance = SupaBasePublicRepository(SUPABASE_URL, SUPABASE_KEY)
    return _repo_instance
