"""Dependency provider for Admin Service."""

from typing import Optional
from config import SUPABASE_URL, SUPABASE_KEY
from Admin.Repositories.Interfaces.adminRepositoryInterface import (
    AdminRepositoryInterface,
)
from Admin.Repositories.Implementations.SupaBase.supaBase_adminRepository import (
    SupaBaseAdminRepository,
)

_repo_instance: Optional[AdminRepositoryInterface] = None


def get_admin_repo() -> AdminRepositoryInterface:
    global _repo_instance
    if _repo_instance is None:
        if not SUPABASE_URL or not SUPABASE_KEY:
            raise RuntimeError("Supabase credentials not configured in config.py")
        _repo_instance = SupaBaseAdminRepository(SUPABASE_URL, SUPABASE_KEY)
    return _repo_instance
