import { useMemo, useState } from "react"
import type { FixtureMatchStatus, MatchType } from "../../types/organizer"
import type {
  FixtureMatchApiItem,
  TournamentDropdownItem,
} from "../../services/organizerService"
import { useFixturesControl } from "../../hooks/useOrganizerPortal"

interface FixturesControlViewProps {
  selectedTournamentId: string | null
  tournamentsList: TournamentDropdownItem[]
  tournamentsListLoading?: boolean
  onSelectTournament: (id: string) => void
  onBackToDashboard: () => void
  onOpenManageTeams?: () => void
  onOpenBracketSetup?: () => void
}

type FixturesViewMode = "matches" | "bracket"
type MatchTypeFilter = "all" | "group" | "knockout"

function getStatusBadge(status: FixtureMatchStatus) {
  switch (status) {
    case "live":
      return {
        label: "Ongoing",
        classes: "border-[#A60E13] bg-[#A60E13]/25 text-white",
        pulse: true,
      }
    case "completed":
      return {
        label: "Completed",
        classes: "border-emerald-500/40 bg-emerald-950/40 text-emerald-400",
        pulse: false,
      }
    case "postponed":
      return {
        label: "Postponed",
        classes: "border-amber-500/40 bg-amber-950/40 text-amber-400",
        pulse: false,
      }
    case "cancelled":
      return {
        label: "Cancelled",
        classes: "border-[#A60E13]/50 bg-[#A60E13]/20 text-[#FF4D54]",
        pulse: false,
      }
    default:
      return {
        label: "Upcoming",
        classes: "border-[#27272C] bg-[#141417] text-[#8E8E93]",
        pulse: false,
      }
  }
}

function extractApiError(err: unknown, fallback: string): string {
  if (
    err &&
    typeof err === "object" &&
    "detail" in err &&
    typeof (err as { detail: unknown }).detail === "string"
  ) {
    return (err as { detail: string }).detail
  }
  if (err instanceof Error && err.message) return err.message
  return fallback
}

export default function FixturesControlView({
  selectedTournamentId,
  tournamentsList,
  tournamentsListLoading = false,
  onSelectTournament,
  onBackToDashboard,
  onOpenManageTeams,
  onOpenBracketSetup,
}: FixturesControlViewProps) {
  const {
    fixtures,
    matchesData,
    loading,
    isUpdating,
    error,
    clearError,
    createMatch,
    updateMatch,
    deleteMatch,
    refresh,
  } = useFixturesControl(selectedTournamentId)

  const [viewMode, setViewMode] = useState<FixturesViewMode>("matches")
  const [typeFilter, setTypeFilter] = useState<MatchTypeFilter>("all")

  // Edit match modal state
  const [activeMatchId, setActiveMatchId] = useState<string | null>(null)
  const [draftStatus, setDraftStatus] = useState<FixtureMatchStatus>("scheduled")
  const [draftScoreA, setDraftScoreA] = useState<number>(0)
  const [draftScoreB, setDraftScoreB] = useState<number>(0)
  const [draftPenaltyA, setDraftPenaltyA] = useState<string>("")
  const [draftPenaltyB, setDraftPenaltyB] = useState<string>("")
  const [draftWinnerSlot, setDraftWinnerSlot] = useState<"teamA" | "teamB" | null>(null)
  const [draftTeamAId, setDraftTeamAId] = useState<string>("")
  const [draftTeamBId, setDraftTeamBId] = useState<string>("")
  const [draftDate, setDraftDate] = useState<string>("")
  const [draftStartTime, setDraftStartTime] = useState<string>("")
  const [draftEndTime, setDraftEndTime] = useState<string>("")
  const [draftVenue, setDraftVenue] = useState<string>("")
  const [draftNote, setDraftNote] = useState<string>("")
  const [modalError, setModalError] = useState<string | null>(null)
  const [confirmDeleteMatch, setConfirmDeleteMatch] = useState(false)

  // Create match modal state
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [createType, setCreateType] = useState<MatchType>("group")
  const [createGroupId, setCreateGroupId] = useState<string>("")
  const [createStage, setCreateStage] = useState<string>("")
  const [createLabel, setCreateLabel] = useState<string>("")
  const [createRoundNumber, setCreateRoundNumber] = useState<number>(1)
  const [createIsThirdPlace, setCreateIsThirdPlace] = useState<boolean>(false)
  const [createTeamAId, setCreateTeamAId] = useState<string>("")
  const [createTeamBId, setCreateTeamBId] = useState<string>("")
  const [createDate, setCreateDate] = useState<string>("")
  const [createStartTime, setCreateStartTime] = useState<string>("")
  const [createEndTime, setCreateEndTime] = useState<string>("")
  const [createVenue, setCreateVenue] = useState<string>("")
  const [createError, setCreateError] = useState<string | null>(null)

  const approvedTeams = matchesData?.approvedTeams ?? []
  const groups = matchesData?.groups ?? []
  const allMatches = matchesData?.matches ?? []

  const matchById = useMemo(() => {
    const map = new Map<string, FixtureMatchApiItem>()
    for (const m of allMatches) {
      map.set(m.matchId, m)
    }
    for (const round of fixtures?.rounds ?? []) {
      for (const m of round.matches) {
        map.set(m.matchId, m)
      }
    }
    if (fixtures?.thirdPlaceMatch) {
      map.set(fixtures.thirdPlaceMatch.matchId, fixtures.thirdPlaceMatch)
    }
    return map
  }, [allMatches, fixtures])

  const activeMatch = activeMatchId ? matchById.get(activeMatchId) ?? null : null

  const filteredMatches = useMemo(() => {
    if (typeFilter === "all") return allMatches
    return allMatches.filter((m) => m.matchType === typeFilter)
  }, [allMatches, typeFilter])

  const groupMatchesCount = allMatches.filter((m) => m.matchType === "group").length
  const knockoutMatchesCount = allMatches.filter((m) => m.matchType === "knockout").length

  const selectedCreateGroup = useMemo(
    () => groups.find((g) => g.id === createGroupId) || null,
    [groups, createGroupId],
  )

  const createEligibleTeams = useMemo(() => {
    if (createType === "group") {
      if (!selectedCreateGroup) return []
      const allowed = new Set(selectedCreateGroup.teamIds)
      return approvedTeams.filter((t) => allowed.has(t.id))
    }
    return approvedTeams
  }, [createType, selectedCreateGroup, approvedTeams])

  const editEligibleTeams = useMemo(() => {
    if (!activeMatch) return []
    if (activeMatch.matchType === "group" && activeMatch.groupId) {
      const grp = groups.find((g) => g.id === activeMatch.groupId)
      if (grp) {
        const allowed = new Set(grp.teamIds)
        return approvedTeams.filter((t) => allowed.has(t.id))
      }
    }
    return approvedTeams
  }, [activeMatch, groups, approvedTeams])

  function openCreateModal() {
    setCreateError(null)
    clearError()
    const defaultType: MatchType = groups.length > 0 ? "group" : "knockout"
    setCreateType(defaultType)
    setCreateGroupId(groups[0]?.id || "")
    setCreateStage("")
    setCreateLabel("")
    setCreateRoundNumber(1)
    setCreateIsThirdPlace(false)
    setCreateTeamAId("")
    setCreateTeamBId("")
    setCreateDate("")
    setCreateStartTime("")
    setCreateEndTime("")
    setCreateVenue("")
    setShowCreateModal(true)
  }

  function openMatchModal(match: FixtureMatchApiItem) {
    setModalError(null)
    setConfirmDeleteMatch(false)
    clearError()
    setActiveMatchId(match.matchId)
    setDraftStatus(match.status)
    setDraftScoreA(match.scoreA)
    setDraftScoreB(match.scoreB)
    setDraftPenaltyA(
      match.penaltyScoreA !== null && match.penaltyScoreA !== undefined
        ? String(match.penaltyScoreA)
        : "",
    )
    setDraftPenaltyB(
      match.penaltyScoreB !== null && match.penaltyScoreB !== undefined
        ? String(match.penaltyScoreB)
        : "",
    )
    setDraftWinnerSlot(match.winnerSlot)
    setDraftTeamAId(match.teamA?.id || "")
    setDraftTeamBId(match.teamB?.id || "")
    setDraftDate(match.date || "")
    setDraftStartTime(match.startTime || "")
    setDraftEndTime(match.endTime || "")
    setDraftVenue(match.venue || "")
    setDraftNote(match.note || "")
  }

  async function handleCreateMatchSubmit(e: React.FormEvent) {
    e.preventDefault()
    setCreateError(null)

    if (createType === "group") {
      if (!createGroupId) {
        setCreateError("Select a group for this match.")
        return
      }
      if (!createTeamAId || !createTeamBId) {
        setCreateError("Select both Team A and Team B from this group.")
        return
      }
    }
    if (createTeamAId && createTeamBId && createTeamAId === createTeamBId) {
      setCreateError("Team A and Team B must be different teams.")
      return
    }

    try {
      await createMatch({
        matchType: createType,
        groupId: createType === "group" ? createGroupId : null,
        stage: createStage.trim() || null,
        label: createLabel.trim() || null,
        roundNumber: createType === "knockout" ? Math.max(1, createRoundNumber) : 1,
        isThirdPlace: createType === "knockout" ? createIsThirdPlace : false,
        teamAId: createTeamAId || null,
        teamBId: createTeamBId || null,
        date: createDate.trim() || null,
        startTime: createStartTime.trim() || null,
        endTime: createEndTime.trim() || null,
        venue: createVenue.trim() || null,
      })
      setShowCreateModal(false)
    } catch (err) {
      setCreateError(extractApiError(err, "Failed to create match"))
    }
  }

  const isCompletedKnockoutDraw = Boolean(
    activeMatch &&
      activeMatch.matchType === "knockout" &&
      draftStatus === "completed" &&
      draftScoreA === draftScoreB,
  )

  async function handleSaveMatchUpdate(e: React.FormEvent) {
    e.preventDefault()
    if (!activeMatch) return
    setModalError(null)

    const cleanScoreA = Math.max(0, Math.round(draftScoreA))
    const cleanScoreB = Math.max(0, Math.round(draftScoreB))

    let resolvedWinnerSlot: "teamA" | "teamB" | null = null
    if (draftStatus === "completed") {
      if (!draftTeamAId || !draftTeamBId) {
        setModalError("Assign both Team A and Team B before marking a match Completed.")
        return
      }
      if (activeMatch.matchType === "knockout") {
        if (cleanScoreA > cleanScoreB) {
          resolvedWinnerSlot = "teamA"
        } else if (cleanScoreB > cleanScoreA) {
          resolvedWinnerSlot = "teamB"
        } else {
          if (!draftWinnerSlot) {
            setModalError(
              "Scores are tied in a knockout match. Select the advancing winner below (e.g. via penalties).",
            )
            return
          }
          resolvedWinnerSlot = draftWinnerSlot
        }
      } else {
        resolvedWinnerSlot =
          cleanScoreA > cleanScoreB
            ? "teamA"
            : cleanScoreB > cleanScoreA
              ? "teamB"
              : null
      }
    }

    const penA =
      draftPenaltyA.trim() !== "" ? Math.max(0, parseInt(draftPenaltyA, 10) || 0) : null
    const penB =
      draftPenaltyB.trim() !== "" ? Math.max(0, parseInt(draftPenaltyB, 10) || 0) : null

    try {
      await updateMatch(activeMatch.matchId, {
        status: draftStatus,
        scoreA: cleanScoreA,
        scoreB: cleanScoreB,
        penaltyScoreA: isCompletedKnockoutDraw ? penA : null,
        penaltyScoreB: isCompletedKnockoutDraw ? penB : null,
        winnerSlot: resolvedWinnerSlot,
        note: draftNote.trim() || null,
        teamAId: draftTeamAId || null,
        teamBId: draftTeamBId || null,
        date: draftDate.trim() || null,
        startTime: draftStartTime.trim() || null,
        endTime: draftEndTime.trim() || null,
        venue: draftVenue.trim(),
      })
      setActiveMatchId(null)
    } catch (err) {
      setModalError(extractApiError(err, "Failed to update match"))
    }
  }

  async function handleDeleteActiveMatch() {
    if (!activeMatch) return
    setModalError(null)
    try {
      await deleteMatch(activeMatch.matchId)
      setActiveMatchId(null)
      setConfirmDeleteMatch(false)
    } catch (err) {
      setModalError(extractApiError(err, "Failed to delete match"))
      setConfirmDeleteMatch(false)
    }
  }

  const selectedDropdown =
    tournamentsList.find((t) => t.id === selectedTournamentId) || tournamentsList[0] || null

  function renderMatchCard(match: FixtureMatchApiItem) {
    const badge = getStatusBadge(match.status)
    const isFinal = match.label === "FINAL" && !match.isThirdPlace
    const aWon = match.status === "completed" && match.winnerSlot === "teamA"
    const bWon = match.status === "completed" && match.winnerSlot === "teamB"
    const hasPenalties =
      match.penaltyScoreA !== null &&
      match.penaltyScoreA !== undefined &&
      match.penaltyScoreB !== null &&
      match.penaltyScoreB !== undefined
    const scheduleText = [
      match.date,
      match.startTime && match.endTime
        ? `${match.startTime}–${match.endTime}`
        : match.startTime,
      match.venue,
    ]
      .filter(Boolean)
      .join(" · ")

    return (
      <button
        key={match.matchId}
        type="button"
        onClick={() => openMatchModal(match)}
        className={`w-full text-left rounded-2xl border p-3.5 space-y-2.5 transition cursor-pointer hover:scale-[1.01] active:scale-[0.99] ${
          match.status === "live"
            ? "border-[#A60E13] bg-gradient-to-b from-[#A60E13]/20 to-[#050507] shadow-lg shadow-[#A60E13]/15"
            : match.status === "cancelled"
              ? "border-[#A60E13]/40 bg-[#120708] opacity-75 hover:opacity-100"
              : match.status === "postponed"
                ? "border-amber-500/40 bg-[#141007] hover:border-amber-400"
                : isFinal
                  ? "border-[#A60E13]/60 bg-gradient-to-b from-[#A60E13]/15 to-[#050507] hover:border-[#A60E13]"
                  : "border-[#1F1F24] bg-[#050507] hover:border-[#A60E13]/70"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-mono text-[10px] font-black uppercase tracking-wider text-[#A60E13] truncate">
              {isFinal ? "🏆 Grand Final" : match.isThirdPlace ? "🥉 3rd Place" : match.label}
            </span>
            <span className="rounded border border-[#1F1F24] bg-[#0D0D10] px-1.5 py-0.5 font-mono text-[9px] uppercase text-[#8E8E93] shrink-0">
              {match.matchType === "group" ? match.groupName || "Group" : "KO"}
            </span>
          </div>

          <span
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[9px] font-bold uppercase shrink-0 ${badge.classes}`}
          >
            {badge.pulse && (
              <span className="h-1.5 w-1.5 rounded-full bg-white animate-ping" />
            )}
            <span>{badge.label}</span>
          </span>
        </div>

        {/* Team A */}
        <div
          className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 ${
            aWon
              ? "border-emerald-500/50 bg-emerald-950/30"
              : "border-[#1F1F24] bg-[#0D0D10]"
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {match.teamA ? (
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-[9px] font-black text-white"
                style={{ backgroundColor: match.teamA.color || "#A60E13" }}
              >
                {match.teamA.code}
              </span>
            ) : (
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-dashed border-[#2E2E35] font-mono text-[9px] text-[#71717A]">
                ?
              </span>
            )}
            <span
              className={`truncate text-xs font-semibold ${
                aWon
                  ? "text-emerald-300 font-bold"
                  : match.teamA
                    ? "text-white"
                    : "text-[#71717A] italic"
              }`}
            >
              {match.teamA?.name || match.placeholderA}
            </span>
            {aWon && <span className="text-[11px] shrink-0">🏆</span>}
          </div>

          <div className="flex items-center gap-1 font-mono px-1">
            <span
              className={`text-sm font-black ${
                aWon ? "text-emerald-400" : "text-white"
              }`}
            >
              {match.scoreA}
            </span>
            {hasPenalties && (
              <span className="text-[10px] text-[#8E8E93]">({match.penaltyScoreA})</span>
            )}
          </div>
        </div>

        {/* Team B */}
        <div
          className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 ${
            bWon
              ? "border-emerald-500/50 bg-emerald-950/30"
              : "border-[#1F1F24] bg-[#0D0D10]"
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {match.teamB ? (
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-[9px] font-black text-white"
                style={{ backgroundColor: match.teamB.color || "#1D4ED8" }}
              >
                {match.teamB.code}
              </span>
            ) : (
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-dashed border-[#2E2E35] font-mono text-[9px] text-[#71717A]">
                ?
              </span>
            )}
            <span
              className={`truncate text-xs font-semibold ${
                bWon
                  ? "text-emerald-300 font-bold"
                  : match.teamB
                    ? "text-white"
                    : "text-[#71717A] italic"
              }`}
            >
              {match.teamB?.name || match.placeholderB}
            </span>
            {bWon && <span className="text-[11px] shrink-0">🏆</span>}
          </div>

          <div className="flex items-center gap-1 font-mono px-1">
            <span
              className={`text-sm font-black ${
                bWon ? "text-emerald-400" : "text-white"
              }`}
            >
              {match.scoreB}
            </span>
            {hasPenalties && (
              <span className="text-[10px] text-[#8E8E93]">({match.penaltyScoreB})</span>
            )}
          </div>
        </div>

        {(scheduleText || match.note) && (
          <div className="pt-1 border-t border-[#1F1F24] flex items-center justify-between gap-2 font-mono text-[10px] text-[#8E8E93]">
            <span className="truncate">{scheduleText || "Schedule TBD"}</span>
            {match.note && (
              <span className="shrink-0 rounded bg-[#A60E13]/15 border border-[#A60E13]/30 px-1.5 py-0.5 text-white">
                {match.note}
              </span>
            )}
          </div>
        )}
      </button>
    )
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* ---------------- 1. HEADER & TOURNAMENT SELECTOR ---------------- */}
      <div className="space-y-4 border-b border-[#1F1F24] pb-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <button
              type="button"
              onClick={onBackToDashboard}
              className="flex items-center gap-1.5 font-mono text-xs text-[#8E8E93] hover:text-[#A60E13] transition cursor-pointer mb-1"
            >
              ← Back to Organizers Dashboard
            </button>
            <span className="font-mono text-xs font-bold uppercase tracking-widest text-[#A60E13]">
              Committee Pitch Tools · Match &amp; Score Control
            </span>
            <h1 className="mt-1 font-sans font-bold text-2xl sm:text-3xl text-white">
              Fixtures Control
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#8E8E93]">
              Create group or knockout fixtures, update ongoing/final scores, and auto-update standings and brackets in real time.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {fixtures?.champion && (
              <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-500/50 bg-emerald-950/30 px-3.5 py-2 shadow-lg">
                <span className="text-xl">🏆</span>
                <div>
                  <span className="block font-mono text-[9px] font-bold uppercase tracking-widest text-emerald-400">
                    Champion
                  </span>
                  <span className="font-sans text-xs font-bold text-white">
                    {fixtures.champion.name}
                  </span>
                </div>
              </div>
            )}

            {selectedDropdown && (
              <button
                type="button"
                disabled={approvedTeams.length === 0}
                title={
                  approvedTeams.length === 0
                    ? "Enroll and approve teams in Manage Teams before creating matches."
                    : "Create a new group or knockout match"
                }
                onClick={openCreateModal}
                className="flex min-h-[42px] items-center gap-2 rounded-xl bg-[#A60E13] px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider text-white hover:bg-[#BF1218] transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shadow-md shadow-[#A60E13]/30"
              >
                <span>+ Create Match</span>
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#A60E13]/60 bg-[#A60E13]/15 px-4 py-3 font-mono text-xs text-[#FF6B70]">
            <span>⚠️ {error}</span>
            <button
              type="button"
              onClick={() => void refresh()}
              className="rounded-lg border border-[#A60E13] px-3 py-1 text-white hover:bg-[#A60E13] transition cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* Tournament Filter Bar */}
        {selectedDropdown && (
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-2xl border border-[#1F1F24] bg-[#0A0A0A] p-3.5 sm:p-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 min-w-0">
              <label
                htmlFor="fixtures-tournament-select"
                className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#8E8E93] shrink-0"
              >
                Select Tournament:
              </label>
              <select
                id="fixtures-tournament-select"
                value={selectedDropdown.id}
                onChange={(e) => {
                  setActiveMatchId(null)
                  onSelectTournament(e.target.value)
                }}
                className="flex-1 max-w-xl rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2 text-xs sm:text-sm font-sans font-semibold text-white focus:border-[#A60E13] focus:outline-none cursor-pointer"
              >
                {tournamentsList.map((t) => (
                  <option key={t.id} value={t.id} className="bg-black text-white">
                    {t.title} ({t.sport} · {t.status.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
              <span className="rounded-lg border border-[#1F1F24] bg-[#000000] px-2.5 py-1 text-white">
                {approvedTeams.length} Approved Teams
              </span>
              <span className="rounded-lg border border-[#1F1F24] bg-[#000000] px-2.5 py-1 text-[#8E8E93]">
                {groups.length} Groups · {allMatches.length} Matches
              </span>
            </div>
          </div>
        )}

        {/* View Mode Tabs */}
        {selectedDropdown && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setViewMode("matches")}
                className={`rounded-xl border px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                  viewMode === "matches"
                    ? "border-[#A60E13] bg-[#A60E13] text-white shadow-md shadow-[#A60E13]/30"
                    : "border-[#1F1F24] bg-[#0A0A0A] text-[#8E8E93] hover:text-white"
                }`}
              >
                ⚽ All Matches ({allMatches.length})
              </button>
              <button
                type="button"
                onClick={() => setViewMode("bracket")}
                className={`rounded-xl border px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                  viewMode === "bracket"
                    ? "border-[#A60E13] bg-[#A60E13] text-white shadow-md shadow-[#A60E13]/30"
                    : "border-[#1F1F24] bg-[#0A0A0A] text-[#8E8E93] hover:text-white"
                }`}
              >
                🏆 Knockout Bracket ({knockoutMatchesCount})
              </button>
            </div>

            {viewMode === "matches" && allMatches.length > 0 && (
              <div className="flex items-center gap-1 rounded-xl border border-[#1F1F24] bg-[#0A0A0A] p-1 font-mono text-[11px]">
                {(
                  [
                    { id: "all", label: `All (${allMatches.length})` },
                    { id: "group", label: `Group (${groupMatchesCount})` },
                    { id: "knockout", label: `Knockout (${knockoutMatchesCount})` },
                  ] as { id: MatchTypeFilter; label: string }[]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTypeFilter(tab.id)}
                    className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${
                      typeFilter === tab.id
                        ? "bg-[#A60E13] text-white font-bold"
                        : "text-[#8E8E93] hover:text-white"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ---------------- 2. MAIN CONTENT ---------------- */}
      {tournamentsListLoading || (loading && !matchesData) ? (
        <div className="rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-12 text-center font-mono text-xs text-[#8E8E93]">
          Loading tournament fixtures &amp; matches...
        </div>
      ) : !selectedDropdown ? (
        <div className="rounded-3xl border border-dashed border-[#1F1F24] bg-[#0A0A0A] p-10 text-center font-mono text-xs text-[#8E8E93]">
          No tournament selected. Create a tournament in Tournaments Studio first.
        </div>
      ) : approvedTeams.length === 0 && allMatches.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#1F1F24] bg-[#0A0A0A] p-10 text-center space-y-3">
          <span className="text-3xl block">👥</span>
          <h3 className="font-sans text-lg font-bold text-white">
            No Approved Teams Enrolled Yet
          </h3>
          <p className="text-xs text-[#8E8E93] max-w-md mx-auto">
            Matches can only be created between teams enrolled and approved for this tournament. Enroll teams first in Manage Teams.
          </p>
          {onOpenManageTeams && (
            <button
              type="button"
              onClick={onOpenManageTeams}
              className="rounded-xl bg-[#A60E13] px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-white hover:bg-[#BF1218] transition cursor-pointer"
            >
              Go to Manage Teams →
            </button>
          )}
        </div>
      ) : viewMode === "matches" ? (
        filteredMatches.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[#1F1F24] bg-[#0A0A0A] p-10 text-center space-y-3">
            <span className="text-3xl block">⚽</span>
            <h3 className="font-sans text-lg font-bold text-white">
              No {typeFilter === "all" ? "" : `${typeFilter} `}matches yet
            </h3>
            <p className="text-xs text-[#8E8E93] max-w-md mx-auto">
              Create group matches or scaffold a knockout bracket in Tournaments Studio to start logging official scores.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={approvedTeams.length === 0}
                onClick={openCreateModal}
                className="rounded-xl bg-[#A60E13] px-4 py-2 font-mono text-xs font-bold uppercase text-white hover:bg-[#BF1218] transition cursor-pointer disabled:opacity-40"
              >
                + Create Match
              </button>
              {onOpenBracketSetup && (
                <button
                  type="button"
                  onClick={onOpenBracketSetup}
                  className="rounded-xl border border-[#1F1F24] bg-[#141418] px-4 py-2 font-mono text-xs font-bold uppercase text-white hover:border-[#A60E13] transition cursor-pointer"
                >
                  Open Knockout Bracket Builder
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredMatches.map((m) => renderMatchCard(m))}
          </div>
        )
      ) : !fixtures || (fixtures.rounds.length === 0 && !fixtures.thirdPlaceMatch) ? (
        <div className="rounded-3xl border border-dashed border-[#1F1F24] bg-[#0A0A0A] p-10 text-center space-y-3">
          <span className="text-3xl block">🏆</span>
          <h3 className="font-sans text-lg font-bold text-white">
            No Knockout Bracket Scaffolded Yet
          </h3>
          <p className="text-xs text-[#8E8E93] max-w-md mx-auto">
            Scaffold a 4-, 8-, or 16-team knockout bracket (with optional Third Place playoff) in Tournaments Studio, or create individual knockout matches.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            {onOpenBracketSetup && (
              <button
                type="button"
                onClick={onOpenBracketSetup}
                className="rounded-xl bg-[#A60E13] px-4 py-2 font-mono text-xs font-bold uppercase text-white hover:bg-[#BF1218] transition cursor-pointer"
              >
                Scaffold Bracket in Studio →
              </button>
            )}
            <button
              type="button"
              disabled={approvedTeams.length === 0}
              onClick={openCreateModal}
              className="rounded-xl border border-[#1F1F24] bg-[#141418] px-4 py-2 font-mono text-xs font-bold uppercase text-white hover:border-white transition cursor-pointer disabled:opacity-40"
            >
              + Create Knockout Match
            </button>
          </div>
        </div>
      ) : (
        <section className="rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-4 sm:p-6 shadow-xl overflow-x-auto space-y-6">
          <div className="flex items-center justify-between border-b border-[#1F1F24] pb-3">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#A60E13]/20 border border-[#A60E13]/40 text-xs">
                🏆
              </span>
              <h2 className="font-sans font-bold text-base sm:text-lg text-white">
                {fixtures.tournamentTitle} — Knockout Bracket
              </h2>
            </div>
            <span className="font-mono text-[11px] text-[#8E8E93]">
              Click any match card to edit scores or advance winners
            </span>
          </div>

          <div className="flex gap-6 min-w-[700px] items-stretch">
            {fixtures.rounds.map((round) => (
              <div key={round.roundNumber} className="flex-1 min-w-[235px] flex flex-col">
                <div className="mb-3 flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#A60E13]">
                    {round.title}
                  </span>
                  <span className="font-mono text-[10px] text-[#71717A]">
                    {round.matches.length}{" "}
                    {round.matches.length === 1 ? "Match" : "Matches"}
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-around gap-4">
                  {round.matches.map((match) => renderMatchCard(match))}
                </div>
              </div>
            ))}
          </div>

          {fixtures.thirdPlaceMatch && (
            <div className="border-t border-[#1F1F24] pt-5">
              <span className="block mb-3 font-mono text-[11px] font-bold uppercase tracking-widest text-amber-300">
                🥉 Third Place Playoff
              </span>
              <div className="max-w-sm">{renderMatchCard(fixtures.thirdPlaceMatch)}</div>
            </div>
          )}
        </section>
      )}

      {/* ---------------- 3. CREATE MATCH MODAL ---------------- */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setShowCreateModal(false)}
        >
          <form
            onSubmit={handleCreateMatchSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#1F1F24] pb-3">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#A60E13]">
                  New Fixture
                </span>
                <h3 className="font-sans text-lg font-bold text-white">Create Match</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#1F1F24] bg-[#000000] text-[#8E8E93] hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            {createError && (
              <div className="rounded-xl border border-[#A60E13]/60 bg-[#A60E13]/15 px-3.5 py-2.5 font-mono text-xs text-[#FF6B70]">
                ⚠️ {createError}
              </div>
            )}

            {/* Match Type Switcher */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setCreateType("group")
                  setCreateTeamAId("")
                  setCreateTeamBId("")
                }}
                className={`rounded-xl border py-2 font-mono text-xs font-bold uppercase transition cursor-pointer ${
                  createType === "group"
                    ? "border-[#A60E13] bg-[#A60E13] text-white"
                    : "border-[#1F1F24] bg-[#000000] text-[#8E8E93] hover:text-white"
                }`}
              >
                📊 Group Match
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreateType("knockout")
                  setCreateTeamAId("")
                  setCreateTeamBId("")
                }}
                className={`rounded-xl border py-2 font-mono text-xs font-bold uppercase transition cursor-pointer ${
                  createType === "knockout"
                    ? "border-[#A60E13] bg-[#A60E13] text-white"
                    : "border-[#1F1F24] bg-[#000000] text-[#8E8E93] hover:text-white"
                }`}
              >
                🏆 Knockout Match
              </button>
            </div>

            {createType === "group" ? (
              groups.length === 0 ? (
                <div className="rounded-xl border border-amber-500/40 bg-amber-950/20 p-3 font-mono text-xs text-amber-200">
                  No groups exist yet for this tournament. Create a group first under Tournaments Studio → Groups &amp; Standings.
                </div>
              ) : (
                <div>
                  <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                    Group *
                  </label>
                  <select
                    value={createGroupId}
                    onChange={(e) => {
                      setCreateGroupId(e.target.value)
                      setCreateTeamAId("")
                      setCreateTeamBId("")
                    }}
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3 py-2.5 text-sm text-white focus:border-[#A60E13] focus:outline-none"
                  >
                    {groups.map((g) => (
                      <option key={g.id} value={g.id} className="bg-black text-white">
                        {g.name} ({g.teamIds.length} teams)
                      </option>
                    ))}
                  </select>
                </div>
              )
            ) : (
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                    Stage Name
                  </label>
                  <input
                    type="text"
                    value={createStage}
                    onChange={(e) => setCreateStage(e.target.value)}
                    placeholder="e.g. Quarter-Finals"
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3 py-2 text-sm text-white focus:border-[#A60E13] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                    Round #
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={createRoundNumber}
                    onChange={(e) => setCreateRoundNumber(Math.max(1, parseInt(e.target.value, 10) || 1))}
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3 py-2 text-sm text-white focus:border-[#A60E13] focus:outline-none"
                  />
                </div>
                <label className="col-span-2 flex items-center gap-2 rounded-xl border border-[#1F1F24] bg-[#000000] px-3 py-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createIsThirdPlace}
                    onChange={(e) => setCreateIsThirdPlace(e.target.checked)}
                    className="h-4 w-4 accent-[#A60E13]"
                  />
                  <span className="font-mono text-xs text-white">
                    Mark as Third Place Playoff match
                  </span>
                </label>
              </div>
            )}

            {/* Team Selectors (Strictly Approved Enrolled Teams) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                  Team A {createType === "group" ? "*" : "(Optional / TBD)"}
                </label>
                <select
                  value={createTeamAId}
                  onChange={(e) => setCreateTeamAId(e.target.value)}
                  className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3 py-2 text-sm text-white focus:border-[#A60E13] focus:outline-none"
                >
                  <option value="" className="bg-black text-white">
                    {createType === "group" ? "Select Team A..." : "TBD"}
                  </option>
                  {createEligibleTeams.map((t) => (
                    <option key={t.id} value={t.id} className="bg-black text-white">
                      {t.name} ({t.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                  Team B {createType === "group" ? "*" : "(Optional / TBD)"}
                </label>
                <select
                  value={createTeamBId}
                  onChange={(e) => setCreateTeamBId(e.target.value)}
                  className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3 py-2 text-sm text-white focus:border-[#A60E13] focus:outline-none"
                >
                  <option value="" className="bg-black text-white">
                    {createType === "group" ? "Select Team B..." : "TBD"}
                  </option>
                  {createEligibleTeams.map((t) => (
                    <option key={t.id} value={t.id} className="bg-black text-white">
                      {t.name} ({t.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Optional Label & Schedule */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                  Short Label (Optional)
                </label>
                <input
                  type="text"
                  value={createLabel}
                  onChange={(e) => setCreateLabel(e.target.value)}
                  placeholder="e.g. GA M1 or QF 1"
                  className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3 py-2 text-sm text-white focus:border-[#A60E13] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                  Venue / Pitch (Optional)
                </label>
                <input
                  type="text"
                  value={createVenue}
                  onChange={(e) => setCreateVenue(e.target.value)}
                  placeholder="Default tournament venue"
                  className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3 py-2 text-sm text-white focus:border-[#A60E13] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                  Date
                </label>
                <input
                  type="date"
                  value={createDate}
                  onChange={(e) => setCreateDate(e.target.value)}
                  className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3 py-2 text-sm text-white [color-scheme:dark] focus:border-[#A60E13] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                    Start
                  </label>
                  <input
                    type="time"
                    value={createStartTime}
                    onChange={(e) => setCreateStartTime(e.target.value)}
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-2.5 py-2 text-sm text-white [color-scheme:dark] focus:border-[#A60E13] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                    End
                  </label>
                  <input
                    type="time"
                    value={createEndTime}
                    onChange={(e) => setCreateEndTime(e.target.value)}
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-2.5 py-2 text-sm text-white [color-scheme:dark] focus:border-[#A60E13] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#1F1F24]">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-xl border border-[#1F1F24] bg-[#141418] px-4 py-2 font-mono text-xs text-[#8E8E93] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isUpdating || (createType === "group" && groups.length === 0)}
                className="rounded-xl bg-[#A60E13] px-5 py-2 font-mono text-xs font-bold uppercase text-white hover:bg-[#BF1218] transition cursor-pointer disabled:opacity-40"
              >
                {isUpdating ? "Creating..." : "Create Match"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ---------------- 4. UNIFIED MATCH EDITOR MODAL ---------------- */}
      {activeMatch && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setActiveMatchId(null)}
        >
          <form
            onSubmit={handleSaveMatchUpdate}
            className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#1F1F24] pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-[#A60E13]/20 border border-[#A60E13]/40 px-2 py-0.5 font-mono text-[10px] font-black uppercase text-[#A60E13]">
                    {activeMatch.label}
                  </span>
                  <span className="font-mono text-[10px] uppercase text-[#8E8E93]">
                    {activeMatch.matchType === "group"
                      ? `Group · ${activeMatch.groupName || activeMatch.stage}`
                      : activeMatch.stage}
                  </span>
                </div>
                <h3 className="mt-1.5 font-sans font-bold text-lg text-white">
                  {activeMatch.teamA?.name || activeMatch.placeholderA}{" "}
                  <span className="text-[#A60E13] font-mono text-xs px-1">VS</span>{" "}
                  {activeMatch.teamB?.name || activeMatch.placeholderB}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setActiveMatchId(null)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#1F1F24] bg-[#000000] text-[#8E8E93] hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            {modalError && (
              <div className="rounded-xl border border-[#A60E13]/60 bg-[#A60E13]/15 px-4 py-3 font-mono text-xs text-[#FF6B70]">
                ⚠️ {modalError}
              </div>
            )}

            {/* 1. Status Selector */}
            <div className="space-y-2">
              <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-[#8E8E93]">
                1. Match Status
              </span>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                {(
                  [
                    { id: "scheduled", label: "Upcoming" },
                    { id: "live", label: "Ongoing" },
                    { id: "completed", label: "Completed" },
                    { id: "postponed", label: "Postponed" },
                    { id: "cancelled", label: "Cancelled" },
                  ] as { id: FixtureMatchStatus; label: string }[]
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setDraftStatus(st.id)
                      setModalError(null)
                    }}
                    className={`rounded-xl border py-2 font-mono text-[11px] font-bold transition cursor-pointer ${
                      draftStatus === st.id
                        ? st.id === "live"
                          ? "border-[#A60E13] bg-[#A60E13] text-white"
                          : st.id === "completed"
                            ? "border-emerald-500 bg-emerald-600 text-white"
                            : "border-white bg-white/15 text-white"
                        : "border-[#1F1F24] bg-[#000000] text-[#8E8E93] hover:text-white"
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Score Controls */}
            <div className="space-y-2.5">
              <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-[#8E8E93]">
                2. Scoreboard
              </span>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-[#1F1F24] bg-[#000000] p-3.5 text-center space-y-2.5">
                  <p className="truncate font-sans text-xs font-bold text-white">
                    {editEligibleTeams.find((t) => t.id === draftTeamAId)?.name ||
                      activeMatch.teamA?.name ||
                      activeMatch.placeholderA}
                  </p>
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDraftScoreA((s) => Math.max(0, s - 1))}
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#1F1F24] bg-[#141417] font-mono text-base font-bold text-white hover:border-[#A60E13] cursor-pointer"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      min="0"
                      value={draftScoreA}
                      onChange={(e) =>
                        setDraftScoreA(Math.max(0, parseInt(e.target.value, 10) || 0))
                      }
                      className="w-16 rounded-xl border border-[#1F1F24] bg-[#0A0A0A] py-1.5 text-center font-mono text-xl font-black text-white focus:border-[#A60E13] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setDraftScoreA((s) => s + 1)}
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#1F1F24] bg-[#141417] font-mono text-base font-bold text-white hover:border-[#A60E13] cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#1F1F24] bg-[#000000] p-3.5 text-center space-y-2.5">
                  <p className="truncate font-sans text-xs font-bold text-white">
                    {editEligibleTeams.find((t) => t.id === draftTeamBId)?.name ||
                      activeMatch.teamB?.name ||
                      activeMatch.placeholderB}
                  </p>
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDraftScoreB((s) => Math.max(0, s - 1))}
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#1F1F24] bg-[#141417] font-mono text-base font-bold text-white hover:border-[#A60E13] cursor-pointer"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      min="0"
                      value={draftScoreB}
                      onChange={(e) =>
                        setDraftScoreB(Math.max(0, parseInt(e.target.value, 10) || 0))
                      }
                      className="w-16 rounded-xl border border-[#1F1F24] bg-[#0A0A0A] py-1.5 text-center font-mono text-xl font-black text-white focus:border-[#A60E13] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setDraftScoreB((s) => s + 1)}
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#1F1F24] bg-[#141417] font-mono text-base font-bold text-white hover:border-[#A60E13] cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* 2B. Drawn Knockout Tiebreaker Selector (Required when knockout & tied & completed) */}
            {isCompletedKnockoutDraw && (
              <div className="rounded-2xl border border-amber-500/50 bg-amber-950/20 p-4 space-y-3">
                <div>
                  <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-amber-300 block">
                    Drawn Knockout Tiebreaker (Required)
                  </span>
                  <p className="text-xs text-amber-100/80 mt-0.5">
                    Select which team advances (e.g., via Penalties or Shootout) and optionally enter the penalty score.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setDraftWinnerSlot("teamA")}
                    className={`rounded-xl border px-3 py-2.5 font-mono text-xs font-bold transition cursor-pointer ${
                      draftWinnerSlot === "teamA"
                        ? "border-emerald-400 bg-emerald-600 text-white"
                        : "border-[#1F1F24] bg-[#000000] text-white hover:border-emerald-500"
                    }`}
                  >
                    🏆 {activeMatch.teamA?.name || "Team A"} Advances
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraftWinnerSlot("teamB")}
                    className={`rounded-xl border px-3 py-2.5 font-mono text-xs font-bold transition cursor-pointer ${
                      draftWinnerSlot === "teamB"
                        ? "border-emerald-400 bg-emerald-600 text-white"
                        : "border-[#1F1F24] bg-[#000000] text-white hover:border-emerald-500"
                    }`}
                  >
                    🏆 {activeMatch.teamB?.name || "Team B"} Advances
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                      Penalty Score A (Optional)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={draftPenaltyA}
                      onChange={(e) => setDraftPenaltyA(e.target.value)}
                      placeholder="e.g. 4"
                      className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3 py-2 text-sm text-white focus:border-[#A60E13] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                      Penalty Score B (Optional)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={draftPenaltyB}
                      onChange={(e) => setDraftPenaltyB(e.target.value)}
                      placeholder="e.g. 3"
                      className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3 py-2 text-sm text-white focus:border-[#A60E13] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 3. Organizer Note & Optional Teams / Schedule */}
            <div className="space-y-3 pt-2 border-t border-[#1F1F24] text-xs">
              <div>
                <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                  Short Status Note (Shown Publicly — Optional)
                </label>
                <input
                  type="text"
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  placeholder="e.g. HT, Penalties 4–3, Walkover, Delayed 15m..."
                  className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2 text-xs text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                />
              </div>

              {/* Assign/Update Teams (when match is not already locked as completed) */}
              {activeMatch.status !== "completed" && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                      Team A (Approved Only)
                    </label>
                    <select
                      value={draftTeamAId}
                      onChange={(e) => setDraftTeamAId(e.target.value)}
                      className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-2.5 py-2 text-xs text-white focus:border-[#A60E13] focus:outline-none"
                    >
                      <option value="" className="bg-black text-white">
                        TBD
                      </option>
                      {editEligibleTeams.map((t) => (
                        <option key={t.id} value={t.id} className="bg-black text-white">
                          {t.name} ({t.code})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                      Team B (Approved Only)
                    </label>
                    <select
                      value={draftTeamBId}
                      onChange={(e) => setDraftTeamBId(e.target.value)}
                      className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-2.5 py-2 text-xs text-white focus:border-[#A60E13] focus:outline-none"
                    >
                      <option value="" className="bg-black text-white">
                        TBD
                      </option>
                      {editEligibleTeams.map((t) => (
                        <option key={t.id} value={t.id} className="bg-black text-white">
                          {t.name} ({t.code})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* Schedule & Venue */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    value={draftDate}
                    onChange={(e) => setDraftDate(e.target.value)}
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-2 py-1.5 text-xs text-white [color-scheme:dark] focus:border-[#A60E13] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                    Start
                  </label>
                  <input
                    type="time"
                    value={draftStartTime}
                    onChange={(e) => setDraftStartTime(e.target.value)}
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-2 py-1.5 text-xs text-white [color-scheme:dark] focus:border-[#A60E13] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                    End
                  </label>
                  <input
                    type="time"
                    value={draftEndTime}
                    onChange={(e) => setDraftEndTime(e.target.value)}
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-2 py-1.5 text-xs text-white [color-scheme:dark] focus:border-[#A60E13] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                    Venue
                  </label>
                  <input
                    type="text"
                    value={draftVenue}
                    onChange={(e) => setDraftVenue(e.target.value)}
                    placeholder="Pitch / Field"
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-2.5 py-1.5 text-xs text-white focus:border-[#A60E13] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Footer Actions: Save & Delete */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#1F1F24]">
              {confirmDeleteMatch ? (
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] text-[#FF8A8E]">Delete match?</span>
                  <button
                    type="button"
                    disabled={isUpdating}
                    onClick={() => void handleDeleteActiveMatch()}
                    className="rounded-lg bg-[#A60E13] px-2.5 py-1 font-mono text-[10px] font-bold text-white cursor-pointer"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteMatch(false)}
                    className="rounded-lg border border-[#1F1F24] px-2.5 py-1 font-mono text-[10px] text-[#8E8E93] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteMatch(true)}
                  className="rounded-xl border border-[#1F1F24] bg-[#141418] px-3.5 py-2 font-mono text-xs text-[#8E8E93] hover:border-[#A60E13] hover:text-[#FF6B70] transition cursor-pointer"
                >
                  Delete Match
                </button>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveMatchId(null)}
                  className="rounded-xl border border-[#1F1F24] bg-[#141418] px-4 py-2 font-mono text-xs text-[#8E8E93] hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUpdating}
                  className="rounded-xl bg-[#A60E13] px-5 py-2 font-mono text-xs font-bold uppercase tracking-wider text-white hover:bg-[#BF1218] transition cursor-pointer disabled:opacity-50"
                >
                  {isUpdating ? "Saving..." : "Save Match"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
