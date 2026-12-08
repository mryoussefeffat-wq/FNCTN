/**
 * Hook: useUniversityTeams
 * Implements Tier B caching (2 min) for Athletic Directorate team tournament endorsement queue
 * with optimistic clearance decisions and permit generation
 */

import { useCallback, useMemo } from "react"
import { useApiQuery, useApiMutation } from "./useApi"
import { fetchUniversityTeams, submitTeamClearance } from "../services/universityService"
import { CACHE_TIERS } from "../services/cacheManager"
import { mapApiTeamToClearance } from "../utils/universityAdapters"
import type { TeamClearancePayload, UniversityTeamsResponse } from "../types/api"
import type { UniversityTeamClearance } from "../types/universityAdmin"

export function useUniversityTeams(universityId?: string | null, enabled = true) {
  const effectiveId = universityId || undefined

  const query = useApiQuery<UniversityTeamsResponse>(
    ["university", "teams", effectiveId || "all"],
    () => fetchUniversityTeams(effectiveId),
    {
      staleTime: CACHE_TIERS.TIER_B,
      enabled,
    },
  )

  const endorsementMutation = useApiMutation(
    (args: { teamId: string; payload: TeamClearancePayload }) =>
      submitTeamClearance(args.teamId, args.payload),
    {
      invalidateKeys: [["university", "teams", effectiveId || "all"]],
    },
  )

  const teams: UniversityTeamClearance[] = useMemo(() => {
    if (!query.data?.teams) return []
    return query.data.teams.map((t) =>
      mapApiTeamToClearance(t, effectiveId || "univ-cu"),
    )
  }, [query.data, effectiveId])

  const pendingCount = useMemo(() => {
    return teams.filter((t) => t.status === "pending").length
  }, [teams])

  const endorseTeam = useCallback(
    async (
      teamId: string,
      status: "approved" | "rejected",
      officialPermitCode?: string,
      rejectionReason?: string,
    ): Promise<boolean> => {
      const generatedPermit =
        status === "approved"
          ? officialPermitCode || `DEAN-ATH-${Math.floor(100000 + Math.random() * 900000)}`
          : undefined

      // Optimistic update
      query.setData((prev) => {
        if (!prev) return prev
        const updatedTeams = prev.teams.map((t) =>
          t.id === teamId
            ? {
                ...t,
                status,
                officialPermitCode: generatedPermit,
                rejectionReason: status === "rejected" ? rejectionReason : undefined,
              }
            : t,
        )

        return {
          ...prev,
          teams: updatedTeams,
        }
      })

      const result = await endorsementMutation.mutate({
        teamId,
        payload: {
          status,
          officialPermitCode: generatedPermit,
          rejectionReason,
        },
      })

      if (!result) {
        query.refetch()
        return false
      }
      return true
    },
    [query, endorsementMutation],
  )

  return {
    teams,
    pendingCount,
    rawTeams: query.data,
    loading: query.loading,
    error: query.error,
    refetch: query.refetch,
    endorseTeam,
    isSubmitting: endorsementMutation.loading,
  }
}
