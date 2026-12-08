/**
 * Platform Admin & Governance API Service
 * Endpoints:
 * - GET /api/admin/dashboard (Tier B - 2 min cache)
 * - GET /api/admin/users     (Tier B - 2 min cache)
 * - PUT /api/admin/users/:id/role
 * - PUT /api/admin/users/:id/status
 */

import { apiClient } from "./apiClient"
import { cacheManager } from "./cacheManager"
import type {
  AdminDashboardResponse,
  UpdateUserRolePayload,
  UpdateUserStatusPayload,
  UserManagementQuery,
  UserManagementResponse,
} from "../types/api"

const MOCK_ADMIN_DASHBOARD: AdminDashboardResponse = {
  metrics: {
    totalUsersCount: 1420,
    totalAthletesCount: 1280,
    totalOrganizersCount: 42,
    totalUniversitiesCount: 18,
    activeTournamentsCount: 6,
    liveMatchesNowCount: 2,
    totalFeesProcessedEgp: 185000,
  },
  systemHealth: {
    databaseStatus: "healthy",
    storageStatus: "healthy",
    apiLatencyMs: 42,
  },
  recentActivity: [
    {
      id: "act-9102",
      eventType: "TOURNAMENT_CREATED",
      description: "Created 'Giza Universities Spring Cup 2026' with 16 team capacity",
      actorEmail: "director@cu.edu.eg",
      timestamp: "2026-10-13T21:40:00Z",
    },
  ],
}

const MOCK_USER_MANAGEMENT: UserManagementResponse = {
  totalUsersCount: 1,
  page: 1,
  limit: 25,
  users: [
    {
      id: "f47ac10b-58cc-4372-a567-0e02b2c3d479",
      email: "omar.hassan@eng.cu.edu.eg",
      fullName: "Omar Hassan",
      role: "participant",
      universityName: "Cairo University",
      status: "active",
      createdAt: "2026-10-01T12:00:00Z",
      lastLoginAt: "2026-10-13T21:00:00Z",
    },
  ],
}

export async function fetchAdminDashboard(): Promise<AdminDashboardResponse> {
  return apiClient.get<AdminDashboardResponse>("/admin/dashboard", {
    cacheTier: "TIER_B",
    cacheTags: ["admin", "dashboard"],
    mockFallback: MOCK_ADMIN_DASHBOARD,
  })
}

export async function fetchUsers(
  query: UserManagementQuery = {},
): Promise<UserManagementResponse> {
  const queryParams = new URLSearchParams()
  if (query.role) queryParams.set("role", query.role)
  if (query.status) queryParams.set("status", query.status)
  if (query.search) queryParams.set("search", query.search)
  if (query.page) queryParams.set("page", String(query.page))
  if (query.limit) queryParams.set("limit", String(query.limit))

  const queryString = queryParams.toString()
  const path = `/admin/users${queryString ? `?${queryString}` : ""}`

  return apiClient.get<UserManagementResponse>(path, {
    cacheTier: "TIER_B",
    cacheTags: ["admin", "users"],
    mockFallback: MOCK_USER_MANAGEMENT,
  })
}

export async function updateUserRole(
  userId: string,
  payload: UpdateUserRolePayload,
): Promise<{ success: boolean }> {
  const result = await apiClient.put<{ success: boolean }>(
    `/admin/users/${userId}/role`,
    payload,
    {
      mockFallback: { success: true },
    },
  )

  cacheManager.invalidate(["admin", "users"])
  return result
}

export async function updateUserStatus(
  userId: string,
  payload: UpdateUserStatusPayload,
): Promise<{ success: boolean }> {
  const result = await apiClient.put<{ success: boolean }>(
    `/admin/users/${userId}/status`,
    payload,
    {
      mockFallback: { success: true },
    },
  )

  cacheManager.invalidate(["admin", "users"])
  return result
}
