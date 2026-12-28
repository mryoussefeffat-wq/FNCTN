"""Dependency provider for Organizer Service (canonical Staff & Admin RBAC guards)."""

from typing import Optional
from fastapi import Depends

from Authentication.dependencies import (
    AuthenticatedUser,
    require_admin_portal,
    require_staff_portal,
)
from config import SUPABASE_ADMIN_KEY, SUPABASE_KEY, SUPABASE_URL
from Organizer.Repositories.Interfaces.organizerRepositoryInterface import (
    OrganizerRepositoryInterface,
)
from Organizer.Repositories.Implementations.SupaBase.supaBase_organizerRepository import (
    SupaBaseOrganizerRepository,
)

_repo_instance: Optional[OrganizerRepositoryInterface] = None

require_staff_user = require_staff_portal
require_admin_user = require_admin_portal


def get_organizer_repo() -> OrganizerRepositoryInterface:
    global _repo_instance
    if _repo_instance is None:
        if not SUPABASE_URL or not SUPABASE_KEY:
            raise RuntimeError("Supabase credentials not configured in config.py")
        _repo_instance = SupaBaseOrganizerRepository(SUPABASE_URL, SUPABASE_ADMIN_KEY)
    return _repo_instance


async def require_staff_role(
    staff_user: AuthenticatedUser = Depends(require_staff_user),
) -> str:
    """Return authenticated Staff (ORGANIZER or ADMIN) user ID verified via HttpOnly cookie."""
    return staff_user.id


async def require_admin_role(
    admin_user: AuthenticatedUser = Depends(require_admin_user),
) -> str:
    """Return authenticated ADMIN user ID (required for destructive organizer deletions)."""
    return admin_user.id
