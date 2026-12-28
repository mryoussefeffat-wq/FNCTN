"""Platform Admin governance routes.

FastAPI routes for executive platform telemetry, system health, user governance directory, and disciplinary account status actions.
"""

from typing import Optional
from fastapi import APIRouter, Depends, Query, status
from Authentication.dependencies import AuthenticatedUser, require_admin_portal
from Admin.Controllers.adminController import (
    get_admin_dashboard,
    get_users,
    update_user_role,
    update_user_status,
)
from Admin.dependencies import get_admin_repo
from Admin.Repositories.Interfaces.adminRepositoryInterface import (
    AdminRepositoryInterface,
)
from Admin.Schemas.adminSchemas import (
    AdminDashboardResponse,
    UpdateUserRolePayload,
    UpdateUserStatusPayload,
    UserManagementResponse,
)

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get(
    "/dashboard",
    response_model=AdminDashboardResponse,
    status_code=status.HTTP_200_OK,
    summary="Get executive platform dashboard telemetry",
    description="Returns aggregate counts of users, athletes, tournaments, active matches, fees, system health, and recent audit logs.",
)
async def admin_dashboard(
    _admin: AuthenticatedUser = Depends(require_admin_portal),
    repo: AdminRepositoryInterface = Depends(get_admin_repo),
):
    return get_admin_dashboard(repo)


@router.get(
    "/users",
    response_model=UserManagementResponse,
    status_code=status.HTTP_200_OK,
    summary="Search and list platform users",
    description="Paginated governance directory with optional filtering by role, status, and full text search.",
)
async def admin_users(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=25, ge=1, le=100),
    role: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    search: Optional[str] = Query(default=None),
    _admin: AuthenticatedUser = Depends(require_admin_portal),
    repo: AdminRepositoryInterface = Depends(get_admin_repo),
):
    return get_users(
        page=page,
        limit=limit,
        role=role,
        status=status_filter,
        search=search,
        repo=repo,
    )


@router.put(
    "/users/{user_id}/role",
    status_code=status.HTTP_200_OK,
    summary="Update user authorization role",
    description="Updates role permissions (participant, organizer, university, scout, admin) and records audit trail.",
)
async def admin_update_role(
    user_id: str,
    payload: UpdateUserRolePayload,
    admin_user: AuthenticatedUser = Depends(require_admin_portal),
    repo: AdminRepositoryInterface = Depends(get_admin_repo),
):
    return update_user_role(
        user_id=user_id,
        payload=payload,
        actor_email=admin_user.email,
        repo=repo,
    )


@router.put(
    "/users/{user_id}/status",
    status_code=status.HTTP_200_OK,
    summary="Update user account status",
    description="Suspends or reactivates account with disciplinary audit record.",
)
async def admin_update_status(
    user_id: str,
    payload: UpdateUserStatusPayload,
    admin_user: AuthenticatedUser = Depends(require_admin_portal),
    repo: AdminRepositoryInterface = Depends(get_admin_repo),
):
    return update_user_status(
        user_id=user_id,
        payload=payload,
        actor_email=admin_user.email,
        repo=repo,
    )
