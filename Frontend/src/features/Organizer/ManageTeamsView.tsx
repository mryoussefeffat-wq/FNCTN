import { useState, useMemo } from "react"
import type {
  CommitteeTournament,
  OrganizerManagedTeam,
  TournamentTeamSlot,
  UniversityPlayerCandidate,
} from "../../types/organizer"
import { ORGANIZER_UNIVERSITIES } from "./mockData"
import { STANDARD_ATHLETE_AVATAR } from "../../utils/constants"

type ManageTeamsSection = "teams" | "enrollment"

interface ManageTeamsViewProps {
  teams: OrganizerManagedTeam[]
  players: UniversityPlayerCandidate[]
  tournaments: CommitteeTournament[]
  onCreateTeam: (newTeam: OrganizerManagedTeam) => void
  onUpdateTeam: (updatedTeam: OrganizerManagedTeam) => void
  onDeleteTeam: (teamId: string) => void
  onUpdateTournament: (updatedTournament: CommitteeTournament) => void
  onBackToDashboard: () => void
}

const TEAM_COLORS = [
  { label: "Crimson", hex: "#A60E13" },
  { label: "Royal Blue", hex: "#1D4ED8" },
  { label: "Amber Gold", hex: "#D97706" },
  { label: "Emerald", hex: "#059669" },
  { label: "Sky", hex: "#0284C7" },
  { label: "Violet", hex: "#7C3AED" },
  { label: "Rose", hex: "#DB2777" },
  { label: "Orange", hex: "#EA580C" },
]

function suggestCode(name: string, university: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length >= 2) {
    return (words[0][0] + words[1][0] + (words[2]?.[0] || words[1][1] || "X")).toUpperCase().slice(0, 3)
  }
  if (name.trim().length >= 3) {
    return name.trim().slice(0, 3).toUpperCase()
  }
  const parenMatch = university.match(/\(([^)]+)\)/)
  if (parenMatch) return parenMatch[1].slice(0, 3).toUpperCase()
  return university.slice(0, 3).toUpperCase()
}

export default function ManageTeamsView({
  teams,
  players,
  tournaments,
  onCreateTeam,
  onUpdateTeam,
  onDeleteTeam,
  onUpdateTournament,
  onBackToDashboard,
}: ManageTeamsViewProps) {
  const [activeSection, setActiveSection] = useState<ManageTeamsSection>("teams")
  const [universityFilter, setUniversityFilter] = useState<string>("ALL")
  const [teamSearch, setTeamSearch] = useState("")
  const [selectedTeamId, setSelectedTeamId] = useState<string>(teams[0]?.id || "")

  // Enrollment section state
  const [selectedEnrollTournamentId, setSelectedEnrollTournamentId] = useState<string>(
    tournaments[0]?.id || "",
  )
  const [enrollUniFilter, setEnrollUniFilter] = useState<string>("ALL")
  const [enrollSearch, setEnrollSearch] = useState("")

  // Player picker state (strictly scoped to selected team's university)
  const [playerSearch, setPlayerSearch] = useState("")
  const [selectedCandidateIds, setSelectedCandidateIds] = useState<string[]>([])

  // Create Team Modal state
  const [createModalOpen, setCreateModalOpen] = useState(false)
  const [newTeamUniversity, setNewTeamUniversity] = useState(ORGANIZER_UNIVERSITIES[0])
  const [newTeamName, setNewTeamName] = useState("")
  const [newTeamSport, setNewTeamSport] = useState<"Football" | "Basketball" | "Padel" | "Track & Field">("Football")
  const [newTeamCode, setNewTeamCode] = useState("")
  const [newTeamColor, setNewTeamColor] = useState(TEAM_COLORS[0].hex)
  const [toastMessage, setToastMessage] = useState<string | null>(null)

  function showToast(msg: string) {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(null), 3000)
  }

  const playerMap = useMemo(() => {
    const map = new Map<string, UniversityPlayerCandidate>()
    for (const p of players) map.set(p.id, p)
    return map
  }, [players])

  // Filtered teams list
  const filteredTeams = useMemo(() => {
    const q = teamSearch.trim().toLowerCase()
    return teams.filter((t) => {
      if (universityFilter !== "ALL" && t.university !== universityFilter) return false
      if (q && !t.name.toLowerCase().includes(q) && !t.code.toLowerCase().includes(q) && !t.university.toLowerCase().includes(q)) {
        return false
      }
      return true
    })
  }, [teams, universityFilter, teamSearch])

  const selectedTeam = useMemo(
    () => teams.find((t) => t.id === selectedTeamId) || filteredTeams[0] || teams[0] || null,
    [teams, selectedTeamId, filteredTeams],
  )

  // Roster players currently in selectedTeam
  const currentRosterPlayers = useMemo(() => {
    if (!selectedTeam) return []
    return selectedTeam.playerIds
      .map((id) => playerMap.get(id))
      .filter((p): p is UniversityPlayerCandidate => Boolean(p))
  }, [selectedTeam, playerMap])

  // Same-university player candidates (ONLY players from selectedTeam.university)
  const sameUniversityCandidates = useMemo(() => {
    if (!selectedTeam) return []
    const q = playerSearch.trim().toLowerCase()
    return players.filter((p) => {
      if (p.university !== selectedTeam.university) return false
      if (!q) return true
      return (
        p.name.toLowerCase().includes(q) ||
        p.position.toLowerCase().includes(q) ||
        p.faculty.toLowerCase().includes(q) ||
        p.studentAcademicId.toLowerCase().includes(q)
      )
    })
  }, [selectedTeam, players, playerSearch])

  // Track other teams a player belongs to
  const playerTeamNamesMap = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const t of teams) {
      for (const pid of t.playerIds) {
        const list = map.get(pid) || []
        list.push(t.name)
        map.set(pid, list)
      }
    }
    return map
  }, [teams])

  function handleSelectTeam(teamId: string) {
    setSelectedTeamId(teamId)
    setSelectedCandidateIds([])
    setPlayerSearch("")
  }

  function handleToggleCandidate(playerId: string) {
    setSelectedCandidateIds((prev) =>
      prev.includes(playerId) ? prev.filter((id) => id !== playerId) : [...prev, playerId],
    )
  }

  function handleAddPlayersToTeam(playerIdsToAdd: string[]) {
    if (!selectedTeam || playerIdsToAdd.length === 0) return

    // Double-check same-university invariant
    const validIds = playerIdsToAdd.filter((pid) => {
      const p = playerMap.get(pid)
      return p && p.university === selectedTeam.university && !selectedTeam.playerIds.includes(pid)
    })

    if (validIds.length === 0) return

    const nextPlayerIds = [...selectedTeam.playerIds, ...validIds]
    onUpdateTeam({
      ...selectedTeam,
      playerIds: nextPlayerIds,
      captainPlayerId: selectedTeam.captainPlayerId || nextPlayerIds[0],
    })
    setSelectedCandidateIds((prev) => prev.filter((id) => !validIds.includes(id)))
    showToast(`Added ${validIds.length} player${validIds.length > 1 ? "s" : ""} to ${selectedTeam.name}`)
  }

  function handleRemovePlayerFromTeam(playerId: string) {
    if (!selectedTeam) return
    const nextPlayerIds = selectedTeam.playerIds.filter((id) => id !== playerId)
    onUpdateTeam({
      ...selectedTeam,
      playerIds: nextPlayerIds,
      captainPlayerId:
        selectedTeam.captainPlayerId === playerId ? nextPlayerIds[0] : selectedTeam.captainPlayerId,
    })
  }

  function handleSetCaptain(playerId: string) {
    if (!selectedTeam) return
    onUpdateTeam({
      ...selectedTeam,
      captainPlayerId: playerId,
    })
  }

  function handleCreateTeamSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!newTeamName.trim()) return

    const code = (newTeamCode.trim() || suggestCode(newTeamName, newTeamUniversity))
      .toUpperCase()
      .slice(0, 4)

    const created: OrganizerManagedTeam = {
      id: `org-tm-${Date.now()}`,
      name: newTeamName.trim(),
      code,
      university: newTeamUniversity,
      sport: newTeamSport,
      color: newTeamColor,
      createdAt: new Date().toISOString().split("T")[0],
      playerIds: [],
    }

    onCreateTeam(created)
    setSelectedTeamId(created.id)
    setSelectedCandidateIds([])
    setPlayerSearch("")
    setCreateModalOpen(false)
    setNewTeamName("")
    setNewTeamCode("")
    showToast(`Created team "${created.name}" for ${created.university}`)
  }

  const availableUnassignedCount = sameUniversityCandidates.filter(
    (p) => !selectedTeam?.playerIds.includes(p.id),
  ).length

  // Enrollment section derived state
  const selectedEnrollTournament = useMemo(
    () =>
      tournaments.find((t) => t.id === selectedEnrollTournamentId) || tournaments[0] || null,
    [tournaments, selectedEnrollTournamentId],
  )

  const enrolledSlots: TournamentTeamSlot[] = useMemo(
    () => selectedEnrollTournament?.assignedTeams ?? [],
    [selectedEnrollTournament],
  )

  const enrolledTeamLookup = useMemo(() => {
    const ids = new Set<string>()
    const names = new Set<string>()
    for (const slot of enrolledSlots) {
      ids.add(slot.id)
      names.add(slot.name.trim().toLowerCase())
    }
    return { ids, names }
  }, [enrolledSlots])

  const filteredEnrollCandidates = useMemo(() => {
    const q = enrollSearch.trim().toLowerCase()
    return teams.filter((t) => {
      if (enrollUniFilter !== "ALL" && t.university !== enrollUniFilter) return false
      if (
        q &&
        !t.name.toLowerCase().includes(q) &&
        !t.university.toLowerCase().includes(q) &&
        !t.code.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
  }, [teams, enrollUniFilter, enrollSearch])

  function handleEnrollTeam(team: OrganizerManagedTeam) {
    if (!selectedEnrollTournament) return
    const alreadyEnrolled =
      enrolledTeamLookup.ids.has(team.id) ||
      enrolledTeamLookup.names.has(team.name.trim().toLowerCase())
    if (alreadyEnrolled) return

    if (enrolledSlots.length >= selectedEnrollTournament.maxTeams) {
      showToast(`Tournament is full (${selectedEnrollTournament.maxTeams}/${selectedEnrollTournament.maxTeams} teams)`)
      return
    }

    const newSlot: TournamentTeamSlot = {
      id: team.id,
      name: team.name,
      university: team.university,
      code: team.code,
      color: team.color,
      status: "verified",
    }

    const nextAssigned = [...enrolledSlots, newSlot]
    onUpdateTournament({
      ...selectedEnrollTournament,
      assignedTeams: nextAssigned,
      enrolledTeamsCount: nextAssigned.length,
    })
    showToast(`Enrolled "${team.name}" in ${selectedEnrollTournament.title}`)
  }

  function handleUnenrollTeam(slotId: string, slotName: string) {
    if (!selectedEnrollTournament) return
    const nextAssigned = enrolledSlots.filter((s) => s.id !== slotId)
    onUpdateTournament({
      ...selectedEnrollTournament,
      assignedTeams: nextAssigned,
      enrolledTeamsCount: nextAssigned.length,
      bracketMatches: selectedEnrollTournament.bracketMatches?.map((m) => ({
        ...m,
        teamAId: m.teamAId === slotId ? null : m.teamAId,
        teamBId: m.teamBId === slotId ? null : m.teamBId,
      })),
    })
    showToast(`Removed "${slotName}" from ${selectedEnrollTournament.title}`)
  }

  return (
    <div className="space-y-6 sm:space-y-7 max-w-7xl mx-auto">
      {/* ---------------- 1. HEADER & CREATE TEAM CTA ---------------- */}
      <div className="space-y-4 border-b border-[#1F1F24] pb-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <button
              type="button"
              onClick={onBackToDashboard}
              className="flex items-center gap-1.5 font-mono text-xs text-[#8E8E93] hover:text-[#A60E13] transition cursor-pointer mb-1"
            >
              ← Back to Organizers Dashboard
            </button>
            <span className="font-mono text-xs font-bold uppercase tracking-widest text-[#A60E13]">
              Committee Pitch Tools · University Squads
            </span>
            <h1 className="mt-1 font-sans font-bold text-2xl sm:text-3xl text-white">
              Manage Teams
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#8E8E93]">
              Create official university teams, assign eligible athletes from the same university, and enroll squads into tournaments.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {toastMessage && (
              <div className="rounded-xl border border-emerald-500/50 bg-emerald-950/40 px-3.5 py-2 font-mono text-xs text-emerald-400">
                ✓ {toastMessage}
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                if (universityFilter !== "ALL") {
                  setNewTeamUniversity(universityFilter)
                }
                setCreateModalOpen(true)
              }}
              className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#A60E13] px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-white hover:bg-[#BF1218] transition cursor-pointer active:scale-95 shadow-md shadow-[#A60E13]/30 shrink-0"
            >
              <span>+ Create University Team</span>
            </button>
          </div>
        </div>

        {/* Section Switcher: Teams & Rosters vs Enrollment */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => setActiveSection("teams")}
            className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 font-mono text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
              activeSection === "teams"
                ? "border-[#A60E13] bg-[#A60E13] text-white shadow-md shadow-[#A60E13]/30"
                : "border-[#1F1F24] bg-[#0A0A0A] text-[#8E8E93] hover:border-white/30 hover:text-white"
            }`}
          >
            <span>🛡️</span>
            <span>Teams &amp; Rosters</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection("enrollment")}
            className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 font-mono text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
              activeSection === "enrollment"
                ? "border-[#A60E13] bg-[#A60E13] text-white shadow-md shadow-[#A60E13]/30"
                : "border-[#1F1F24] bg-[#0A0A0A] text-[#8E8E93] hover:border-white/30 hover:text-white"
            }`}
          >
            <span>📝</span>
            <span>Enrollment</span>
          </button>
        </div>
      </div>

      {/* ---------------- SECTION B: TOURNAMENT ENROLLMENT ---------------- */}
      {activeSection === "enrollment" && (
        <div className="space-y-5">
          {/* Tournament Selector Bar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-2xl border border-[#1F1F24] bg-[#0A0A0A] p-4 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 min-w-0">
              <label
                htmlFor="enroll-tournament-select"
                className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#8E8E93] shrink-0"
              >
                Select Tournament:
              </label>
              <select
                id="enroll-tournament-select"
                value={selectedEnrollTournament?.id || ""}
                onChange={(e) => setSelectedEnrollTournamentId(e.target.value)}
                className="flex-1 max-w-xl rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2 text-xs sm:text-sm font-sans font-semibold text-white focus:border-[#A60E13] focus:outline-none cursor-pointer"
              >
                {tournaments.map((t) => (
                  <option key={t.id} value={t.id} className="bg-black text-white">
                    {t.title} ({t.sport} · {t.status.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>

            {selectedEnrollTournament && (
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                <span className="rounded-lg border border-[#1F1F24] bg-[#000000] px-2.5 py-1 text-white">
                  {selectedEnrollTournament.sport}
                </span>
                <span
                  className={`rounded-lg border px-2.5 py-1 font-bold ${
                    enrolledSlots.length >= selectedEnrollTournament.maxTeams
                      ? "border-amber-500/40 bg-amber-950/30 text-amber-400"
                      : "border-emerald-500/40 bg-emerald-950/30 text-emerald-400"
                  }`}
                >
                  {enrolledSlots.length} / {selectedEnrollTournament.maxTeams} Enrolled
                </span>
              </div>
            )}
          </div>

          {!selectedEnrollTournament ? (
            <div className="rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-10 text-center">
              <p className="font-mono text-xs text-[#8E8E93]">
                No tournaments available. Create a tournament from the Organizers Dashboard first.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* LEFT: AVAILABLE TEAMS TO ENROLL */}
              <section className="lg:col-span-7 rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-5 sm:p-6 shadow-xl space-y-4">
                <div className="border-b border-[#1F1F24] pb-3">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#A60E13]">
                    Available University Squads
                  </span>
                  <h2 className="mt-0.5 font-sans font-bold text-lg text-white">
                    Enroll Teams into {selectedEnrollTournament.title}
                  </h2>
                </div>

                {/* Filters */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    value={enrollUniFilter}
                    onChange={(e) => setEnrollUniFilter(e.target.value)}
                    className="rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2 text-xs text-white focus:border-[#A60E13] focus:outline-none cursor-pointer"
                  >
                    <option value="ALL" className="bg-black text-white">
                      All Universities
                    </option>
                    {ORGANIZER_UNIVERSITIES.map((uni) => (
                      <option key={uni} value={uni} className="bg-black text-white">
                        {uni}
                      </option>
                    ))}
                  </select>

                  <input
                    type="text"
                    value={enrollSearch}
                    onChange={(e) => setEnrollSearch(e.target.value)}
                    placeholder="Search team name or university..."
                    className="rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2 text-xs text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                  />
                </div>

                {/* Teams List */}
                <div className="space-y-2.5 max-h-[500px] overflow-y-auto pr-1">
                  {filteredEnrollCandidates.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[#1F1F24] bg-[#000000] p-6 text-center">
                      <p className="font-mono text-xs text-[#8E8E93]">
                        No university teams match your filter.
                      </p>
                    </div>
                  ) : (
                    filteredEnrollCandidates.map((team) => {
                      const isEnrolled =
                        enrolledTeamLookup.ids.has(team.id) ||
                        enrolledTeamLookup.names.has(team.name.trim().toLowerCase())
                      const isFull = enrolledSlots.length >= selectedEnrollTournament.maxTeams

                      return (
                        <div
                          key={team.id}
                          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border p-3.5 transition ${
                            isEnrolled
                              ? "border-[#1F1F24] bg-[#050507] opacity-65"
                              : "border-[#1F1F24] bg-[#111114] hover:border-white/25"
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-mono text-xs font-black text-white shadow-sm"
                              style={{ backgroundColor: team.color || "#A60E13" }}
                            >
                              {team.code}
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-sans text-sm font-bold text-white truncate">
                                  {team.name}
                                </p>
                                <span className="rounded bg-[#1C1C1E] px-1.5 py-0.5 font-mono text-[9px] text-white/80">
                                  {team.sport}
                                </span>
                              </div>
                              <p className="font-mono text-[10px] text-[#8E8E93] truncate">
                                🏛️ {team.university} · {team.playerIds.length} Player
                                {team.playerIds.length !== 1 ? "s" : ""}
                              </p>
                            </div>
                          </div>

                          <div className="shrink-0 self-end sm:self-center">
                            {isEnrolled ? (
                              <span className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-3 py-1.5 font-mono text-[11px] font-bold text-emerald-400">
                                ✓ Enrolled
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={isFull}
                                onClick={() => handleEnrollTeam(team)}
                                className="rounded-xl bg-[#A60E13] px-4 py-1.5 font-mono text-[11px] font-bold uppercase text-white hover:bg-[#BF1218] transition cursor-pointer active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                + Enroll Team
                              </button>
                            )}
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>
              </section>

              {/* RIGHT: CURRENTLY ENROLLED TEAMS IN THIS TOURNAMENT */}
              <aside className="lg:col-span-5 rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-5 sm:p-6 shadow-xl space-y-4">
                <div className="flex items-center justify-between border-b border-[#1F1F24] pb-3">
                  <div>
                    <h3 className="font-sans font-bold text-base text-white">
                      Enrolled Teams
                    </h3>
                    <p className="font-mono text-[10px] text-[#8E8E93] mt-0.5">
                      Synced directly with Tournaments Studio &amp; Fixtures
                    </p>
                  </div>
                  <span className="rounded-lg border border-[#1F1F24] bg-[#000000] px-2.5 py-1 font-mono text-xs font-bold text-white">
                    {enrolledSlots.length} / {selectedEnrollTournament.maxTeams}
                  </span>
                </div>

                <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
                  {enrolledSlots.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[#1F1F24] bg-[#000000] p-6 text-center">
                      <p className="font-mono text-xs text-[#8E8E93]">
                        No teams enrolled in this tournament yet.
                      </p>
                    </div>
                  ) : (
                    enrolledSlots.map((slot, index) => (
                      <div
                        key={slot.id}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-[#1F1F24] bg-[#050507] p-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono text-[10px] text-[#71717A] w-5 text-center">
                            #{index + 1}
                          </span>
                          <span
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-mono text-[10px] font-black text-white"
                            style={{ backgroundColor: slot.color || "#A60E13" }}
                          >
                            {slot.code}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-sans text-xs font-bold text-white">
                              {slot.name}
                            </p>
                            <p className="truncate font-mono text-[10px] text-[#8E8E93]">
                              {slot.university}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleUnenrollTeam(slot.id, slot.name)}
                          title="Unenroll team from tournament"
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#1F1F24] bg-[#141417] text-xs text-[#8E8E93] hover:border-[#A60E13]/50 hover:text-[#A60E13] transition cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </aside>
            </div>
          )}
        </div>
      )}

      {/* ---------------- SECTION A: TEAMS & ROSTERS ---------------- */}
      {activeSection === "teams" && (
      <>
      {/* ---------------- 2. UNIVERSITY FILTER & SEARCH BAR ---------------- */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-2xl border border-[#1F1F24] bg-[#0A0A0A] p-3.5 sm:p-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
          <label
            htmlFor="manage-teams-university-filter"
            className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#8E8E93] shrink-0"
          >
            Filter by University:
          </label>
          <select
            id="manage-teams-university-filter"
            value={universityFilter}
            onChange={(e) => setUniversityFilter(e.target.value)}
            className="rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2 text-xs sm:text-sm text-white focus:border-[#A60E13] focus:outline-none cursor-pointer"
          >
            <option value="ALL" className="bg-black text-white">
              All Universities ({teams.length} Teams)
            </option>
            {ORGANIZER_UNIVERSITIES.map((uni) => {
              const count = teams.filter((t) => t.university === uni).length
              return (
                <option key={uni} value={uni} className="bg-black text-white">
                  {uni} ({count})
                </option>
              )
            })}
          </select>
        </div>

        <div className="w-full md:w-72">
          <input
            type="text"
            value={teamSearch}
            onChange={(e) => setTeamSearch(e.target.value)}
            placeholder="Search team name or code..."
            className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2 text-xs text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
          />
        </div>
      </div>

      {/* ---------------- 3. MAIN WORKSPACE: TEAMS LIST (LEFT) + ROSTER BUILDER (RIGHT) ---------------- */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: UNIVERSITY TEAMS LIST */}
        <aside className="lg:col-span-4 rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-4 sm:p-5 shadow-xl space-y-3">
          <div className="flex items-center justify-between border-b border-[#1F1F24] pb-3">
            <h2 className="font-sans font-bold text-base text-white">
              University Teams
            </h2>
            <span className="rounded-lg border border-[#1F1F24] bg-[#000000] px-2.5 py-0.5 font-mono text-xs font-bold text-white">
              {filteredTeams.length}
            </span>
          </div>

          <div className="space-y-2.5 max-h-[640px] overflow-y-auto pr-1">
            {filteredTeams.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#1F1F24] bg-[#000000] p-6 text-center space-y-3">
                <p className="font-mono text-xs text-[#8E8E93]">
                  No teams found for this university filter.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (universityFilter !== "ALL") setNewTeamUniversity(universityFilter)
                    setCreateModalOpen(true)
                  }}
                  className="rounded-xl bg-[#A60E13] px-4 py-2 font-mono text-xs font-bold text-white hover:bg-[#BF1218] transition cursor-pointer"
                >
                  + Create Team
                </button>
              </div>
            ) : (
              filteredTeams.map((team) => {
                const isSelected = selectedTeam?.id === team.id
                return (
                  <button
                    key={team.id}
                    type="button"
                    onClick={() => handleSelectTeam(team.id)}
                    className={`w-full text-left flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition cursor-pointer ${
                      isSelected
                        ? "border-[#A60E13] bg-[#A60E13]/15 shadow-md shadow-[#A60E13]/20"
                        : "border-[#1F1F24] bg-[#050507] hover:border-white/25 hover:bg-[#111114]"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-mono text-xs font-black text-white shadow-sm"
                        style={{ backgroundColor: team.color || "#A60E13" }}
                      >
                        {team.code}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-sans text-sm font-bold text-white">
                          {team.name}
                        </p>
                        <p className="truncate font-mono text-[10px] text-[#8E8E93]">
                          {team.university}
                        </p>
                        <div className="mt-1 flex items-center gap-1.5 font-mono text-[10px]">
                          <span className="rounded bg-[#1C1C1E] px-1.5 py-0.5 text-white/80">
                            {team.sport}
                          </span>
                          <span className="text-emerald-400 font-bold">
                            {team.playerIds.length} Player{team.playerIds.length !== 1 ? "s" : ""}
                          </span>
                        </div>
                      </div>
                    </div>

                    <span className="font-mono text-xs text-[#8E8E93]">→</span>
                  </button>
                )
              })
            )}
          </div>
        </aside>

        {/* RIGHT COLUMN: SELECTED TEAM ROSTER & SAME-UNIVERSITY PLAYER PICKER */}
        <section className="lg:col-span-8 space-y-5">
          {!selectedTeam ? (
            <div className="rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-10 text-center space-y-3">
              <p className="font-sans text-lg font-bold text-white">No Team Selected</p>
              <p className="text-xs text-[#8E8E93]">
                Select a university team from the left or create a new one to manage its roster.
              </p>
            </div>
          ) : (
            <>
              {/* Selected Team Banner + Current Roster */}
              <div className="rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-5 sm:p-6 shadow-xl space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#1F1F24] pb-4">
                  <div className="flex items-center gap-3.5">
                    <span
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl font-mono text-sm font-black text-white shadow-md"
                      style={{ backgroundColor: selectedTeam.color || "#A60E13" }}
                    >
                      {selectedTeam.code}
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-sans font-bold text-xl text-white">
                          {selectedTeam.name}
                        </h2>
                        <span className="rounded-md border border-[#1F1F24] bg-[#000000] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#A60E13]">
                          {selectedTeam.sport}
                        </span>
                      </div>
                      <p className="font-mono text-xs text-[#8E8E93] mt-0.5">
                        🏛️ {selectedTeam.university} · {currentRosterPlayers.length} Registered Player
                        {currentRosterPlayers.length !== 1 ? "s" : ""}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Delete team "${selectedTeam.name}"?`)) {
                        onDeleteTeam(selectedTeam.id)
                      }
                    }}
                    className="self-start sm:self-center rounded-xl border border-[#A60E13]/40 bg-[#A60E13]/10 px-3 py-1.5 font-mono text-xs text-[#A60E13] hover:bg-[#A60E13] hover:text-white transition cursor-pointer"
                  >
                    🗑️ Delete Team
                  </button>
                </div>

                {/* Current Roster Grid */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#8E8E93]">
                      Current Team Roster ({currentRosterPlayers.length})
                    </span>
                  </div>

                  {currentRosterPlayers.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[#27272C] bg-[#000000] p-6 text-center">
                      <p className="font-mono text-xs text-[#8E8E93]">
                        This team has no players yet. Select eligible players from{" "}
                        <strong className="text-white">{selectedTeam.university}</strong> below to add them.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {currentRosterPlayers.map((player) => {
                        const isCaptain = selectedTeam.captainPlayerId === player.id
                        return (
                          <div
                            key={player.id}
                            className="flex items-center justify-between gap-3 rounded-2xl border border-[#1F1F24] bg-[#050507] p-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <img
                                src={STANDARD_ATHLETE_AVATAR}
                                alt={player.name}
                                className="h-10 w-10 shrink-0 rounded-xl object-cover border border-white/15"
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <p className="truncate font-sans text-xs font-bold text-white">
                                    {player.name}
                                  </p>
                                  {isCaptain && (
                                    <span className="rounded bg-[#A60E13]/20 border border-[#A60E13]/50 px-1.5 py-0.2 font-mono text-[9px] font-bold text-[#A60E13]">
                                      CPT
                                    </span>
                                  )}
                                </div>
                                <p className="truncate font-mono text-[10px] text-[#8E8E93]">
                                  #{player.jerseyNumber} · {player.position} · {player.studentAcademicId}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {!isCaptain && (
                                <button
                                  type="button"
                                  onClick={() => handleSetCaptain(player.id)}
                                  title="Make Team Captain"
                                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#1F1F24] bg-[#141417] text-[11px] text-[#8E8E93] hover:border-amber-500/50 hover:text-amber-400 transition cursor-pointer"
                                >
                                  ★
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleRemovePlayerFromTeam(player.id)}
                                title="Remove from team"
                                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#1F1F24] bg-[#141417] text-xs text-[#8E8E93] hover:border-[#A60E13]/50 hover:text-[#A60E13] transition cursor-pointer"
                              >
                                ✕
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Same-University Eligible Players Picker */}
              <div className="rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-5 sm:p-6 shadow-xl space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#1F1F24] pb-4">
                  <div>
                    <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-emerald-400">
                      Same-University Eligibility Locked
                    </span>
                    <h3 className="mt-0.5 font-sans font-bold text-lg text-white">
                      Add Players from {selectedTeam.university}
                    </h3>
                    <p className="text-xs text-[#8E8E93]">
                      Showing only registered athletes enrolled at{" "}
                      <strong className="text-white">{selectedTeam.university}</strong> ({availableUnassignedCount} available to add).
                    </p>
                  </div>

                  {selectedCandidateIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleAddPlayersToTeam(selectedCandidateIds)}
                      className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#A60E13] px-4 py-2 font-mono text-xs font-bold uppercase text-white hover:bg-[#BF1218] transition cursor-pointer active:scale-95 shadow-md shadow-[#A60E13]/30 shrink-0"
                    >
                      <span>+ Add Selected ({selectedCandidateIds.length})</span>
                    </button>
                  )}
                </div>

                {/* Search players within university */}
                <div>
                  <input
                    type="text"
                    value={playerSearch}
                    onChange={(e) => setPlayerSearch(e.target.value)}
                    placeholder={`Search ${selectedTeam.university} players by name, position, faculty, or student ID...`}
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-2.5 text-xs text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                  />
                </div>

                {/* Eligible University Players List */}
                <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                  {sameUniversityCandidates.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[#1F1F24] bg-[#000000] p-6 text-center">
                      <p className="font-mono text-xs text-[#8E8E93]">
                        No matching student-athletes found for {selectedTeam.university}.
                      </p>
                    </div>
                  ) : (
                    sameUniversityCandidates.map((candidate) => {
                      const alreadyInTeam = selectedTeam.playerIds.includes(candidate.id)
                      const isChecked = selectedCandidateIds.includes(candidate.id)
                      const otherTeams = (playerTeamNamesMap.get(candidate.id) || []).filter(
                        (n) => n !== selectedTeam.name,
                      )

                      return (
                        <div
                          key={candidate.id}
                          onClick={() => {
                            if (!alreadyInTeam) handleToggleCandidate(candidate.id)
                          }}
                          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border p-3.5 transition ${
                            alreadyInTeam
                              ? "border-[#1F1F24] bg-[#050507] opacity-60"
                              : isChecked
                                ? "border-[#A60E13] bg-[#A60E13]/15 cursor-pointer"
                                : "border-[#1F1F24] bg-[#111114] hover:border-white/25 cursor-pointer"
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <input
                              type="checkbox"
                              disabled={alreadyInTeam}
                              checked={alreadyInTeam || isChecked}
                              onChange={() => handleToggleCandidate(candidate.id)}
                              onClick={(e) => e.stopPropagation()}
                              className="h-4 w-4 rounded border-[#27272C] accent-[#A60E13] cursor-pointer disabled:cursor-default"
                            />
                            <img
                              src={STANDARD_ATHLETE_AVATAR}
                              alt={candidate.name}
                              className="h-10 w-10 shrink-0 rounded-xl object-cover border border-white/15"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-sans text-xs sm:text-sm font-bold text-white truncate">
                                  {candidate.name}
                                </p>
                                <span
                                  className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                                    candidate.verificationStatus === "verified"
                                      ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                                      : "bg-amber-500/15 text-amber-400 border border-amber-500/30"
                                  }`}
                                >
                                  {candidate.verificationStatus === "verified" ? "✓ Verified" : "⏳ Pending"}
                                </span>
                              </div>
                              <p className="font-mono text-[10px] text-[#8E8E93] truncate">
                                #{candidate.jerseyNumber} · {candidate.position} · {candidate.faculty} · {candidate.studentAcademicId}
                              </p>
                              {otherTeams.length > 0 && (
                                <p className="font-mono text-[10px] text-amber-400/90 mt-0.5">
                                  Also in: {otherTeams.join(", ")}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="shrink-0 self-end sm:self-center">
                            {alreadyInTeam ? (
                              <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-2.5 py-1 font-mono text-[10px] font-bold text-emerald-400">
                                ✓ In Team
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleAddPlayersToTeam([candidate.id])
                                }}
                                className="rounded-xl border border-[#1F1F24] bg-[#000000] px-3 py-1.5 font-mono text-[11px] font-bold text-white hover:border-[#A60E13] hover:bg-[#A60E13] transition cursor-pointer"
                              >
                                + Add
                              </button>
                            )}
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>
              </div>
            </>
          )}
        </section>
      </div>
      </>
      )}

      {/* ---------------- 4. CREATE UNIVERSITY TEAM MODAL ---------------- */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-[#1F1F24] pb-4">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#A60E13]">
                  New Squad Registration
                </span>
                <h2 className="mt-0.5 font-sans font-bold text-xl text-white">
                  Create Team by University
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#1F1F24] bg-[#000000] text-[#8E8E93] hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateTeamSubmit} className="space-y-4">
              <div>
                <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1.5">
                  University Institution *
                </label>
                <select
                  required
                  value={newTeamUniversity}
                  onChange={(e) => setNewTeamUniversity(e.target.value)}
                  className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-sm text-white focus:border-[#A60E13] focus:outline-none cursor-pointer"
                >
                  {ORGANIZER_UNIVERSITIES.map((uni) => (
                    <option key={uni} value={uni} className="bg-black text-white">
                      {uni}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1.5">
                  Team Name *
                </label>
                <input
                  type="text"
                  required
                  value={newTeamName}
                  onChange={(e) => setNewTeamName(e.target.value)}
                  placeholder="e.g. Cairo University Falcons"
                  className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-sm text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1.5">
                    Sport *
                  </label>
                  <select
                    value={newTeamSport}
                    onChange={(e) =>
                      setNewTeamSport(
                        e.target.value as "Football" | "Basketball" | "Padel" | "Track & Field",
                      )
                    }
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-sm text-white focus:border-[#A60E13] focus:outline-none cursor-pointer"
                  >
                    <option value="Football">Football</option>
                    <option value="Basketball">Basketball</option>
                    <option value="Padel">Padel</option>
                    <option value="Track & Field">Track &amp; Field</option>
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1.5">
                    Short Code (3-4 chars)
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    value={newTeamCode}
                    onChange={(e) => setNewTeamCode(e.target.value.toUpperCase())}
                    placeholder={suggestCode(newTeamName || "FNCTN", newTeamUniversity)}
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 font-mono text-sm uppercase text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-2">
                  Team Badge Color
                </label>
                <div className="flex flex-wrap gap-2">
                  {TEAM_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => setNewTeamColor(c.hex)}
                      title={c.label}
                      className={`h-8 w-8 rounded-xl transition cursor-pointer ${
                        newTeamColor === c.hex
                          ? "ring-2 ring-white ring-offset-2 ring-offset-[#0A0A0A] scale-110"
                          : "opacity-75 hover:opacity-100"
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#1F1F24]">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="rounded-xl border border-[#1F1F24] bg-[#1C1C1E] px-4 py-2.5 font-mono text-xs text-[#8E8E93] hover:text-white transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#A60E13] px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-white hover:bg-[#BF1218] transition cursor-pointer active:scale-95 shadow-md shadow-[#A60E13]/30"
                >
                  Create Team
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
