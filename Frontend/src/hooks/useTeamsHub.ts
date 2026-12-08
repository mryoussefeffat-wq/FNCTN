/**
 * Hook: useTeamsHub
 * Implements Tier B caching (2 min) for teams hub and open tournament applications
 */

import { useApiQuery, useApiMutation } from "./useApi"
import {
  fetchTeamsHub,
  createTeam,
  joinTeamByCode,
  leaveTeam,
  applyToTournament,
} from "../services/teamService"
import { CACHE_TIERS } from "../services/cacheManager"
import type {
  CreateTeamPayload,
  JoinTeamPayload,
  TeamsHubResponse,
  TournamentApplicationPayload,
} from "../types/api"

export function useTeamsHub(enabled = true) {
  const query = useApiQuery<TeamsHubResponse>(["teams"], fetchTeamsHub, {
    staleTime: CACHE_TIERS.TIER_B,
    enabled,
  })

  const createTeamMutation = useApiMutation(createTeam, {
    invalidateKeys: [["teams"], ["athlete", "dashboard"]],
  })

  const joinTeamMutation = useApiMutation(joinTeamByCode, {
    invalidateKeys: [["teams"], ["athlete", "dashboard"]],
  })

  const leaveTeamMutation = useApiMutation(leaveTeam, {
    invalidateKeys: [["teams"], ["athlete", "dashboard"]],
  })

  const applyMutation = useApiMutation(
    (args: { tournamentId: string; payload: TournamentApplicationPayload }) =>
      applyToTournament(args.tournamentId, args.payload),
    {
      invalidateKeys: [["teams"]],
    },
  )

  return {
    ...query,
    createTeam: (payload: CreateTeamPayload) => createTeamMutation.mutate(payload),
    isCreating: createTeamMutation.loading,
    joinTeam: (payload: JoinTeamPayload) => joinTeamMutation.mutate(payload),
    isJoining: joinTeamMutation.loading,
    leaveTeam: (teamId: string) => leaveTeamMutation.mutate(teamId),
    isLeaving: leaveTeamMutation.loading,
    applyToTournament: (tournamentId: string, payload: TournamentApplicationPayload) =>
      applyMutation.mutate({ tournamentId, payload }),
    isApplying: applyMutation.loading,
  }
}
