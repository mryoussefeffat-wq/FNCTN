"""Canonical Authentication & Authorization dependencies (guards).

Enforces HttpOnly cookie-based access JWT validation against live user state
(`deleted_at IS NULL`, `is_active = TRUE`, `claims["ver"] == user["token_version"]`).
Completely removes legacy `X-User-Id` header fallback and raw Bearer bypasses.
"""

from dataclasses import dataclass
from typing import Callable, Optional, Tuple

from fastapi import Depends, HTTPException, Request, status
from jwt import InvalidTokenError

from config import SUPABASE_ADMIN_KEY, SUPABASE_URL
from Authentication.Repositories.Interfaces.authInterface import AuthRepositoryInterface
from Authentication.Repositories.Implementations.SupaBase.supaBase_authRepository import (
    SupaBaseAuthRepository,
)
from Authentication.Security.cookies import ACCESS_COOKIE_NAME
from Authentication.Security.tokens import decode_access_token

_repo_instance: Optional[AuthRepositoryInterface] = None


def get_auth_repo() -> AuthRepositoryInterface:
    global _repo_instance
    if _repo_instance is None:
        if not SUPABASE_URL or not SUPABASE_ADMIN_KEY:
            raise RuntimeError("Supabase credentials not configured in config.py")
        _repo_instance = SupaBaseAuthRepository(SUPABASE_URL, SUPABASE_ADMIN_KEY)
    return _repo_instance


class PortalMismatchError(Exception):
    """Raised when an authenticated user's session is scoped to a different portal."""

    def __init__(self, active_portal: str, required_portal: str) -> None:
        self.active_portal = str(active_portal).lower()
        self.required_portal = str(required_portal).lower()
        self.detail = (
            f"Current session is scoped to the '{self.active_portal}' portal. "
            f"Sign in to the '{self.required_portal}' portal to access this resource."
        )
        super().__init__(self.detail)


@dataclass(frozen=True)
class AuthenticatedUser:
    id: str
    email: str
    first_name: str
    last_name: str
    full_name: str
    roles: Tuple[str, ...]
    university_id: Optional[str]
    is_active: bool
    token_version: int
    email_verified_at: Optional[str]
    is_onboarding_complete: bool
    verification_status: Optional[str]
    active_portal: str = "athlete"

    def has_role(self, role: str) -> bool:
        return role.upper() in self.roles

    def has_any_role(self, *allowed: str) -> bool:
        allowed_upper = {r.upper() for r in allowed}
        return bool(allowed_upper.intersection(self.roles))


def _row_to_authenticated_user(row: dict, active_portal: str = "athlete") -> AuthenticatedUser:
    raw_roles = row.get("roles") or []
    roles_tuple = tuple(str(r).upper() for r in raw_roles if r)
    first_name = str(row.get("first_name") or "")
    last_name = str(row.get("last_name") or "")
    full_name = str(row.get("full_name") or f"{first_name} {last_name}".strip() or row.get("email", ""))
    return AuthenticatedUser(
        id=str(row["id"]),
        email=str(row.get("email") or ""),
        first_name=first_name,
        last_name=last_name,
        full_name=full_name,
        roles=roles_tuple,
        university_id=str(row["university_id"]) if row.get("university_id") else None,
        is_active=bool(row.get("is_active", True)),
        token_version=int(row.get("token_version") or 1),
        email_verified_at=str(row["email_verified_at"]) if row.get("email_verified_at") else None,
        is_onboarding_complete=bool(row.get("is_onboarding_complete", False)),
        verification_status=str(row["verification_status"]) if row.get("verification_status") else None,
        active_portal=str(active_portal or "athlete").lower(),
    )


async def get_current_user(
    request: Request,
    repo: AuthRepositoryInterface = Depends(get_auth_repo),
) -> AuthenticatedUser:
    """Validate HttpOnly access cookie JWT and verify live user status & token_version."""
    token = request.cookies.get(ACCESS_COOKIE_NAME)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )

    try:
        claims = decode_access_token(token)
    except InvalidTokenError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token",
        )

    user_id = str(claims["sub"])
    token_ver = int(claims["ver"])
    active_portal = str(claims.get("portal") or "athlete").lower()

    user_row = repo.get_user_by_id(user_id)
    if not user_row:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )

    if user_row.get("deleted_at") is not None or not bool(user_row.get("is_active", True)):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Account is suspended or inactive",
        )

    live_version = int(user_row.get("token_version") or 1)
    if token_ver != live_version:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session has been invalidated; please sign in again",
        )

    return _row_to_authenticated_user(user_row, active_portal=active_portal)


async def get_current_user_id(
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> str:
    return current_user.id


async def get_optional_current_user(
    request: Request,
    repo: AuthRepositoryInterface = Depends(get_auth_repo),
) -> Optional[AuthenticatedUser]:
    """Return AuthenticatedUser when valid cookie session is present, else None."""
    if not request.cookies.get(ACCESS_COOKIE_NAME):
        return None
    try:
        return await get_current_user(request=request, repo=repo)
    except HTTPException:
        return None


def require_roles(
    *allowed_roles: str,
    required_portal: Optional[str] = None,
) -> Callable[..., AuthenticatedUser]:
    """FastAPI dependency factory requiring the caller to hold at least one allowed role
    and (when specified) an active session scoped to `required_portal`.
    """
    normalized = tuple(r.upper() for r in allowed_roles)
    clean_portal = required_portal.strip().lower() if required_portal else None

    async def _guard(
        current_user: AuthenticatedUser = Depends(get_current_user),
    ) -> AuthenticatedUser:
        if not current_user.has_any_role(*normalized):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions for this resource",
            )
        if clean_portal and current_user.active_portal != clean_portal:
            raise PortalMismatchError(
                active_portal=current_user.active_portal,
                required_portal=clean_portal,
            )
        return current_user

    return _guard


def require_portal_access(
    *portal_role_rules: Tuple[str, Tuple[str, ...]],
    default_required_portal: str,
) -> Callable[..., AuthenticatedUser]:
    """FastAPI dependency factory enforcing strict (active_portal, roles) isolation.

    Each rule is `(portal_name, allowed_roles_tuple)`. Access is granted only when
    the caller's `active_portal` matches a rule's portal AND they hold one of that
    rule's allowed roles. If they hold a permitted role for at least one rule but
    are signed into a different portal, raises `PortalMismatchError` (403 with
    structured JSON `{ code: 'PORTAL_MISMATCH', activePortal, requiredPortal }`).
    """
    normalized_rules = tuple(
        (portal.strip().lower(), tuple(r.upper() for r in roles))
        for portal, roles in portal_role_rules
    )
    fallback_portal = default_required_portal.strip().lower()

    async def _guard(
        current_user: AuthenticatedUser = Depends(get_current_user),
    ) -> AuthenticatedUser:
        for portal, roles in normalized_rules:
            if current_user.active_portal == portal and current_user.has_any_role(*roles):
                return current_user

        # Determine if caller has an authorized role for this endpoint in another portal
        for portal, roles in normalized_rules:
            if current_user.has_any_role(*roles):
                raise PortalMismatchError(
                    active_portal=current_user.active_portal,
                    required_portal=portal,
                )

        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Insufficient permissions for this resource",
        )

    return _guard


# Canonical portal-scoped route guards
require_athlete_portal = require_portal_access(
    ("athlete", ("ATHLETE", "ADMIN")),
    default_required_portal="athlete",
)
require_staff_portal = require_portal_access(
    ("staff", ("ORGANIZER", "ADMIN")),
    default_required_portal="staff",
)
require_admin_portal = require_portal_access(
    ("staff", ("ADMIN",)),
    default_required_portal="staff",
)
require_university_portal = require_portal_access(
    ("university", ("UNI_ADMIN",)),
    ("staff", ("ADMIN",)),
    default_required_portal="university",
)
require_scout_portal = require_portal_access(
    ("scout", ("SCOUT",)),
    ("staff", ("ADMIN",)),
    default_required_portal="scout",
)


def resolve_scoped_university_id(
    current_user: AuthenticatedUser,
    requested_university_id: Optional[str] = None,
) -> Optional[str]:
    """Reusable university tenant guard (staff-portal ADMIN bypass; UNI_ADMIN locked to own university_id)."""
    if current_user.active_portal == "staff" and current_user.has_role("ADMIN"):
        return requested_university_id

    if not current_user.has_role("UNI_ADMIN"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="University administrator role required",
        )

    if not current_user.university_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="University administrator account is missing university assignment",
        )

    if requested_university_id and str(requested_university_id) != str(current_user.university_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: cannot access resources belonging to another university",
        )

    return current_user.university_id
