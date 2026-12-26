/**
 * Organizer Portal (Staff / Committee Pitch Tools) API Service
 * Real FastAPI + Supabase integration with tiered caching and targeted invalidation.
 * No silent mock fallbacks: real HTTP/network errors propagate to the UI.
 */

import { apiClient } from "./apiClient"
import { cacheManager } from "./cacheManager"
import type {
  BracketMatchNode,
  CommitteeTournament,
  FixtureMatchStatus,
  IdVerificationStatus,
  OrganizerFanService,
  OrganizerManagedTeam,
  OrganizerSponsor,
  PaymentReviewStatus,
  PlayerReviewItem,
  TeamPaymentItem,
  TournamentStatus,
  TournamentTeamSlot,
  UniversityPlayerCandidate,
} from "../types/organizer"

// ==========================================
// RESPONSE & PAYLOAD INTERFACES
// ==========================================

export interface OrganizerDashboardTournamentSummary {
  id: string
  title: string
  sport: string
  universityLeague: string
  status: TournamentStatus
  startDate: string
  endDate: string
  venue: string
  pitchName: string
  enrolledTeamsCount: number
  maxTeams: number
  entryFeeEgp: number
  collectedFeesEgp: number
  totalExpectedFeesEgp: number
  pendingVerificationsCount: number
  fanServices: OrganizerFanService[]
}

export interface OrganizerDashboardApiResponse {
  organizerCommittee: string
  distinctUniversitiesCount: number
  pendingIdCount: number
  pendingFeeCount: number
  tournaments: OrganizerDashboardTournamentSummary[]
}

export interface TournamentDropdownItem {
  id: string
  title: string
  sport: string
  status: TournamentStatus
  enrolledTeamsCount: number
  maxTeams: number
  bracketSize: 4 | 8 | 16
}

export interface CreateTournamentApiPayload {
  title: string
  sport: string
  universityLeague?: string
  status?: TournamentStatus
  startDate?: string
  endDate?: string
  venue: string
  pitchName?: string
  maxTeams: number
  entryFeeEgp: number
  paymentInstructions?: string
  rulesSummary?: string
  bracketSize?: 4 | 8 | 16
  fanServices?: OrganizerFanService[]
  sponsors?: OrganizerSponsor[]
}

export interface TournamentInfoApiResponse {
  id: string
  title: string
  sport: string
  universityLeague: string
  status: TournamentStatus
  startDate: string
  endDate: string
  venue: string
  pitchName: string
  maxTeams: number
  enrolledTeamsCount: number
  entryFeeEgp: number
  paymentInstructions: string
  bracketSize: 4 | 8 | 16
  rules: {
    matchDurationMinutes?: number
    extraTimeEnabled?: boolean
    penaltyShootoutEnabled?: boolean
    maxSubstitutes?: number
    summary: string
  }
  sponsors: OrganizerSponsor[]
  fanServices: OrganizerFanService[]
}

export interface UpdateTournamentInfoApiPayload {
  title?: string
  sport?: string
  universityLeague?: string
  status?: TournamentStatus
  startDate?: string
  endDate?: string
  venue?: string
  pitchName?: string
  maxTeams?: number
  entryFeeEgp?: number
  paymentInstructions?: string
  rulesSummary?: string
  sponsors?: OrganizerSponsor[]
  fanServices?: OrganizerFanService[]
}

export interface TournamentBracketApiResponse {
  tournamentId: string
  bracketSize: 4 | 8 | 16
  assignedTeams: TournamentTeamSlot[]
  bracketMatches: {
    id?: string | null
    matchNumber: number
    label: string
    teamAId: string | null
    teamBId: string | null
  }[]
}

export interface MatchScheduleApiItem {
  matchId: string
  stage: string
  label: string
  teamAName?: string | null
  teamBName?: string | null
  date: string
  startTime: string
  endTime: string
  venue: string
}

export interface TournamentScheduleApiResponse {
  tournamentId: string
  defaultVenue: string
  matches: MatchScheduleApiItem[]
}

export interface SaveTournamentScheduleApiPayload {
  schedules: {
    matchId: string
    date: string
    startTime: string
    endTime: string
    venue: string
  }[]
}

export interface CreateOrganizerTeamApiPayload {
  name: string
  university: string
  sport: string
  code?: string
  color?: string
}

export interface TeamRosterApiResponse {
  teamId: string
  teamName: string
  university: string
  captainPlayerId?: string | null
  players: (UniversityPlayerCandidate & { otherTeamNames?: string[] })[]
}

export interface UniversityPlayersApiResponse {
  university: string
  total: number
  page: number
  limit: number
  players: (UniversityPlayerCandidate & { otherTeamNames?: string[] })[]
}

export interface TournamentEnrollmentsApiResponse {
  tournamentId: string
  tournamentTitle: string
  sport: string
  maxTeams: number
  enrolledTeams: TournamentTeamSlot[]
}

export interface FixtureMatchApiItem {
  matchId: string
  roundNumber: number
  matchNumber: number
  stage: string
  label: string
  teamA: TournamentTeamSlot | null
  teamB: TournamentTeamSlot | null
  placeholderA: string
  placeholderB: string
  scoreA: number
  scoreB: number
  winnerSlot: "teamA" | "teamB" | null
  winnerTeamId?: string | null
  status: FixtureMatchStatus
  note?: string | null
  date: string
  startTime: string
  endTime: string
  venue: string
}

export interface FixtureRoundApiItem {
  roundNumber: number
  title: string
  matches: FixtureMatchApiItem[]
}

export interface TournamentFixturesApiResponse {
  tournamentId: string
  tournamentTitle: string
  sport: string
  bracketSize: 4 | 8 | 16
  champion: TournamentTeamSlot | null
  rounds: FixtureRoundApiItem[]
}

export interface UpdateFixtureMatchApiPayload {
  scoreA: number
  scoreB: number
  status: FixtureMatchStatus
  winnerSlot: "teamA" | "teamB" | null
  note?: string
}

export interface VerificationDeskApiResponse {
  tournamentId: string
  tournamentTitle: string
  pendingPayments: TeamPaymentItem[]
  playerCardReviews: PlayerReviewItem[]
}

// Helper: convert backend TournamentInfoApiResponse into frontend CommitteeTournament shape
export function mapInfoToCommitteeTournament(
  info: TournamentInfoApiResponse,
  existing?: Partial<CommitteeTournament>,
): CommitteeTournament {
  const allowedSports = ["Football", "Basketball", "Padel", "Track & Field"] as const
  const sport = allowedSports.includes(info.sport as (typeof allowedSports)[number])
    ? (info.sport as CommitteeTournament["sport"])
    : "Football"

  return {
    id: info.id,
    title: info.title,
    sport,
    universityLeague: info.universityLeague || "",
    status: info.status || "upcoming",
    startDate: info.startDate || "",
    endDate: info.endDate || "",
    venue: info.venue || "",
    pitchName: info.pitchName || "",
    maxTeams: info.maxTeams || 8,
    enrolledTeamsCount: info.enrolledTeamsCount ?? existing?.enrolledTeamsCount ?? 0,
    entryFeeEgp: info.entryFeeEgp || 0,
    paymentInstructions: info.paymentInstructions || "",
    rules: {
      matchDurationMinutes: info.rules?.matchDurationMinutes ?? 90,
      extraTimeEnabled: info.rules?.extraTimeEnabled ?? false,
      penaltyShootoutEnabled: info.rules?.penaltyShootoutEnabled ?? false,
      maxSubstitutes: info.rules?.maxSubstitutes ?? 5,
      summary: info.rules?.summary || "",
    },
    fanServices: info.fanServices || [],
    sponsors: (info.sponsors || []).map((s) => ({
      ...s,
      id: s.id || `sp-${Math.random().toString(36).slice(2, 8)}`,
      logoUrl: s.logoUrl || "",
    })),
    collectedFeesEgp: existing?.collectedFeesEgp ?? 0,
    totalExpectedFeesEgp: (info.maxTeams || 8) * (info.entryFeeEgp || 0),
    pendingVerificationsCount: existing?.pendingVerificationsCount ?? 0,
    bracketSize: info.bracketSize || 8,
    assignedTeams: existing?.assignedTeams,
    bracketMatches: existing?.bracketMatches,
    matchSchedules: existing?.matchSchedules,
    fixtureResults: existing?.fixtureResults,
  }
}

// ==========================================
// 1. DASHBOARD & TOURNAMENT INFO CRUD
// ==========================================

export async function fetchOrganizerDashboard(
  bypassCache = false,
): Promise<OrganizerDashboardApiResponse> {
  return apiClient.get<OrganizerDashboardApiResponse>("/organizer/dashboard", {
    cacheTier: "TIER_B",
    cacheTags: ["organizer", "dashboard"],
    bypassCache,
  })
}

export async function fetchOrganizerTournaments(
  bypassCache = false,
): Promise<TournamentDropdownItem[]> {
  return apiClient.get<TournamentDropdownItem[]>("/organizer/tournaments", {
    cacheTier: "TIER_B",
    cacheTags: ["organizer", "tournaments"],
    bypassCache,
  })
}

export async function createTournament(
  payload: CreateTournamentApiPayload,
): Promise<TournamentInfoApiResponse> {
  const result = await apiClient.post<TournamentInfoApiResponse>(
    "/organizer/tournaments",
    payload,
  )
  cacheManager.invalidate(["organizer", "dashboard"])
  cacheManager.invalidate(["organizer", "tournaments"])
  cacheManager.invalidate(["public", "landing"])
  return result
}

export async function fetchTournamentInfo(
  tournamentId: string,
  bypassCache = false,
): Promise<TournamentInfoApiResponse> {
  return apiClient.get<TournamentInfoApiResponse>(
    `/organizer/tournaments/${tournamentId}/info`,
    {
      cacheTier: "TIER_B",
      cacheTags: ["organizer", "tournament", tournamentId, "info"],
      bypassCache,
    },
  )
}

export async function updateTournamentInfo(
  tournamentId: string,
  payload: UpdateTournamentInfoApiPayload,
): Promise<TournamentInfoApiResponse> {
  const result = await apiClient.put<TournamentInfoApiResponse>(
    `/organizer/tournaments/${tournamentId}/info`,
    payload,
  )
  cacheManager.invalidate(["organizer", "tournament", tournamentId, "info"])
  cacheManager.invalidate(["organizer", "dashboard"])
  cacheManager.invalidate(["organizer", "tournaments"])
  cacheManager.invalidate(["public", "landing"])
  return result
}

export async function deleteTournament(
  tournamentId: string,
): Promise<{ success: boolean }> {
  const result = await apiClient.delete<{ success: boolean }>(
    `/organizer/tournaments/${tournamentId}`,
  )
  cacheManager.invalidate(["organizer", "dashboard"])
  cacheManager.invalidate(["organizer", "tournaments"])
  cacheManager.invalidate(["organizer", "tournament", tournamentId])
  cacheManager.invalidate(["public", "landing"])
  return result
}

// ==========================================
// 2. TOURNAMENTS STUDIO: BRACKET & SCHEDULE
// ==========================================

export async function fetchTournamentBracket(
  tournamentId: string,
  bypassCache = false,
): Promise<TournamentBracketApiResponse> {
  return apiClient.get<TournamentBracketApiResponse>(
    `/organizer/tournaments/${tournamentId}/bracket`,
    {
      cacheTier: "TIER_B",
      cacheTags: ["organizer", "tournament", tournamentId, "bracket"],
      bypassCache,
    },
  )
}

export async function saveTournamentBracket(
  tournamentId: string,
  bracketSize: 4 | 8 | 16,
  bracketMatches: BracketMatchNode[],
): Promise<TournamentBracketApiResponse> {
  const result = await apiClient.put<TournamentBracketApiResponse>(
    `/organizer/tournaments/${tournamentId}/bracket`,
    {
      bracketSize,
      bracketMatches: bracketMatches.map((m) => ({
        id: m.id,
        matchNumber: m.matchNumber,
        label: m.label,
        teamAId: m.teamAId,
        teamBId: m.teamBId,
      })),
    },
  )
  cacheManager.invalidate(["organizer", "tournament", tournamentId, "bracket"])
  cacheManager.invalidate(["organizer", "tournament", tournamentId, "schedule"])
  cacheManager.invalidate(["organizer", "tournament", tournamentId, "fixtures"])
  return result
}

export async function fetchTournamentSchedule(
  tournamentId: string,
  bypassCache = false,
): Promise<TournamentScheduleApiResponse> {
  return apiClient.get<TournamentScheduleApiResponse>(
    `/organizer/tournaments/${tournamentId}/schedule`,
    {
      cacheTier: "TIER_B",
      cacheTags: ["organizer", "tournament", tournamentId, "schedule"],
      bypassCache,
    },
  )
}

export async function saveTournamentSchedule(
  tournamentId: string,
  payload: SaveTournamentScheduleApiPayload,
): Promise<TournamentScheduleApiResponse> {
  const result = await apiClient.put<TournamentScheduleApiResponse>(
    `/organizer/tournaments/${tournamentId}/schedule`,
    payload,
  )
  cacheManager.invalidate(["organizer", "tournament", tournamentId, "schedule"])
  cacheManager.invalidate(["organizer", "tournament", tournamentId, "fixtures"])
  return result
}

// ==========================================
// 3. MANAGE TEAMS & SAME-UNIVERSITY ROSTERS
// ==========================================

export async function fetchOrganizerTeams(
  filters?: { university?: string; search?: string; sport?: string },
  bypassCache = false,
): Promise<OrganizerManagedTeam[]> {
  const params = new URLSearchParams()
  if (filters?.university && filters.university !== "ALL") {
    params.set("university", filters.university)
  }
  if (filters?.search?.trim()) {
    params.set("search", filters.search.trim())
  }
  if (filters?.sport) {
    params.set("sport", filters.sport)
  }
  const qs = params.toString()
  return apiClient.get<OrganizerManagedTeam[]>(
    `/organizer/teams${qs ? `?${qs}` : ""}`,
    {
      cacheTier: "TIER_B",
      cacheTags: ["organizer", "teams"],
      bypassCache,
    },
  )
}

export async function createOrganizerTeam(
  payload: CreateOrganizerTeamApiPayload,
): Promise<OrganizerManagedTeam> {
  const result = await apiClient.post<OrganizerManagedTeam>(
    "/organizer/teams",
    payload,
  )
  cacheManager.invalidate(["organizer", "teams"])
  return result
}

export async function deleteOrganizerTeam(
  teamId: string,
): Promise<{ success: boolean }> {
  const result = await apiClient.delete<{ success: boolean }>(
    `/organizer/teams/${teamId}`,
  )
  cacheManager.invalidate(["organizer", "teams"])
  cacheManager.invalidate(["organizer", "dashboard"])
  return result
}

export async function fetchTeamRoster(
  teamId: string,
  bypassCache = false,
): Promise<TeamRosterApiResponse> {
  return apiClient.get<TeamRosterApiResponse>(
    `/organizer/teams/${teamId}/roster`,
    {
      cacheTier: "TIER_B",
      cacheTags: ["organizer", "team", teamId, "roster"],
      bypassCache,
    },
  )
}

export async function fetchUniversityPlayers(
  university: string,
  options?: { search?: string; page?: number; limit?: number },
  bypassCache = false,
): Promise<UniversityPlayersApiResponse> {
  const params = new URLSearchParams({ university })
  if (options?.search?.trim()) params.set("search", options.search.trim())
  if (options?.page) params.set("page", String(options.page))
  if (options?.limit) params.set("limit", String(options.limit))
  return apiClient.get<UniversityPlayersApiResponse>(
    `/organizer/players?${params.toString()}`,
    {
      cacheTier: "TIER_B",
      cacheTags: ["organizer", "players", university],
      bypassCache,
    },
  )
}

export async function addTeamPlayers(
  teamId: string,
  playerIds: string[],
): Promise<TeamRosterApiResponse> {
  const result = await apiClient.post<TeamRosterApiResponse>(
    `/organizer/teams/${teamId}/players`,
    { playerIds },
  )
  cacheManager.invalidate(["organizer", "team", teamId, "roster"])
  cacheManager.invalidate(["organizer", "teams"])
  cacheManager.invalidate(["organizer", "players"])
  return result
}

export async function removeTeamPlayer(
  teamId: string,
  playerId: string,
): Promise<{ success: boolean }> {
  const result = await apiClient.delete<{ success: boolean }>(
    `/organizer/teams/${teamId}/players/${playerId}`,
  )
  cacheManager.invalidate(["organizer", "team", teamId, "roster"])
  cacheManager.invalidate(["organizer", "teams"])
  cacheManager.invalidate(["organizer", "players"])
  return result
}

export async function setTeamCaptain(
  teamId: string,
  playerId: string,
): Promise<{ success: boolean }> {
  const result = await apiClient.put<{ success: boolean }>(
    `/organizer/teams/${teamId}/captain`,
    { playerId },
  )
  cacheManager.invalidate(["organizer", "team", teamId, "roster"])
  cacheManager.invalidate(["organizer", "teams"])
  return result
}

// ==========================================
// 4. TOURNAMENT ENROLLMENTS
// ==========================================

export async function fetchTournamentEnrollments(
  tournamentId: string,
  bypassCache = false,
): Promise<TournamentEnrollmentsApiResponse> {
  return apiClient.get<TournamentEnrollmentsApiResponse>(
    `/organizer/tournaments/${tournamentId}/enrollments`,
    {
      cacheTier: "TIER_B",
      cacheTags: ["organizer", "tournament", tournamentId, "enrollments"],
      bypassCache,
    },
  )
}

export async function enrollTeamInTournament(
  tournamentId: string,
  teamId: string,
): Promise<TournamentEnrollmentsApiResponse> {
  const result = await apiClient.post<TournamentEnrollmentsApiResponse>(
    `/organizer/tournaments/${tournamentId}/enrollments`,
    { teamId },
  )
  cacheManager.invalidate(["organizer", "tournament", tournamentId, "enrollments"])
  cacheManager.invalidate(["organizer", "tournament", tournamentId, "bracket"])
  cacheManager.invalidate(["organizer", "dashboard"])
  cacheManager.invalidate(["organizer", "tournaments"])
  return result
}

export async function unenrollTeamFromTournament(
  tournamentId: string,
  teamId: string,
): Promise<{ success: boolean }> {
  const result = await apiClient.delete<{ success: boolean }>(
    `/organizer/tournaments/${tournamentId}/enrollments/${teamId}`,
  )
  cacheManager.invalidate(["organizer", "tournament", tournamentId, "enrollments"])
  cacheManager.invalidate(["organizer", "tournament", tournamentId, "bracket"])
  cacheManager.invalidate(["organizer", "tournament", tournamentId, "fixtures"])
  cacheManager.invalidate(["organizer", "dashboard"])
  cacheManager.invalidate(["organizer", "tournaments"])
  return result
}

// ==========================================
// 5. FIXTURES CONTROL
// ==========================================

export async function fetchTournamentFixtures(
  tournamentId: string,
): Promise<TournamentFixturesApiResponse> {
  return apiClient.get<TournamentFixturesApiResponse>(
    `/organizer/tournaments/${tournamentId}/fixtures`,
    {
      cacheTier: "TIER_A",
      cacheTags: ["organizer", "tournament", tournamentId, "fixtures"],
      bypassCache: true,
    },
  )
}

export async function updateFixtureMatch(
  matchId: string,
  payload: UpdateFixtureMatchApiPayload,
): Promise<TournamentFixturesApiResponse> {
  const result = await apiClient.put<TournamentFixturesApiResponse>(
    `/organizer/matches/${matchId}`,
    payload,
  )
  cacheManager.invalidate(["organizer", "tournament", result.tournamentId, "fixtures"])
  return result
}

// ==========================================
// 6. REVIEW DESK
// ==========================================

export async function fetchVerificationDesk(
  tournamentId?: string,
  bypassCache = false,
): Promise<VerificationDeskApiResponse> {
  const path = tournamentId
    ? `/organizer/tournaments/${tournamentId}/review`
    : "/organizer/review"
  return apiClient.get<VerificationDeskApiResponse>(path, {
    cacheTier: "TIER_B",
    cacheTags: ["organizer", "review"],
    bypassCache,
  })
}

export async function reviewPayment(
  paymentId: string,
  payload: { status: PaymentReviewStatus; rejectionReason?: string },
): Promise<{ success: boolean }> {
  const result = await apiClient.put<{ success: boolean }>(
    `/organizer/payments/${paymentId}/review`,
    payload,
  )
  cacheManager.invalidate(["organizer", "review"])
  cacheManager.invalidate(["organizer", "dashboard"])
  return result
}

export async function reviewPlayerCard(
  reviewId: string,
  payload: { status: IdVerificationStatus; rejectionReason?: string },
): Promise<{ success: boolean }> {
  const result = await apiClient.put<{ success: boolean }>(
    `/organizer/player-reviews/${reviewId}/review`,
    payload,
  )
  cacheManager.invalidate(["organizer", "review"])
  cacheManager.invalidate(["organizer", "dashboard"])
  return result
}

// Legacy aliases kept so existing imports don't break
export const fetchTournamentSetup = fetchTournamentInfo
export const updateTournamentSetup = updateTournamentInfo
