/**
 * Custom Hooks for the Organizer Portal (Staff / Committee Pitch Tools).
 * Implements lazy section loading, 350ms search debouncing, tiered caching,
 * and optimistic updates with rollback on error.
 */

import { useState, useCallback, useEffect } from "react"
import { useApiQuery, useDebounce } from "./useApi"
import { CACHE_TIERS } from "../services/cacheManager"
import {
  addTeamPlayers,
  clearFeaturedTournament,
  createOrganizerTeam,
  createTournament,
  deleteOrganizerTeam,
  deleteTournament,
  enrollTeamInTournament,
  fetchOrganizerDashboard,
  fetchOrganizerTeams,
  fetchOrganizerTournaments,
  fetchTeamRoster,
  fetchTournamentBracket,
  fetchTournamentEnrollments,
  fetchTournamentFixtures,
  fetchTournamentInfo,
  fetchTournamentSchedule,
  fetchUniversityPlayers,
  fetchVerificationDesk,
  removeTeamPlayer,
  reviewPayment,
  reviewPlayerCard,
  saveTournamentBracket,
  saveTournamentSchedule,
  setFeaturedTournament,
  setTeamCaptain,
  setTournamentVisibility,
  unenrollTeamFromTournament,
  updateFixtureMatch,
  updateTournamentInfo,
  type CreateOrganizerTeamApiPayload,
  type CreateTournamentApiPayload,
  type OrganizerDashboardApiResponse,
  type SaveTournamentScheduleApiPayload,
  type TeamRosterApiResponse,
  type TournamentBracketApiResponse,
  type TournamentDropdownItem,
  type TournamentEnrollmentsApiResponse,
  type TournamentFixturesApiResponse,
  type TournamentInfoApiResponse,
  type TournamentScheduleApiResponse,
  type UniversityPlayersApiResponse,
  type UpdateFixtureMatchApiPayload,
  type UpdateTournamentInfoApiPayload,
  type VerificationDeskApiResponse,
} from "../services/organizerService"
import { fetchUniversityDirectory } from "../services/universityService"
import type {
  BracketMatchNode,
  IdVerificationStatus,
  OrganizerManagedTeam,
  PaymentReviewStatus,
} from "../types/organizer"

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === "object" && "detail" in err && typeof (err as { detail: unknown }).detail === "string") {
    return (err as { detail: string }).detail
  }
  if (err instanceof Error && err.message) return err.message
  return fallback
}

// ==========================================
// 1. DASHBOARD & SHARED TOURNAMENT DROPDOWN
// ==========================================
export function useOrganizerDashboard(enabled = true) {
  const query = useApiQuery<OrganizerDashboardApiResponse>(
    ["organizer", "dashboard"],
    () => fetchOrganizerDashboard(false),
    { staleTime: CACHE_TIERS.TIER_B, enabled },
  )

  const refresh = useCallback(async () => {
    const fresh = await fetchOrganizerDashboard(true)
    query.setData(fresh)
    return fresh
  }, [query])

  return {
    data: query.data,
    loading: query.loading,
    error: query.error ? extractErrorMessage(query.error, "Failed to load organizer dashboard") : null,
    refresh,
    setData: query.setData,
  }
}

export function useOrganizerTournaments(enabled = true) {
  const query = useApiQuery<TournamentDropdownItem[]>(
    ["organizer", "tournaments"],
    () => fetchOrganizerTournaments(false),
    { staleTime: CACHE_TIERS.TIER_B, enabled },
  )

  const refresh = useCallback(async () => {
    const fresh = await fetchOrganizerTournaments(true)
    query.setData(fresh)
    return fresh
  }, [query])

  return {
    tournaments: query.data ?? [],
    loading: query.loading,
    error: query.error ? extractErrorMessage(query.error, "Failed to load tournaments") : null,
    refresh,
  }
}

// ==========================================
// 2. TOURNAMENTS STUDIO (LAZY SECTION QUERIES)
// ==========================================
export function useTournamentStudio(
  tournamentId: string | null,
  activeSection: "info" | "setup" | "organization",
  isCreating: boolean,
) {
  const hasId = Boolean(tournamentId) && !isCreating

  const infoQuery = useApiQuery<TournamentInfoApiResponse>(
    ["organizer", "tournament", tournamentId || "none", "info"],
    () => fetchTournamentInfo(tournamentId!),
    { staleTime: CACHE_TIERS.TIER_B, enabled: hasId && activeSection === "info" },
  )

  const bracketQuery = useApiQuery<TournamentBracketApiResponse>(
    ["organizer", "tournament", tournamentId || "none", "bracket"],
    () => fetchTournamentBracket(tournamentId!),
    { staleTime: CACHE_TIERS.TIER_B, enabled: hasId && activeSection === "setup" },
  )

  const scheduleQuery = useApiQuery<TournamentScheduleApiResponse>(
    ["organizer", "tournament", tournamentId || "none", "schedule"],
    () => fetchTournamentSchedule(tournamentId!),
    { staleTime: CACHE_TIERS.TIER_B, enabled: hasId && activeSection === "organization" },
  )

  const [isSaving, setIsSaving] = useState(false)
  const [mutationError, setMutationError] = useState<string | null>(null)

  const handleCreate = useCallback(async (payload: CreateTournamentApiPayload) => {
    setIsSaving(true)
    setMutationError(null)
    try {
      const created = await createTournament(payload)
      infoQuery.setData(created)
      return created
    } catch (err) {
      const msg = extractErrorMessage(err, "Failed to create tournament")
      setMutationError(msg)
      throw err
    } finally {
      setIsSaving(false)
    }
  }, [infoQuery])

  const handleSaveInfo = useCallback(
    async (id: string, payload: UpdateTournamentInfoApiPayload) => {
      setIsSaving(true)
      setMutationError(null)
      try {
        const updated = await updateTournamentInfo(id, payload)
        infoQuery.setData(updated)
        return updated
      } catch (err) {
        const msg = extractErrorMessage(err, "Failed to save tournament info")
        setMutationError(msg)
        throw err
      } finally {
        setIsSaving(false)
      }
    },
    [infoQuery],
  )

  const handleDelete = useCallback(async (id: string) => {
    setIsSaving(true)
    setMutationError(null)
    try {
      await deleteTournament(id)
    } catch (err) {
      const msg = extractErrorMessage(err, "Failed to delete tournament")
      setMutationError(msg)
      throw err
    } finally {
      setIsSaving(false)
    }
  }, [])

  const handleSetVisibility = useCallback(
    async (id: string, isPublished: boolean) => {
      setIsSaving(true)
      setMutationError(null)
      try {
        const res = await setTournamentVisibility(id, isPublished)
        infoQuery.setData((prev) =>
          prev && prev.id === id
            ? { ...prev, isPublished: res.isPublished, isFeatured: res.isFeatured }
            : prev,
        )
        return res
      } catch (err) {
        const msg = extractErrorMessage(err, "Failed to update tournament visibility")
        setMutationError(msg)
        throw err
      } finally {
        setIsSaving(false)
      }
    },
    [infoQuery],
  )

  const handleSetFeatured = useCallback(
    async (id: string) => {
      setIsSaving(true)
      setMutationError(null)
      try {
        const res = await setFeaturedTournament(id)
        infoQuery.setData((prev) =>
          prev && prev.id === id ? { ...prev, isFeatured: res.isFeatured } : prev,
        )
        return res
      } catch (err) {
        const msg = extractErrorMessage(err, "Failed to feature tournament on website")
        setMutationError(msg)
        throw err
      } finally {
        setIsSaving(false)
      }
    },
    [infoQuery],
  )

  const handleClearFeatured = useCallback(async () => {
    setIsSaving(true)
    setMutationError(null)
    try {
      const res = await clearFeaturedTournament()
      infoQuery.setData((prev) => (prev ? { ...prev, isFeatured: false } : prev))
      return res
    } catch (err) {
      const msg = extractErrorMessage(err, "Failed to clear featured tournament")
      setMutationError(msg)
      throw err
    } finally {
      setIsSaving(false)
    }
  }, [infoQuery])

  const handleSaveBracket = useCallback(
    async (id: string, bracketSize: 4 | 8 | 16, bracketMatches: BracketMatchNode[]) => {
      setIsSaving(true)
      setMutationError(null)
      try {
        const saved = await saveTournamentBracket(id, bracketSize, bracketMatches)
        bracketQuery.setData(saved)
        return saved
      } catch (err) {
        const msg = extractErrorMessage(err, "Failed to save bracket schema")
        setMutationError(msg)
        throw err
      } finally {
        setIsSaving(false)
      }
    },
    [bracketQuery],
  )

  const handleSaveSchedule = useCallback(
    async (id: string, payload: SaveTournamentScheduleApiPayload) => {
      setIsSaving(true)
      setMutationError(null)
      try {
        const saved = await saveTournamentSchedule(id, payload)
        scheduleQuery.setData(saved)
        return saved
      } catch (err) {
        const msg = extractErrorMessage(err, "Failed to save match schedule")
        setMutationError(msg)
        throw err
      } finally {
        setIsSaving(false)
      }
    },
    [scheduleQuery],
  )

  return {
    info: infoQuery.data,
    infoLoading: infoQuery.loading,
    infoError: infoQuery.error ? extractErrorMessage(infoQuery.error, "Failed to load tournament info") : null,
    bracket: bracketQuery.data,
    bracketLoading: bracketQuery.loading,
    bracketError: bracketQuery.error ? extractErrorMessage(bracketQuery.error, "Failed to load bracket") : null,
    schedule: scheduleQuery.data,
    scheduleLoading: scheduleQuery.loading,
    scheduleError: scheduleQuery.error ? extractErrorMessage(scheduleQuery.error, "Failed to load schedule") : null,
    isSaving,
    mutationError,
    clearMutationError: () => setMutationError(null),
    createTournament: handleCreate,
    saveInfo: handleSaveInfo,
    deleteTournament: handleDelete,
    setVisibility: handleSetVisibility,
    setFeatured: handleSetFeatured,
    clearFeatured: handleClearFeatured,
    saveBracket: handleSaveBracket,
    saveSchedule: handleSaveSchedule,
  }
}

// ==========================================
// 3. MANAGE TEAMS, UNIVERSITY ROSTERS & ENROLLMENT
// ==========================================
export function useManageTeams(params: {
  activeSection: "teams" | "enrollment"
  universityFilter: string
  teamSearch: string
  selectedTeamId: string | null
  selectedTeamUniversity: string | null
  playerSearch: string
  selectedEnrollTournamentId: string | null
}) {
  const debouncedTeamSearch = useDebounce(params.teamSearch, 350)
  const debouncedPlayerSearch = useDebounce(params.playerSearch, 350)

  // Universities directory (Tier C - 10 min)
  const uniQuery = useApiQuery(
    ["university", "directory"],
    fetchUniversityDirectory,
    { staleTime: CACHE_TIERS.TIER_C },
  )

  // Teams list
  const teamsQuery = useApiQuery<OrganizerManagedTeam[]>(
    ["organizer", "teams", params.universityFilter, debouncedTeamSearch],
    () =>
      fetchOrganizerTeams({
        university: params.universityFilter,
        search: debouncedTeamSearch,
      }),
    { staleTime: CACHE_TIERS.TIER_B },
  )

  // Selected team roster
  const rosterQuery = useApiQuery<TeamRosterApiResponse>(
    ["organizer", "team", params.selectedTeamId || "none", "roster"],
    () => fetchTeamRoster(params.selectedTeamId!),
    {
      staleTime: CACHE_TIERS.TIER_B,
      enabled: params.activeSection === "teams" && Boolean(params.selectedTeamId),
    },
  )

  // Same-university player candidates
  const playersQuery = useApiQuery<UniversityPlayersApiResponse>(
    ["organizer", "players", params.selectedTeamUniversity || "none", debouncedPlayerSearch],
    () =>
      fetchUniversityPlayers(params.selectedTeamUniversity!, {
        search: debouncedPlayerSearch,
        page: 1,
        limit: 50,
      }),
    {
      staleTime: CACHE_TIERS.TIER_B,
      enabled: params.activeSection === "teams" && Boolean(params.selectedTeamUniversity),
    },
  )

  // Tournament enrollments (when Enrollment tab is active)
  const enrollmentsQuery = useApiQuery<TournamentEnrollmentsApiResponse>(
    ["organizer", "tournament", params.selectedEnrollTournamentId || "none", "enrollments"],
    () => fetchTournamentEnrollments(params.selectedEnrollTournamentId!),
    {
      staleTime: CACHE_TIERS.TIER_B,
      enabled: params.activeSection === "enrollment" && Boolean(params.selectedEnrollTournamentId),
    },
  )

  const [isMutating, setIsMutating] = useState(false)
  const [mutationError, setMutationError] = useState<string | null>(null)

  const handleCreateTeam = useCallback(
    async (payload: CreateOrganizerTeamApiPayload) => {
      setIsMutating(true)
      setMutationError(null)
      try {
        const created = await createOrganizerTeam(payload)
        teamsQuery.setData((prev) => [created, ...(prev ?? [])])
        return created
      } catch (err) {
        const msg = extractErrorMessage(err, "Failed to create team")
        setMutationError(msg)
        throw err
      } finally {
        setIsMutating(false)
      }
    },
    [teamsQuery],
  )

  const handleDeleteTeam = useCallback(
    async (teamId: string) => {
      setIsMutating(true)
      setMutationError(null)
      try {
        await deleteOrganizerTeam(teamId)
        teamsQuery.setData((prev) => (prev ?? []).filter((t) => t.id !== teamId))
      } catch (err) {
        const msg = extractErrorMessage(err, "Failed to delete team")
        setMutationError(msg)
        throw err
      } finally {
        setIsMutating(false)
      }
    },
    [teamsQuery],
  )

  const handleAddPlayers = useCallback(
    async (teamId: string, playerIds: string[]) => {
      setIsMutating(true)
      setMutationError(null)
      try {
        const updatedRoster = await addTeamPlayers(teamId, playerIds)
        rosterQuery.setData(updatedRoster)
        teamsQuery.setData((prev) =>
          (prev ?? []).map((t) =>
            t.id === teamId
              ? {
                  ...t,
                  captainPlayerId: updatedRoster.captainPlayerId ?? undefined,
                  playerIds: updatedRoster.players.map((p) => p.id),
                }
              : t,
          ),
        )
        return updatedRoster
      } catch (err) {
        const msg = extractErrorMessage(err, "Failed to add players to team")
        setMutationError(msg)
        throw err
      } finally {
        setIsMutating(false)
      }
    },
    [rosterQuery, teamsQuery],
  )

  const handleRemovePlayer = useCallback(
    async (teamId: string, playerId: string) => {
      setIsMutating(true)
      setMutationError(null)
      try {
        await removeTeamPlayer(teamId, playerId)
        rosterQuery.setData((prev) =>
          prev
            ? {
                ...prev,
                captainPlayerId: prev.captainPlayerId === playerId ? null : prev.captainPlayerId,
                players: prev.players.filter((p) => p.id !== playerId),
              }
            : prev,
        )
        teamsQuery.setData((prev) =>
          (prev ?? []).map((t) =>
            t.id === teamId
              ? {
                  ...t,
                  playerIds: t.playerIds.filter((id) => id !== playerId),
                }
              : t,
          ),
        )
      } catch (err) {
        const msg = extractErrorMessage(err, "Failed to remove player")
        setMutationError(msg)
        throw err
      } finally {
        setIsMutating(false)
      }
    },
    [rosterQuery, teamsQuery],
  )

  const handleSetCaptain = useCallback(
    async (teamId: string, playerId: string) => {
      setIsMutating(true)
      setMutationError(null)
      try {
        await setTeamCaptain(teamId, playerId)
        rosterQuery.setData((prev) => (prev ? { ...prev, captainPlayerId: playerId } : prev))
        teamsQuery.setData((prev) =>
          (prev ?? []).map((t) => (t.id === teamId ? { ...t, captainPlayerId: playerId } : t)),
        )
      } catch (err) {
        const msg = extractErrorMessage(err, "Failed to update team captain")
        setMutationError(msg)
        throw err
      } finally {
        setIsMutating(false)
      }
    },
    [rosterQuery, teamsQuery],
  )

  const handleEnrollTeam = useCallback(
    async (tournamentId: string, teamId: string) => {
      setIsMutating(true)
      setMutationError(null)
      try {
        const updated = await enrollTeamInTournament(tournamentId, teamId)
        enrollmentsQuery.setData(updated)
        return updated
      } catch (err) {
        const msg = extractErrorMessage(err, "Failed to enroll team")
        setMutationError(msg)
        throw err
      } finally {
        setIsMutating(false)
      }
    },
    [enrollmentsQuery],
  )

  const handleUnenrollTeam = useCallback(
    async (tournamentId: string, teamId: string) => {
      setIsMutating(true)
      setMutationError(null)
      try {
        await unenrollTeamFromTournament(tournamentId, teamId)
        enrollmentsQuery.setData((prev) =>
          prev
            ? {
                ...prev,
                enrolledTeams: prev.enrolledTeams.filter((t) => t.id !== teamId),
              }
            : prev,
        )
      } catch (err) {
        const msg = extractErrorMessage(err, "Failed to unenroll team")
        setMutationError(msg)
        throw err
      } finally {
        setIsMutating(false)
      }
    },
    [enrollmentsQuery],
  )

  return {
    universities: (uniQuery.data?.universities ?? []).map((u) => u.name),
    teams: teamsQuery.data ?? [],
    teamsLoading: teamsQuery.loading,
    teamsError: teamsQuery.error ? extractErrorMessage(teamsQuery.error, "Failed to load teams") : null,
    roster: rosterQuery.data,
    rosterLoading: rosterQuery.loading,
    universityPlayers: playersQuery.data?.players ?? [],
    playersLoading: playersQuery.loading,
    enrollments: enrollmentsQuery.data,
    enrollmentsLoading: enrollmentsQuery.loading,
    isMutating,
    mutationError,
    clearMutationError: () => setMutationError(null),
    createTeam: handleCreateTeam,
    deleteTeam: handleDeleteTeam,
    addPlayers: handleAddPlayers,
    removePlayer: handleRemovePlayer,
    setCaptain: handleSetCaptain,
    enrollTeam: handleEnrollTeam,
    unenrollTeam: handleUnenrollTeam,
  }
}

// ==========================================
// 4. FIXTURES CONTROL (BRACKET RESULTS)
// ==========================================
export function useFixturesControl(tournamentId: string | null) {
  const [fixtures, setFixtures] = useState<TournamentFixturesApiResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [isUpdating, setIsUpdating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadFixtures = useCallback(async (id: string) => {
    setLoading(true)
    setError(null)
    try {
      const data = await fetchTournamentFixtures(id)
      setFixtures(data)
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to load tournament fixtures"))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (tournamentId) {
      void loadFixtures(tournamentId)
    } else {
      setFixtures(null)
    }
  }, [tournamentId, loadFixtures])

  const handleUpdateMatch = useCallback(
    async (matchId: string, payload: UpdateFixtureMatchApiPayload) => {
      setIsUpdating(true)
      setError(null)
      try {
        const updatedTree = await updateFixtureMatch(matchId, payload)
        setFixtures(updatedTree)
        return updatedTree
      } catch (err) {
        const msg = extractErrorMessage(err, "Failed to update match")
        setError(msg)
        throw err
      } finally {
        setIsUpdating(false)
      }
    },
    [],
  )

  return {
    fixtures,
    loading,
    isUpdating,
    error,
    updateMatch: handleUpdateMatch,
    refresh: () => (tournamentId ? loadFixtures(tournamentId) : Promise.resolve()),
  }
}

// ==========================================
// 5. REVIEW DESK (PLAYER IDs & PAYMENTS)
// ==========================================
export function useVerificationDesk(enabled = true) {
  const query = useApiQuery<VerificationDeskApiResponse>(
    ["organizer", "review"],
    () => fetchVerificationDesk(undefined, false),
    { staleTime: CACHE_TIERS.TIER_B, enabled },
  )

  const [mutationError, setMutationError] = useState<string | null>(null)

  const resolvePlayer = useCallback(
    async (playerId: string, status: IdVerificationStatus, reason?: string) => {
      setMutationError(null)
      const previous = query.data
      query.setData((prev) =>
        prev
          ? {
              ...prev,
              playerCardReviews: prev.playerCardReviews.map((p) =>
                p.id === playerId ? { ...p, status, rejectionReason: reason } : p,
              ),
            }
          : prev,
      )
      try {
        await reviewPlayerCard(playerId, { status, rejectionReason: reason })
      } catch (err) {
        query.setData(previous)
        setMutationError(extractErrorMessage(err, "Failed to update player review"))
      }
    },
    [query],
  )

  const resolvePayment = useCallback(
    async (paymentId: string, status: PaymentReviewStatus, reason?: string) => {
      setMutationError(null)
      const previous = query.data
      query.setData((prev) =>
        prev
          ? {
              ...prev,
              pendingPayments: prev.pendingPayments.map((p) =>
                p.id === paymentId ? { ...p, status, rejectionReason: reason } : p,
              ),
            }
          : prev,
      )
      try {
        await reviewPayment(paymentId, { status, rejectionReason: reason })
      } catch (err) {
        query.setData(previous)
        setMutationError(extractErrorMessage(err, "Failed to update payment review"))
      }
    },
    [query],
  )

  return {
    playerReviews: query.data?.playerCardReviews ?? [],
    teamPayments: query.data?.pendingPayments ?? [],
    loading: query.loading,
    error:
      mutationError ||
      (query.error ? extractErrorMessage(query.error, "Failed to load review desk") : null),
    resolvePlayer,
    resolvePayment,
  }
}
