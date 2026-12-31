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
  MatchType,
  OrganizerFanService,
  OrganizerFanTicketTier,
  OrganizerManagedTeam,
  OrganizerSponsor,
  PaymentReviewStatus,
  PlayerReviewItem,
  TeamPaymentItem,
  TicketTierStatus,
  TournamentStatus,
  TournamentTeamSlot,
  UniversityPlayerCandidate,
} from "../types/organizer"

// ==========================================
// RESPONSE & PAYLOAD INTERFACES
// ==========================================

export interface FanTicketTierApiInput {
  id?: string | null
  tier: string
  priceEgp: number
  description?: string | null
  totalCapacity?: number | null
  status: TicketTierStatus
  sortOrder?: number | null
}

export interface FanTicketTierApiResponse {
  id: string
  tier: string
  priceEgp: number
  description?: string | null
  totalCapacity: number | null
  soldCount: number
  status: TicketTierStatus
  sortOrder: number
}

export interface OrganizerDashboardTournamentSummary {
  id: string
  title: string
  sport: string
  universityLeague: string
  status: TournamentStatus
  startDate: string | null
  endDate: string | null
  venue: string
  pitchName: string
  city?: string | null
  coverImageUrl?: string | null
  isPublished: boolean
  isFeatured: boolean
  enrolledTeamsCount: number
  maxTeams: number
  entryFeeEgp: number
  prizePoolEgp?: number | null
  showPrizePool: boolean
  showFanTickets: boolean
  showTicketCapacity: boolean
  fanTicketModalities?: string | null
  fanTickets: FanTicketTierApiResponse[]
  pointsWin: number
  pointsDraw: number
  pointsLoss: number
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
  isPublished: boolean
  isFeatured: boolean
  enrolledTeamsCount: number
  maxTeams: number
  bracketSize: 4 | 8 | 16
}

export interface CreateTournamentApiPayload {
  title: string
  sport: string
  universityLeague?: string
  status?: TournamentStatus
  startDate?: string | null
  endDate?: string | null
  venue: string
  pitchName?: string
  city?: string | null
  coverImageUrl?: string | null
  isPublished?: boolean
  maxTeams: number
  entryFeeEgp: number
  prizePoolEgp?: number | null
  showPrizePool?: boolean
  showFanTickets?: boolean
  showTicketCapacity?: boolean
  fanTicketModalities?: string | null
  fanTickets?: FanTicketTierApiInput[]
  pointsWin?: number
  pointsDraw?: number
  pointsLoss?: number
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
  startDate: string | null
  endDate: string | null
  venue: string
  pitchName: string
  city?: string | null
  coverImageUrl?: string | null
  isPublished: boolean
  isFeatured: boolean
  maxTeams: number
  enrolledTeamsCount: number
  entryFeeEgp: number
  prizePoolEgp?: number | null
  showPrizePool: boolean
  showFanTickets: boolean
  showTicketCapacity: boolean
  fanTicketModalities?: string | null
  fanTickets: FanTicketTierApiResponse[]
  pointsWin: number
  pointsDraw: number
  pointsLoss: number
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
  startDate?: string | null
  endDate?: string | null
  venue?: string
  pitchName?: string
  city?: string | null
  coverImageUrl?: string | null
  isPublished?: boolean
  maxTeams?: number
  entryFeeEgp?: number
  prizePoolEgp?: number | null
  showPrizePool?: boolean
  showFanTickets?: boolean
  showTicketCapacity?: boolean
  fanTicketModalities?: string | null
  fanTickets?: FanTicketTierApiInput[]
  pointsWin?: number
  pointsDraw?: number
  pointsLoss?: number
  paymentInstructions?: string
  rulesSummary?: string
  sponsors?: OrganizerSponsor[]
  fanServices?: OrganizerFanService[]
}

export interface TournamentVisibilityApiResponse {
  tournamentId: string
  isPublished: boolean
  isFeatured: boolean
}

export interface TournamentFeaturedApiResponse {
  tournamentId: string | null
  isFeatured: boolean
}

export interface TournamentBracketApiResponse {
  tournamentId: string
  bracketSize: 4 | 8 | 16
  includeThirdPlace: boolean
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

export interface OrganizerStandingRow {
  rank: number
  teamId: string
  teamName: string
  university: string
  code: string
  color: string
  played: number
  won: number
  drawn: number
  lost: number
  scored: number
  conceded: number
  diff: number
  points: number
}

export interface OrganizerGroup {
  id: string
  name: string
  sortOrder: number
  teamIds: string[]
  standings: OrganizerStandingRow[]
}

export interface ApprovedTeamAssignment extends TournamentTeamSlot {
  groupId: string | null
  groupName: string | null
}

export interface TournamentGroupsApiResponse {
  tournamentId: string
  tournamentTitle: string
  pointsWin: number
  pointsDraw: number
  pointsLoss: number
  approvedTeams: ApprovedTeamAssignment[]
  groups: OrganizerGroup[]
}

export interface CreateTournamentGroupApiPayload {
  name: string
  sortOrder?: number
  teamIds: string[]
}

export interface UpdateTournamentGroupApiPayload {
  name?: string
  sortOrder?: number
  teamIds?: string[]
}

export interface FixtureMatchApiItem {
  matchId: string
  matchType: MatchType
  groupId?: string | null
  groupName?: string | null
  roundNumber: number
  matchNumber: number
  bracketSlot?: number | null
  isThirdPlace: boolean
  stage: string
  label: string
  teamA: TournamentTeamSlot | null
  teamB: TournamentTeamSlot | null
  placeholderA: string
  placeholderB: string
  scoreA: number
  scoreB: number
  penaltyScoreA?: number | null
  penaltyScoreB?: number | null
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
  thirdPlaceMatch?: FixtureMatchApiItem | null
  rounds: FixtureRoundApiItem[]
  updatedMatch?: FixtureMatchApiItem | null
}

export interface TournamentMatchesListApiResponse {
  tournamentId: string
  tournamentTitle: string
  sport: string
  pointsWin: number
  pointsDraw: number
  pointsLoss: number
  approvedTeams: ApprovedTeamAssignment[]
  groups: OrganizerGroup[]
  matches: FixtureMatchApiItem[]
}

export interface CreateTournamentMatchApiPayload {
  matchType: MatchType
  groupId?: string | null
  stage?: string | null
  label?: string | null
  roundNumber?: number | null
  bracketSlot?: number | null
  isThirdPlace?: boolean
  teamAId?: string | null
  teamBId?: string | null
  placeholderA?: string | null
  placeholderB?: string | null
  date?: string | null
  startTime?: string | null
  endTime?: string | null
  venue?: string | null
  note?: string | null
}

export interface UpdateFixtureMatchApiPayload {
  scoreA?: number | null
  scoreB?: number | null
  penaltyScoreA?: number | null
  penaltyScoreB?: number | null
  status: FixtureMatchStatus
  winnerSlot?: "teamA" | "teamB" | null
  winnerTeamId?: string | null
  note?: string | null
  teamAId?: string | null
  teamBId?: string | null
  date?: string | null
  startTime?: string | null
  endTime?: string | null
  venue?: string | null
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
  return {
    id: info.id,
    title: info.title,
    sport: info.sport || "Football",
    universityLeague: info.universityLeague || "",
    status: info.status || "upcoming",
    startDate: info.startDate ?? null,
    endDate: info.endDate ?? null,
    venue: info.venue || "",
    pitchName: info.pitchName || "",
    city: info.city ?? null,
    coverImageUrl: info.coverImageUrl ?? null,
    isPublished: Boolean(info.isPublished),
    isFeatured: Boolean(info.isFeatured),
    maxTeams: info.maxTeams || 8,
    enrolledTeamsCount: info.enrolledTeamsCount ?? existing?.enrolledTeamsCount ?? 0,
    entryFeeEgp: info.entryFeeEgp || 0,
    prizePoolEgp: info.prizePoolEgp ?? null,
    showPrizePool: Boolean(info.showPrizePool),
    showFanTickets: Boolean(info.showFanTickets),
    showTicketCapacity: Boolean(info.showTicketCapacity),
    fanTicketModalities: info.fanTicketModalities ?? null,
    fanTickets: (info.fanTickets || []).map((tk): OrganizerFanTicketTier => ({
      id: tk.id,
      clientKey: tk.id,
      tier: tk.tier,
      priceEgp: tk.priceEgp ?? 0,
      description: tk.description ?? null,
      totalCapacity: tk.totalCapacity ?? null,
      soldCount: tk.soldCount ?? 0,
      status: tk.status || "AVAILABLE",
      sortOrder: tk.sortOrder ?? 0,
    })),
    pointsWin: info.pointsWin ?? 3,
    pointsDraw: info.pointsDraw ?? 1,
    pointsLoss: info.pointsLoss ?? 0,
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
      badge: s.badge ?? null,
      logoUrl: s.logoUrl || "",
      tagline: s.tagline ?? s.description ?? null,
      description: s.description ?? s.tagline ?? null,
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

/**
 * Invalidate both Organizer and Public landing/detail caches in cacheManager
 * so navigating to the public website immediately reflects tournament mutations.
 */
function invalidateTournamentCaches(
  tournamentId?: string,
  invalidateAllTournamentInfo = false,
): void {
  cacheManager.invalidate(["organizer", "dashboard"])
  cacheManager.invalidate(["organizer", "tournaments"])
  cacheManager.invalidate(["public", "landing"])
  cacheManager.invalidate(["public", "scores"])
  cacheManager.invalidate("public")
  if (invalidateAllTournamentInfo) {
    cacheManager.invalidate(["organizer", "tournament"])
  } else if (tournamentId) {
    cacheManager.invalidate(["organizer", "tournament", tournamentId, "info"])
    cacheManager.invalidate(["organizer", "tournament", tournamentId, "groups"])
    cacheManager.invalidate(["organizer", "tournament", tournamentId, "matches"])
    cacheManager.invalidate(["organizer", "tournament", tournamentId, "fixtures"])
    cacheManager.invalidate(["organizer", "tournament", tournamentId])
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
  invalidateTournamentCaches(result.id)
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
  invalidateTournamentCaches(tournamentId)
  return result
}

export async function setTournamentVisibility(
  tournamentId: string,
  isPublished: boolean,
): Promise<TournamentVisibilityApiResponse> {
  const result = await apiClient.patch<TournamentVisibilityApiResponse>(
    `/organizer/tournaments/${tournamentId}/visibility`,
    { isPublished },
  )
  invalidateTournamentCaches(tournamentId)
  return result
}

export async function setFeaturedTournament(
  tournamentId: string,
): Promise<TournamentFeaturedApiResponse> {
  const result = await apiClient.put<TournamentFeaturedApiResponse>(
    `/organizer/tournaments/${tournamentId}/featured`,
  )
  invalidateTournamentCaches(tournamentId, true)
  return result
}

export async function clearFeaturedTournament(): Promise<TournamentFeaturedApiResponse> {
  const result = await apiClient.delete<TournamentFeaturedApiResponse>(
    "/organizer/tournaments/featured",
  )
  invalidateTournamentCaches(undefined, true)
  return result
}

export async function deleteTournament(
  tournamentId: string,
): Promise<{ success: boolean }> {
  const result = await apiClient.delete<{ success: boolean }>(
    `/organizer/tournaments/${tournamentId}`,
  )
  invalidateTournamentCaches(tournamentId)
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
  includeThirdPlace = false,
): Promise<TournamentBracketApiResponse> {
  const result = await apiClient.put<TournamentBracketApiResponse>(
    `/organizer/tournaments/${tournamentId}/bracket`,
    {
      bracketSize,
      includeThirdPlace,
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
  cacheManager.invalidate(["organizer", "tournament", tournamentId, "matches"])
  cacheManager.invalidate(["public", "scores"])
  cacheManager.invalidate("public")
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
  cacheManager.invalidate(["organizer", "tournament", tournamentId, "matches"])
  cacheManager.invalidate(["public", "scores"])
  cacheManager.invalidate("public")
  return result
}

// ==========================================
// 2B. GROUPS & AUTO-CALCULATED STANDINGS
// ==========================================

export async function fetchTournamentGroups(
  tournamentId: string,
  bypassCache = false,
): Promise<TournamentGroupsApiResponse> {
  return apiClient.get<TournamentGroupsApiResponse>(
    `/organizer/tournaments/${tournamentId}/groups`,
    {
      cacheTier: "TIER_A",
      cacheTags: ["organizer", "tournament", tournamentId, "groups"],
      bypassCache,
    },
  )
}

export async function createTournamentGroup(
  tournamentId: string,
  payload: CreateTournamentGroupApiPayload,
): Promise<TournamentGroupsApiResponse> {
  const result = await apiClient.post<TournamentGroupsApiResponse>(
    `/organizer/tournaments/${tournamentId}/groups`,
    payload,
  )
  invalidateTournamentCaches(tournamentId)
  return result
}

export async function updateTournamentGroup(
  tournamentId: string,
  groupId: string,
  payload: UpdateTournamentGroupApiPayload,
): Promise<TournamentGroupsApiResponse> {
  const result = await apiClient.put<TournamentGroupsApiResponse>(
    `/organizer/tournaments/${tournamentId}/groups/${groupId}`,
    payload,
  )
  invalidateTournamentCaches(tournamentId)
  return result
}

export async function deleteTournamentGroup(
  tournamentId: string,
  groupId: string,
): Promise<{ success: boolean }> {
  const result = await apiClient.delete<{ success: boolean }>(
    `/organizer/tournaments/${tournamentId}/groups/${groupId}`,
  )
  invalidateTournamentCaches(tournamentId)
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
  invalidateTournamentCaches(tournamentId)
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
  invalidateTournamentCaches(tournamentId)
  return result
}

// ==========================================
// 5. FIXTURES CONTROL & MATCHES CRUD
// ==========================================

export async function fetchTournamentMatches(
  tournamentId: string,
  filters?: { matchType?: MatchType; groupId?: string },
): Promise<TournamentMatchesListApiResponse> {
  const params = new URLSearchParams()
  if (filters?.matchType) params.set("match_type", filters.matchType)
  if (filters?.groupId) params.set("group_id", filters.groupId)
  const qs = params.toString()
  return apiClient.get<TournamentMatchesListApiResponse>(
    `/organizer/tournaments/${tournamentId}/matches${qs ? `?${qs}` : ""}`,
    {
      cacheTier: "TIER_A",
      cacheTags: ["organizer", "tournament", tournamentId, "matches"],
      bypassCache: true,
    },
  )
}

export async function createTournamentMatch(
  tournamentId: string,
  payload: CreateTournamentMatchApiPayload,
): Promise<FixtureMatchApiItem> {
  const result = await apiClient.post<FixtureMatchApiItem>(
    `/organizer/tournaments/${tournamentId}/matches`,
    payload,
  )
  invalidateTournamentCaches(tournamentId)
  return result
}

export async function deleteTournamentMatch(
  matchId: string,
  tournamentId?: string,
): Promise<{ success: boolean }> {
  const result = await apiClient.delete<{ success: boolean }>(
    `/organizer/matches/${matchId}`,
  )
  invalidateTournamentCaches(tournamentId)
  return result
}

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
  invalidateTournamentCaches(result.tournamentId)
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
