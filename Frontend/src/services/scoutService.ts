/**
 * Athlete Scouting & Talent Directory API Service
 * Endpoints:
 * - GET  /api/scout/athletes  (Tier B - 2 min cache, debounced input)
 * - POST /api/scout/bookmarks (No cache / Invalidate)
 */

import { apiClient } from "./apiClient"
import { cacheManager } from "./cacheManager"
import { STANDARD_ATHLETE_AVATAR } from "../utils/constants"
import type {
  ScoutBookmarkPayload,
  TalentDirectoryQuery,
  TalentDirectoryResponse,
} from "../types/api"

const MOCK_TALENT_DIRECTORY: TalentDirectoryResponse = {
  totalAthletesCount: 1,
  page: 1,
  limit: 20,
  athletes: [
    {
      id: "usr-omar-hassan",
      fullName: "Omar Hassan",
      university: "Cairo University",
      sport: "Football",
      primaryPosition: "Striker (ST)",
      age: 21,
      heightCm: 182,
      dominantFoot: "Right",
      avatarUrl: STANDARD_ATHLETE_AVATAR,
      stats: {
        matchesPlayed: 8,
        goalsOrPoints: 11,
        assists: 4,
        mvpAwards: 3,
      },
      isBookmarked: true,
    },
  ],
}

export async function searchTalentDirectory(
  query: TalentDirectoryQuery = {},
): Promise<TalentDirectoryResponse> {
  const queryParams = new URLSearchParams()
  if (query.sport) queryParams.set("sport", query.sport)
  if (query.university) queryParams.set("university", query.university)
  if (query.position) queryParams.set("position", query.position)
  if (query.minGoals !== undefined) queryParams.set("minGoals", String(query.minGoals))
  if (query.search) queryParams.set("search", query.search)
  if (query.page) queryParams.set("page", String(query.page))
  if (query.limit) queryParams.set("limit", String(query.limit))

  const queryString = queryParams.toString()
  const path = `/scout/athletes${queryString ? `?${queryString}` : ""}`

  return apiClient.get<TalentDirectoryResponse>(path, {
    cacheTier: "TIER_B",
    cacheTags: ["scout", "athletes"],
    mockFallback: MOCK_TALENT_DIRECTORY,
  })
}

export async function toggleScoutBookmark(
  payload: ScoutBookmarkPayload,
): Promise<{ success: boolean; isBookmarked: boolean }> {
  const result = await apiClient.post<{ success: boolean; isBookmarked: boolean }>(
    "/scout/bookmarks",
    payload,
    {
      mockFallback: { success: true, isBookmarked: true },
    },
  )

  cacheManager.invalidate(["scout", "athletes"])
  return result
}
