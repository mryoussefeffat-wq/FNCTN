/**
 * Teams & Tournament Applications API Service
 * Endpoints:
 * - GET  /api/teams (Tier B - 2 min cache)
 * - POST /api/teams
 * - POST /api/teams/join
 * - POST /api/teams/:id/leave
 * - POST /api/tournaments/:id/apply
 */

import { apiClient } from "./apiClient"
import { cacheManager } from "./cacheManager"
import type {
  CreateTeamPayload,
  JoinTeamPayload,
  TeamPreview,
  TeamsHubResponse,
  TournamentApplicationPayload,
  TournamentApplicationResponse,
} from "../types/api"
import type { ParticipantTeam } from "../types/participant"

const MOCK_TEAMS_HUB: TeamsHubResponse = {
  teams: [],
  openTournaments: [
    {
      id: "e4b2d184-7c98-4c01-a1b7-d1a293849102",
      title: "[TEST] Live Egyptian Football Cup 2026",
      sport: "Football",
      dates: "2026-10-15 - 2026-10-28",
      venue: "[TEST] Cairo University Stadium",
      entryFee: "EGP 1,500 / Team",
      minTeamSize: 1,
    },
    {
      id: "c1f7a049-9231-4821-b1e9-918237461920",
      title: "[TEST] Upcoming Universities Padel Masters 2026",
      sport: "Padel",
      dates: "2026-11-05 - 2026-11-08",
      venue: "[TEST] New Cairo Athletic Club",
      entryFee: "EGP 1,000 / Team",
      minTeamSize: 1,
    },
  ],
}

export async function fetchTeamsHub(): Promise<TeamsHubResponse> {
  return apiClient.get<TeamsHubResponse>("/teams", {
    cacheTier: "TIER_B",
    cacheTags: ["teams"],
    mockFallback: MOCK_TEAMS_HUB,
  })
}

export async function createTeam(payload: CreateTeamPayload): Promise<ParticipantTeam> {
  const result = await apiClient.post<ParticipantTeam>("/teams", payload)

  cacheManager.invalidate(["teams"])
  cacheManager.invalidate(["athlete", "dashboard"])
  return result
}

export async function fetchTeamPreview(code: string): Promise<TeamPreview | null> {
  const cleanCode = code.trim().toUpperCase()
  if (!cleanCode) return null
  try {
    return await apiClient.get<TeamPreview>(`/teams/preview?code=${encodeURIComponent(cleanCode)}`, {
      cacheTier: "TIER_A",
    })
  } catch {
    return null
  }
}

export async function joinTeamByCode(payload: JoinTeamPayload): Promise<ParticipantTeam> {
  const result = await apiClient.post<ParticipantTeam>("/teams/join", payload)

  cacheManager.invalidate(["teams"])
  cacheManager.invalidate(["athlete", "dashboard"])
  return result
}

export async function leaveTeam(teamId: string): Promise<void> {
  await apiClient.post(
    `/teams/${teamId}/leave`,
    { confirm: true },
    {
      mockFallback: {},
    },
  )

  cacheManager.invalidate(["teams"])
  cacheManager.invalidate(["athlete", "dashboard"])
}

export async function applyToTournament(
  tournamentId: string,
  payload: TournamentApplicationPayload,
): Promise<TournamentApplicationResponse> {
  const result = await apiClient.post<TournamentApplicationResponse>(
    `/tournaments/${tournamentId}/apply`,
    payload,
    {
      mockFallback: () => ({
        applicationId: `app-${Date.now()}`,
        tournamentId,
        teamId: payload.teamId,
        status: "applied",
        submittedAt: new Date().toISOString(),
      }),
    },
  )

  cacheManager.invalidate(["teams"])
  return result
}
