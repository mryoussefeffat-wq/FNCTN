/**
 * Hook: useAthleteDashboard
 * Implements Tier B caching (2 min) for participant command center
 */

import { useApiQuery } from "./useApi"
import { fetchAthleteDashboard } from "../services/athleteService"
import { CACHE_TIERS } from "../services/cacheManager"
import type { AthleteDashboardResponse } from "../types/api"

export function useAthleteDashboard(enabled = true) {
  return useApiQuery<AthleteDashboardResponse>(
    ["athlete", "dashboard"],
    fetchAthleteDashboard,
    {
      staleTime: CACHE_TIERS.TIER_B,
      enabled,
    },
  )
}
