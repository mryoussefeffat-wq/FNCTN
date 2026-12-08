/**
 * Hook: useTalentDirectory
 * Implements 350ms debounced searching, Tier B caching, and optimistic bookmark toggles
 * per Docs/Technical/api_design_perf.md
 */

import { useState, useCallback } from "react"
import { useApiQuery, useApiMutation, useDebounce } from "./useApi"
import { searchTalentDirectory, toggleScoutBookmark } from "../services/scoutService"
import { CACHE_TIERS } from "../services/cacheManager"
import type { TalentDirectoryQuery, TalentDirectoryResponse } from "../types/api"

export function useTalentDirectory(initialQuery: TalentDirectoryQuery = {}, enabled = true) {
  const [filters, setFilters] = useState<TalentDirectoryQuery>(initialQuery)
  const debouncedSearch = useDebounce(filters.search || "", 350)

  const activeQuery: TalentDirectoryQuery = {
    ...filters,
    search: debouncedSearch,
  }

  const queryKey = [
    "scout",
    "athletes",
    activeQuery.sport,
    activeQuery.university,
    activeQuery.position,
    activeQuery.minGoals,
    debouncedSearch,
    activeQuery.page || 1,
  ]

  const query = useApiQuery<TalentDirectoryResponse>(
    queryKey,
    () => searchTalentDirectory(activeQuery),
    {
      staleTime: CACHE_TIERS.TIER_B,
      enabled,
    },
  )

  const bookmarkMutation = useApiMutation(toggleScoutBookmark)

  const toggleBookmark = useCallback(
    async (athleteId: string, notes?: string) => {
      // Optimistic toggle
      query.setData((prev) => {
        if (!prev) return prev
        return {
          ...prev,
          athletes: prev.athletes.map((a) =>
            a.id === athleteId ? { ...a, isBookmarked: !a.isBookmarked } : a,
          ),
        }
      })

      const result = await bookmarkMutation.mutate({ athleteId, notes })
      if (!result) {
        query.refetch()
      }
    },
    [query, bookmarkMutation],
  )

  return {
    data: query.data,
    loading: query.loading,
    error: query.error,
    refetch: query.refetch,
    filters,
    setFilters,
    toggleBookmark,
  }
}
