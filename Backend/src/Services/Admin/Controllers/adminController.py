"""Business controller for Platform Admin Service."""

from typing import Optional
from Admin.Repositories.Interfaces.adminRepositoryInterface import (
    AdminRepositoryInterface,
)
from Admin.Schemas.adminSchemas import (
    AdminDashboardResponse,
    AuditLogSchema,
    PlatformMetricsSchema,
    SystemHealthSchema,
    UpdateUserRolePayload,
    UpdateUserStatusPayload,
    UserManagementResponse,
)


def get_admin_dashboard(repo: AdminRepositoryInterface) -> AdminDashboardResponse:
    metrics_data = repo.get_platform_metrics()
    health_data = repo.get_system_health()
    logs_data = repo.get_recent_audit_logs(limit=10)

    return AdminDashboardResponse(
        metrics=PlatformMetricsSchema(**metrics_data),
        systemHealth=SystemHealthSchema(**health_data),
        recentActivity=[AuditLogSchema(**log) for log in logs_data],
    )


def get_users(
    page: int,
    limit: int,
    role: Optional[str],
    status: Optional[str],
    search: Optional[str],
    repo: AdminRepositoryInterface,
) -> UserManagementResponse:
    data = repo.get_users(
        page=page, limit=limit, role=role, status=status, search=search
    )
    return UserManagementResponse(**data)


def update_user_role(
    user_id: str,
    payload: UpdateUserRolePayload,
    actor_email: str,
    repo: AdminRepositoryInterface,
) -> dict:
    success = repo.update_user_role(user_id, payload.role, actor_email=actor_email)
    return {"success": success, "role": payload.role}


def update_user_status(
    user_id: str,
    payload: UpdateUserStatusPayload,
    actor_email: str,
    repo: AdminRepositoryInterface,
) -> dict:
    success = repo.update_user_status(
        user_id, payload.status, payload.reason, actor_email=actor_email
    )
    return {"success": success, "status": payload.status}
