"""Pydantic schemas for Platform Admin Service."""

from typing import List, Optional, Literal
from pydantic import BaseModel, Field


UserRoleEnum = Literal["participant", "organizer", "university", "scout", "admin"]
UserStatusEnum = Literal["active", "suspended", "pending_approval"]


class PlatformMetricsSchema(BaseModel):
    totalUsersCount: int
    totalAthletesCount: int
    totalOrganizersCount: int
    totalUniversitiesCount: int
    activeTournamentsCount: int
    liveMatchesNowCount: int
    totalFeesProcessedEgp: int


class SystemHealthSchema(BaseModel):
    databaseStatus: Literal["healthy", "degraded", "down"] = "healthy"
    storageStatus: Literal["healthy", "degraded", "down"] = "healthy"
    apiLatencyMs: int = 42


class AuditLogSchema(BaseModel):
    id: str
    eventType: str
    description: str
    actorEmail: str
    timestamp: str


class AdminDashboardResponse(BaseModel):
    metrics: PlatformMetricsSchema
    systemHealth: SystemHealthSchema
    recentActivity: List[AuditLogSchema] = Field(default_factory=list)


class AdminUserItemSchema(BaseModel):
    id: str
    email: str
    fullName: str
    role: str
    universityName: Optional[str] = None
    status: UserStatusEnum
    createdAt: str
    lastLoginAt: Optional[str] = None


class UserManagementResponse(BaseModel):
    totalUsersCount: int
    page: int
    limit: int
    users: List[AdminUserItemSchema] = Field(default_factory=list)


class UpdateUserRolePayload(BaseModel):
    role: UserRoleEnum


class UpdateUserStatusPayload(BaseModel):
    status: Literal["active", "suspended"]
    reason: Optional[str] = None
