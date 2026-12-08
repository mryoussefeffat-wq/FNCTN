/**
 * Hook for Public Landing Page Showcase
 * Endpoint: GET /api/public/landing (Tier C - 10 min cache)
 * Trigger: Page Mount
 * Caching: CACHE_TIERS.TIER_C (10 minutes)
 */

import { useMemo } from "react"
import { useApiQuery } from "./useApi"
import { fetchLandingShowcase } from "../services/publicService"
import { mapFeaturedTournamentToEvent } from "../utils/adapters"
import { TOURNAMENTS } from "../utils/constants"
import { CACHE_TIERS } from "../services/cacheManager"
import type { TournamentEvent } from "../types/tournament"
import type { LandingShowcaseResponse } from "../types/api"

export interface UseLandingShowcaseResult {
  tournaments: TournamentEvent[]
  featuredHeroTournament: TournamentEvent
  loading: boolean
  isInitialLoading: boolean
  error: unknown
  refetch: () => Promise<LandingShowcaseResponse | null>
}

export function useLandingShowcase(): UseLandingShowcaseResult {
  const { data, loading, error, refetch } = useApiQuery<LandingShowcaseResponse>(
    ["public", "landing"],
    fetchLandingShowcase,
    {
      staleTime: CACHE_TIERS.TIER_C,
    },
  )

  const tournaments: TournamentEvent[] = useMemo(() => {
    if (data?.featuredTournaments && data.featuredTournaments.length > 0) {
      return data.featuredTournaments.map(mapFeaturedTournamentToEvent)
    }
    // Graceful fallback to static seed showcase if API data is loading or empty
    return TOURNAMENTS
  }, [data])

  const featuredHeroTournament: TournamentEvent = useMemo(() => {
    return (
      tournaments.find((t) => t.statusCategory === "live") ||
      tournaments.find((t) => t.statusCategory === "upcoming") ||
      tournaments[0] ||
      TOURNAMENTS[0]
    )
  }, [tournaments])

  return {
    tournaments,
    featuredHeroTournament,
    loading,
    isInitialLoading: loading && !data,
    error,
    refetch,
  }
}
