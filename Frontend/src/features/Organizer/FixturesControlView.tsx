import { useState, useMemo } from "react"
import type {
  CommitteeTournament,
  FixtureMatchResult,
  FixtureMatchStatus,
  TournamentTeamSlot,
} from "../../types/organizer"

interface FixturesControlViewProps {
  tournament: CommitteeTournament
  allTournaments: CommitteeTournament[]
  onSelectTournament: (id: string) => void
  onSaveTournament: (updated: CommitteeTournament) => void
  onBackToDashboard: () => void
}

interface ResolvedBracketMatch {
  matchId: string
  roundIndex: number
  stage: string
  label: string
  teamA: TournamentTeamSlot | null
  teamB: TournamentTeamSlot | null
  placeholderA: string
  placeholderB: string
  result: FixtureMatchResult
  scheduleText?: string
  venueText?: string
}

function getDefaultResult(matchId: string): FixtureMatchResult {
  return {
    matchId,
    scoreA: 0,
    scoreB: 0,
    winnerSlot: null,
    status: "scheduled",
  }
}

function getStatusBadge(status: FixtureMatchStatus) {
  switch (status) {
    case "completed":
      return {
        label: "Completed",
        classes: "border-emerald-500/40 bg-emerald-950/40 text-emerald-400",
      }
    case "postponed":
      return {
        label: "Postponed",
        classes: "border-amber-500/40 bg-amber-950/40 text-amber-400",
      }
    case "cancelled":
      return {
        label: "Cancelled",
        classes: "border-[#A60E13]/50 bg-[#A60E13]/20 text-[#FF4D54]",
      }
    default:
      return {
        label: "Scheduled",
        classes: "border-[#27272C] bg-[#141417] text-[#8E8E93]",
      }
  }
}

export default function FixturesControlView({
  tournament,
  allTournaments,
  onSelectTournament,
  onSaveTournament,
  onBackToDashboard,
}: FixturesControlViewProps) {
  const [activeMatchId, setActiveMatchId] = useState<string | null>(null)
  const [draftScoreA, setDraftScoreA] = useState<number>(0)
  const [draftScoreB, setDraftScoreB] = useState<number>(0)
  const [draftNote, setDraftNote] = useState<string>("")

  const bracketSize: 4 | 8 | 16 =
    tournament.bracketSize ??
    (tournament.maxTeams <= 4 ? 4 : tournament.maxTeams <= 8 ? 8 : 16)

  // Resolve full bracket tree with live winner progression across rounds
  const { rounds, matchById, champion } = useMemo(() => {
    const teamMap = new Map<string, TournamentTeamSlot>()
    for (const t of tournament.assignedTeams ?? []) {
      teamMap.set(t.id, t)
    }

    const scheduleMap = new Map<string, { scheduleText?: string; venueText?: string }>()
    for (const s of tournament.matchSchedules ?? []) {
      const parts = [s.date, s.startTime && s.endTime ? `${s.startTime}–${s.endTime}` : s.startTime]
        .filter(Boolean)
        .join(" · ")
      scheduleMap.set(s.matchId, {
        scheduleText: parts || undefined,
        venueText: s.venue || undefined,
      })
    }

    const results = tournament.fixtureResults ?? {}
    const assigned = tournament.assignedTeams ?? []

    const builtRounds: { title: string; matches: ResolvedBracketMatch[] }[] = []
    const byId = new Map<string, ResolvedBracketMatch>()

    // Round 1
    const r1Title =
      bracketSize === 4
        ? "Semi-Finals"
        : bracketSize === 8
          ? "Quarter-Finals"
          : "Round of 16"
    const r1Prefix = bracketSize === 4 ? "SF" : bracketSize === 8 ? "QF" : "R16"
    const r1Count = bracketSize / 2
    const r1Matches: ResolvedBracketMatch[] = []

    for (let i = 0; i < r1Count; i++) {
      const node = tournament.bracketMatches?.[i]
      const matchId = node?.id || `m-${bracketSize}-${i + 1}`

      // Use saved bracket placement if present; otherwise fall back to assigned teams order so bracket is immediately usable
      const teamA =
        node?.teamAId
          ? teamMap.get(node.teamAId) ?? null
          : !tournament.bracketMatches
            ? assigned[i * 2] ?? null
            : null
      const teamB =
        node?.teamBId
          ? teamMap.get(node.teamBId) ?? null
          : !tournament.bracketMatches
            ? assigned[i * 2 + 1] ?? null
            : null

      const result = results[matchId] || getDefaultResult(matchId)
      const sched = scheduleMap.get(matchId)

      const resolved: ResolvedBracketMatch = {
        matchId,
        roundIndex: 0,
        stage: r1Title,
        label: `${r1Prefix} ${i + 1}`,
        teamA,
        teamB,
        placeholderA: "TBD (Seed A)",
        placeholderB: "TBD (Seed B)",
        result,
        scheduleText: sched?.scheduleText,
        venueText: sched?.venueText,
      }
      r1Matches.push(resolved)
      byId.set(matchId, resolved)
    }

    builtRounds.push({ title: r1Title, matches: r1Matches })

    // Helper to get winner team from a previous match
    const getWinnerTeam = (m: ResolvedBracketMatch): TournamentTeamSlot | null => {
      if (m.result.status !== "completed" || !m.result.winnerSlot) return null
      return m.result.winnerSlot === "teamA" ? m.teamA : m.teamB
    }

    // Build subsequent rounds dynamically
    const nextRoundConfigs: { title: string; prefix: string; idPrefix: string }[] =
      bracketSize === 16
        ? [
            { title: "Quarter-Finals", prefix: "QF", idPrefix: "m-qf" },
            { title: "Semi-Finals", prefix: "SF", idPrefix: "m-sf" },
            { title: "Grand Final", prefix: "FINAL", idPrefix: "m-final" },
          ]
        : bracketSize === 8
          ? [
              { title: "Semi-Finals", prefix: "SF", idPrefix: "m-sf" },
              { title: "Grand Final", prefix: "FINAL", idPrefix: "m-final" },
            ]
          : [{ title: "Grand Final", prefix: "FINAL", idPrefix: "m-final" }]

    let prevRoundMatches = r1Matches
    nextRoundConfigs.forEach((cfg, rIdx) => {
      const count = prevRoundMatches.length / 2
      const currentMatches: ResolvedBracketMatch[] = []

      for (let i = 0; i < count; i++) {
        const parentA = prevRoundMatches[i * 2]
        const parentB = prevRoundMatches[i * 2 + 1]
        const matchId = `${cfg.idPrefix}-${i + 1}`
        const result = results[matchId] || getDefaultResult(matchId)
        const sched = scheduleMap.get(matchId)

        const resolved: ResolvedBracketMatch = {
          matchId,
          roundIndex: rIdx + 1,
          stage: cfg.title,
          label: cfg.prefix === "FINAL" ? "FINAL" : `${cfg.prefix} ${i + 1}`,
          teamA: getWinnerTeam(parentA),
          teamB: getWinnerTeam(parentB),
          placeholderA: `Winner ${parentA.label}`,
          placeholderB: `Winner ${parentB.label}`,
          result,
          scheduleText: sched?.scheduleText,
          venueText: sched?.venueText,
        }
        currentMatches.push(resolved)
        byId.set(matchId, resolved)
      }

      builtRounds.push({ title: cfg.title, matches: currentMatches })
      prevRoundMatches = currentMatches
    })

    const finalMatch = prevRoundMatches[0]
    const champ = finalMatch ? getWinnerTeam(finalMatch) : null

    return { rounds: builtRounds, matchById: byId, champion: champ }
  }, [tournament, bracketSize])

  const activeMatch = activeMatchId ? matchById.get(activeMatchId) ?? null : null

  function openMatchModal(match: ResolvedBracketMatch) {
    setActiveMatchId(match.matchId)
    setDraftScoreA(match.result.scoreA)
    setDraftScoreB(match.result.scoreB)
    setDraftNote(match.result.note || "")
  }

  function updateMatchResult(nextResult: FixtureMatchResult) {
    const nextResults: Record<string, FixtureMatchResult> = {
      ...(tournament.fixtureResults ?? {}),
      [nextResult.matchId]: nextResult,
    }
    onSaveTournament({
      ...tournament,
      fixtureResults: nextResults,
    })
  }

  function handleSaveScore() {
    if (!activeMatch) return
    updateMatchResult({
      ...activeMatch.result,
      scoreA: Math.max(0, draftScoreA),
      scoreB: Math.max(0, draftScoreB),
      note: draftNote.trim() || undefined,
    })
    setActiveMatchId(null)
  }

  function handleDeclareWinner(slot: "teamA" | "teamB") {
    if (!activeMatch) return
    updateMatchResult({
      matchId: activeMatch.matchId,
      scoreA: Math.max(0, draftScoreA),
      scoreB: Math.max(0, draftScoreB),
      winnerSlot: slot,
      status: "completed",
      note: draftNote.trim() || undefined,
    })
    setActiveMatchId(null)
  }

  function handleSetStatus(status: "postponed" | "cancelled" | "scheduled") {
    if (!activeMatch) return
    updateMatchResult({
      matchId: activeMatch.matchId,
      scoreA: Math.max(0, draftScoreA),
      scoreB: Math.max(0, draftScoreB),
      winnerSlot: null,
      status,
      note: draftNote.trim() || undefined,
    })
    setActiveMatchId(null)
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
              Committee Pitch Tools · Bracket Fixtures
            </span>
            <h1 className="mt-1 font-sans font-bold text-2xl sm:text-3xl text-white">
              Fixtures Control
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#8E8E93]">
              Select a tournament and click any match on the schema to update scores, declare the winner, postpone, or cancel.
            </p>
          </div>

          {champion && (
            <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/50 bg-emerald-950/30 px-4 py-2.5 shadow-lg">
              <span className="text-2xl">🏆</span>
              <div>
                <span className="block font-mono text-[9px] font-bold uppercase tracking-widest text-emerald-400">
                  Tournament Champion
                </span>
                <span className="font-sans text-sm font-bold text-white">
                  {champion.name}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Tournament Filter Bar */}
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
              value={tournament.id}
              onChange={(e) => {
                setActiveMatchId(null)
                onSelectTournament(e.target.value)
              }}
              className="flex-1 max-w-xl rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2 text-xs sm:text-sm font-sans font-semibold text-white focus:border-[#A60E13] focus:outline-none cursor-pointer"
            >
              {allTournaments.map((t) => (
                <option key={t.id} value={t.id} className="bg-black text-white">
                  {t.title} ({t.sport} · {t.status.toUpperCase()})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
            <span className="rounded-lg border border-[#1F1F24] bg-[#000000] px-2.5 py-1 text-white">
              {tournament.sport}
            </span>
            <span className="rounded-lg border border-[#1F1F24] bg-[#000000] px-2.5 py-1 text-[#8E8E93]">
              {bracketSize}-Team Bracket
            </span>
          </div>
        </div>
      </div>

      {/* ---------------- 2. INTERACTIVE TOURNAMENT SCHEMA ---------------- */}
      <section className="rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-4 sm:p-6 shadow-xl overflow-x-auto">
        <div className="flex items-center justify-between border-b border-[#1F1F24] pb-3 mb-5">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#A60E13]/20 border border-[#A60E13]/40 text-xs">
              ⚽
            </span>
            <h2 className="font-sans font-bold text-base sm:text-lg text-white">
              {tournament.title} — Match Schema
            </h2>
          </div>
          <span className="font-mono text-[11px] text-[#8E8E93]">
            Click any match card to edit
          </span>
        </div>

        <div className="flex gap-6 min-w-[700px] items-stretch">
          {rounds.map((round) => (
            <div
              key={round.title}
              className="flex-1 min-w-[235px] flex flex-col"
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#A60E13]">
                  {round.title}
                </span>
                <span className="font-mono text-[10px] text-[#71717A]">
                  {round.matches.length} {round.matches.length === 1 ? "Match" : "Matches"}
                </span>
              </div>

              <div className="flex flex-1 flex-col justify-around gap-4">
                {round.matches.map((match) => {
                  const badge = getStatusBadge(match.result.status)
                  const isFinal = match.label === "FINAL"
                  const aWon = match.result.status === "completed" && match.result.winnerSlot === "teamA"
                  const bWon = match.result.status === "completed" && match.result.winnerSlot === "teamB"

                  return (
                    <button
                      key={match.matchId}
                      type="button"
                      onClick={() => openMatchModal(match)}
                      className={`w-full text-left rounded-2xl border p-3.5 space-y-2.5 transition cursor-pointer hover:scale-[1.01] active:scale-[0.99] ${
                        match.result.status === "cancelled"
                          ? "border-[#A60E13]/40 bg-[#120708] opacity-75 hover:opacity-100"
                          : match.result.status === "postponed"
                            ? "border-amber-500/40 bg-[#141007] hover:border-amber-400"
                            : isFinal
                              ? "border-[#A60E13]/60 bg-gradient-to-b from-[#A60E13]/15 to-[#050507] hover:border-[#A60E13] shadow-lg shadow-[#A60E13]/10"
                              : "border-[#1F1F24] bg-[#050507] hover:border-[#A60E13]/70"
                      }`}
                    >
                      {/* Card Top Row */}
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] font-black uppercase tracking-wider text-[#A60E13]">
                          {isFinal ? "🏆 Grand Final" : match.label}
                        </span>
                        <span
                          className={`rounded-md border px-2 py-0.5 font-mono text-[9px] font-bold uppercase ${badge.classes}`}
                        >
                          {badge.label}
                        </span>
                      </div>

                      {/* Team A Row */}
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

                        <span
                          className={`font-mono text-sm font-black px-1.5 ${
                            aWon ? "text-emerald-400" : "text-white"
                          }`}
                        >
                          {match.result.scoreA}
                        </span>
                      </div>

                      {/* Team B Row */}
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

                        <span
                          className={`font-mono text-sm font-black px-1.5 ${
                            bWon ? "text-emerald-400" : "text-white"
                          }`}
                        >
                          {match.result.scoreB}
                        </span>
                      </div>

                      {/* Optional Schedule / Note Footer */}
                      {(match.scheduleText || match.result.note) && (
                        <div className="pt-1 border-t border-[#1F1F24] font-mono text-[10px] text-[#8E8E93] truncate">
                          {match.result.note
                            ? `Note: ${match.result.note}`
                            : match.scheduleText}
                        </div>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ---------------- 3. SIMPLE MATCH CONTROL MODAL ---------------- */}
      {activeMatch && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setActiveMatchId(null)}
        >
          <div
            className="w-full max-w-lg rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[#1F1F24] pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-[#A60E13]/20 border border-[#A60E13]/40 px-2 py-0.5 font-mono text-[10px] font-black uppercase text-[#A60E13]">
                    {activeMatch.label}
                  </span>
                  <span className="font-mono text-[10px] uppercase text-[#8E8E93]">
                    {activeMatch.stage}
                  </span>
                  <span
                    className={`rounded-md border px-2 py-0.5 font-mono text-[9px] font-bold uppercase ${
                      getStatusBadge(activeMatch.result.status).classes
                    }`}
                  >
                    {getStatusBadge(activeMatch.result.status).label}
                  </span>
                </div>
                <h3 className="mt-1.5 font-sans font-bold text-lg text-white">
                  {activeMatch.teamA?.name || activeMatch.placeholderA}{" "}
                  <span className="text-[#A60E13] font-mono text-xs px-1">VS</span>{" "}
                  {activeMatch.teamB?.name || activeMatch.placeholderB}
                </h3>
                {(activeMatch.scheduleText || activeMatch.venueText) && (
                  <p className="mt-0.5 font-mono text-[11px] text-[#8E8E93]">
                    {[activeMatch.scheduleText, activeMatch.venueText].filter(Boolean).join(" · ")}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setActiveMatchId(null)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#1F1F24] bg-[#000000] text-[#8E8E93] hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* 1. Modify Score */}
            <div className="space-y-3">
              <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-[#8E8E93]">
                1. Modify Score
              </span>

              <div className="grid grid-cols-2 gap-3">
                {/* Team A Score */}
                <div className="rounded-2xl border border-[#1F1F24] bg-[#000000] p-3.5 text-center space-y-2.5">
                  <p className="truncate font-sans text-xs font-bold text-white">
                    {activeMatch.teamA?.name || activeMatch.placeholderA}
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
                      onChange={(e) => setDraftScoreA(Math.max(0, parseInt(e.target.value, 10) || 0))}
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

                {/* Team B Score */}
                <div className="rounded-2xl border border-[#1F1F24] bg-[#000000] p-3.5 text-center space-y-2.5">
                  <p className="truncate font-sans text-xs font-bold text-white">
                    {activeMatch.teamB?.name || activeMatch.placeholderB}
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
                      onChange={(e) => setDraftScoreB(Math.max(0, parseInt(e.target.value, 10) || 0))}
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

              <button
                type="button"
                onClick={handleSaveScore}
                className="w-full rounded-xl border border-white/20 bg-[#141417] py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-white hover:border-[#A60E13] hover:bg-[#A60E13] transition cursor-pointer"
              >
                Save Score Only
              </button>
            </div>

            {/* 2. Declare Winner */}
            <div className="space-y-2.5 pt-2 border-t border-[#1F1F24]">
              <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-emerald-400">
                2. Declare Winner (Advances to Next Round)
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={!activeMatch.teamA}
                  onClick={() => handleDeclareWinner("teamA")}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-emerald-500/50 bg-emerald-950/30 px-3 py-2 font-mono text-xs font-bold text-emerald-300 hover:bg-emerald-600 hover:text-white transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <span>🏆</span>
                  <span className="truncate">
                    {activeMatch.teamA ? `${activeMatch.teamA.name} Won` : "Team A TBD"}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!activeMatch.teamB}
                  onClick={() => handleDeclareWinner("teamB")}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-emerald-500/50 bg-emerald-950/30 px-3 py-2 font-mono text-xs font-bold text-emerald-300 hover:bg-emerald-600 hover:text-white transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <span>🏆</span>
                  <span className="truncate">
                    {activeMatch.teamB ? `${activeMatch.teamB.name} Won` : "Team B TBD"}
                  </span>
                </button>
              </div>
            </div>

            {/* 3. Postpone or Cancel Match */}
            <div className="space-y-2.5 pt-2 border-t border-[#1F1F24]">
              <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-[#8E8E93]">
                3. Match Status Actions
              </span>

              <input
                type="text"
                value={draftNote}
                onChange={(e) => setDraftNote(e.target.value)}
                placeholder="Optional note (e.g. Postponed to Friday 19:00 due to weather)..."
                className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2 text-xs text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
              />

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleSetStatus("postponed")}
                  className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-amber-500/50 bg-amber-950/30 px-3 py-2 font-mono text-xs font-bold text-amber-300 hover:bg-amber-600 hover:text-white transition cursor-pointer"
                >
                  <span>⏳</span>
                  <span>Postpone Match</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSetStatus("cancelled")}
                  className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#A60E13]/60 bg-[#A60E13]/15 px-3 py-2 font-mono text-xs font-bold text-[#FF4D54] hover:bg-[#A60E13] hover:text-white transition cursor-pointer"
                >
                  <span>🚫</span>
                  <span>Cancel Match</span>
                </button>
              </div>

              {activeMatch.result.status !== "scheduled" && (
                <button
                  type="button"
                  onClick={() => handleSetStatus("scheduled")}
                  className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] py-2 font-mono text-[11px] text-[#8E8E93] hover:text-white transition cursor-pointer"
                >
                  ↺ Reset Match to Scheduled
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
