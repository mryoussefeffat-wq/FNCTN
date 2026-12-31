/**
 * Hook for Public Landing Page Showcase
 * Endpoint: GET /api/public/landing (Tier C - 10 min cache)
 * Trusts backend `featuredTournament` directly (Option A fallback resolved server-side)
 * with zero static/mock tournament fallbacks.
 */

import { useCallback, useMemo } from "react"
import { useApiQuery } from "./useApi"
import { fetchLandingShowcase } from "../services/publicService"
import { mapFeaturedTournamentToEvent } from "../utils/adapters"
import { CACHE_TIERS } from "../services/cacheManager"
import type { TournamentEvent } from "../types/tournament"
import type { LandingShowcaseResponse } from "../types/api"

export interface UseLandingShowcaseResult {
  tournaments: TournamentEvent[]
  featuredHeroTournament: TournamentEvent | null
  loading: boolean
  isInitialLoading: boolean
  error: unknown
  errorMessage: string | null
  refetch: () => Promise<LandingShowcaseResponse | null>
}

export function useLandingShowcase(): UseLandingShowcaseResult {
  const { data, loading, error, setData, refetch: refetchQuery } =
    useApiQuery<LandingShowcaseResponse>(
      ["public", "landing"],
      () => fetchLandingShowcase(false),
      {
        staleTime: CACHE_TIERS.TIER_C,
      },
    )

  const tournaments: TournamentEvent[] = useMemo(() => {
    if (!data?.featuredTournaments || data.featuredTournaments.length === 0) {
      return []
    }
    return data.featuredTournaments.map(mapFeaturedTournamentToEvent)
  }, [data])

  const featuredHeroTournament: TournamentEvent | null = useMemo(() => {
    if (!data?.featuredTournament) return null
    return mapFeaturedTournamentToEvent(data.featuredTournament)
  }, [data])

  const refetch = useCallback(async (): Promise<LandingShowcaseResponse | null> => {
    try {
      const fresh = await fetchLandingShowcase(true)
      setData(fresh)
      return fresh
    } catch {
      return refetchQuery()
    }
  }, [setData, refetchQuery])

  const errorMessage = useMemo(() => {
    if (!error) return null
    if (
      typeof error === "object" &&
      "detail" in error &&
      typeof (error as { detail: unknown }).detail === "string"
    ) {
      return (error as { detail: string }).detail
    }
    if (error instanceof Error && error.message) return error.message
    return "Unable to load live tournaments right now."
  }, [error])

  return {
    tournaments,
    featuredHeroTournament,
    loading,
    isInitialLoading: loading && !data,
    error,
    errorMessage,
    refetch,
  }
}
