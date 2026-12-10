"""Dependency provider for Organizer Service (including Staff RBAC guard)."""

from typing import Optional
from fastapi import Depends, HTTPException, status
from Authentication.dependencies import get_current_user
from config import SUPABASE_URL, SUPABASE_KEY
from Organizer.Repositories.Interfaces.organizerRepositoryInterface import (
    OrganizerRepositoryInterface,
)
from Organizer.Repositories.Implementations.SupaBase.supaBase_organizerRepository import (
    SupaBaseOrganizerRepository,
)

_repo_instance: Optional[OrganizerRepositoryInterface] = None

AUTHORIZED_STAFF_ROLES = {"ORGANIZER", "ADMIN"}


def get_organizer_repo() -> OrganizerRepositoryInterface:
    global _repo_instance
    if _repo_instance is None:
        if not SUPABASE_URL or not SUPABASE_KEY:
            raise RuntimeError("Supabase credentials not configured in config.py")
        _repo_instance = SupaBaseOrganizerRepository(SUPABASE_URL, SUPABASE_KEY)
    return _repo_instance


async def require_staff_role(
    user_id: str = Depends(get_current_user),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
) -> str:
    """Verify the authenticated user holds an authorized Staff role (ORGANIZER or ADMIN)."""
    if not repo.is_authorized_staff(user_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied. Authorized FNCTN Staff role (organizer or admin) required.",
        )
    return user_id
