import { useState, useEffect, useMemo } from "react"
import type {
  CommitteeTournament,
  MatchScheduleEntry,
  TournamentTeamSlot,
} from "../../../types/organizer"

interface TournamentOrganizationViewProps {
  tournament: CommitteeTournament
  onSaveSchedule: (schedules: MatchScheduleEntry[]) => void
}

interface ResolvedMatchMeta {
  matchId: string
  stage: string
  label: string
  teamAName: string
  teamBName: string
  teamACode?: string
  teamBCode?: string
  teamAColor?: string
  teamBColor?: string
}

function buildMatchesForTournament(tournament: CommitteeTournament): ResolvedMatchMeta[] {
  const bracketSize: 4 | 8 | 16 =
    tournament.bracketSize ??
    (tournament.maxTeams <= 4 ? 4 : tournament.maxTeams <= 8 ? 8 : 16)

  const teamMap = new Map<string, TournamentTeamSlot>()
  for (const t of tournament.assignedTeams ?? []) {
    teamMap.set(t.id, t)
  }

  const r1Stage =
    bracketSize === 4
      ? "Semi-Finals"
      : bracketSize === 8
        ? "Quarter-Finals"
        : "Round of 16"
  const r1Prefix = bracketSize === 4 ? "SF" : bracketSize === 8 ? "QF" : "R16"
  const r1Count = bracketSize / 2

  const items: ResolvedMatchMeta[] = []

  // Round 1 matches (synced with Tournament Setup bracket placements)
  for (let i = 0; i < r1Count; i++) {
    const bracketNode = tournament.bracketMatches?.[i]
    const teamA = bracketNode?.teamAId ? teamMap.get(bracketNode.teamAId) : undefined
    const teamB = bracketNode?.teamBId ? teamMap.get(bracketNode.teamBId) : undefined

    items.push({
      matchId: bracketNode?.id || `m-${bracketSize}-${i + 1}`,
      stage: r1Stage,
      label: `${r1Prefix} ${i + 1}`,
      teamAName: teamA?.name || "TBD (Seed A)",
      teamBName: teamB?.name || "TBD (Seed B)",
      teamACode: teamA?.code,
      teamBCode: teamB?.code,
      teamAColor: teamA?.color,
      teamBColor: teamB?.color,
    })
  }

  // Subsequent knockout rounds
  if (bracketSize === 16) {
    for (let i = 0; i < 4; i++) {
      items.push({
        matchId: `m-qf-${i + 1}`,
        stage: "Quarter-Finals",
        label: `QF ${i + 1}`,
        teamAName: `Winner R16 ${i * 2 + 1}`,
        teamBName: `Winner R16 ${i * 2 + 2}`,
      })
    }
  }

  if (bracketSize >= 8) {
    for (let i = 0; i < 2; i++) {
      items.push({
        matchId: `m-sf-${i + 1}`,
        stage: "Semi-Finals",
        label: `SF ${i + 1}`,
        teamAName: `Winner QF ${i * 2 + 1}`,
        teamBName: `Winner QF ${i * 2 + 2}`,
      })
    }
  }

  items.push({
    matchId: "m-final-1",
    stage: "Grand Final",
    label: "FINAL",
    teamAName: "Winner SF 1",
    teamBName: "Winner SF 2",
  })

  return items
}

function mergeSchedules(
  resolved: ResolvedMatchMeta[],
  existing: MatchScheduleEntry[] | undefined,
  defaultVenue: string,
): Record<string, MatchScheduleEntry> {
  const existingMap = new Map<string, MatchScheduleEntry>()
  for (const entry of existing ?? []) {
    existingMap.set(entry.matchId, entry)
  }

  const record: Record<string, MatchScheduleEntry> = {}
  for (const m of resolved) {
    const prev = existingMap.get(m.matchId)
    record[m.matchId] = {
      matchId: m.matchId,
      stage: m.stage,
      label: m.label,
      date: prev?.date ?? "",
      startTime: prev?.startTime ?? "",
      endTime: prev?.endTime ?? "",
      venue: prev?.venue ?? defaultVenue,
    }
  }
  return record
}

export default function TournamentOrganizationView({
  tournament,
  onSaveSchedule,
}: TournamentOrganizationViewProps) {
  const defaultVenue = tournament.pitchName
    ? `${tournament.venue} — ${tournament.pitchName}`
    : tournament.venue

  const resolvedMatches = useMemo(
    () => buildMatchesForTournament(tournament),
    [tournament],
  )

  const [scheduleMap, setScheduleMap] = useState<Record<string, MatchScheduleEntry>>(() =>
    mergeSchedules(resolvedMatches, tournament.matchSchedules, defaultVenue),
  )
  const [stageFilter, setStageFilter] = useState<string>("ALL")
  const [savedSuccess, setSavedSuccess] = useState(false)

  useEffect(() => {
    setScheduleMap(mergeSchedules(resolvedMatches, tournament.matchSchedules, defaultVenue))
    setStageFilter("ALL")
    setSavedSuccess(false)
  }, [tournament.id, resolvedMatches, tournament.matchSchedules, defaultVenue])

  const stages = useMemo(() => {
    const unique: string[] = []
    for (const m of resolvedMatches) {
      if (!unique.includes(m.stage)) unique.push(m.stage)
    }
    return unique
  }, [resolvedMatches])

  const visibleMatches = useMemo(
    () =>
      stageFilter === "ALL"
        ? resolvedMatches
        : resolvedMatches.filter((m) => m.stage === stageFilter),
    [resolvedMatches, stageFilter],
  )

  const scheduledCount = useMemo(() => {
    return resolvedMatches.filter((m) => {
      const s = scheduleMap[m.matchId]
      return Boolean(s && s.date && s.startTime && s.endTime && s.venue.trim())
    }).length
  }, [resolvedMatches, scheduleMap])

  function handleFieldChange(
    matchId: string,
    field: "date" | "startTime" | "endTime" | "venue",
    value: string,
  ) {
    setScheduleMap((prev) => ({
      ...prev,
      [matchId]: {
        ...prev[matchId],
        [field]: value,
      },
    }))
    setSavedSuccess(false)
  }

  function handleApplyDefaultVenue() {
    setScheduleMap((prev) => {
      const next = { ...prev }
      for (const m of resolvedMatches) {
        if (!next[m.matchId]?.venue?.trim()) {
          next[m.matchId] = {
            ...next[m.matchId],
            venue: defaultVenue,
          }
        }
      }
      return next
    })
    setSavedSuccess(false)
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault()
    const entries = resolvedMatches.map((m) => scheduleMap[m.matchId])
    onSaveSchedule(entries)
    setSavedSuccess(true)
    setTimeout(() => setSavedSuccess(false), 3000)
  }

  return (
    <form onSubmit={handleSave} className="space-y-5">
      {/* ---------------- TOP ORGANIZATION TOOLBAR ---------------- */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-2xl border border-[#1F1F24] bg-[#0A0A0A] p-4 sm:p-5 shadow-xl">
        <div>
          <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-[#A60E13]">
            Match Schedule &amp; Venue Allocation
          </span>
          <p className="text-xs text-[#8E8E93] mt-0.5">
            Set the match date, start time, finish time, and venue for every fixture in this tournament.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="rounded-xl border border-[#1F1F24] bg-[#000000] px-3 py-1.5 font-mono text-xs text-[#8E8E93]">
            Scheduled:{" "}
            <strong
              className={
                scheduledCount === resolvedMatches.length ? "text-emerald-400" : "text-white"
              }
            >
              {scheduledCount} / {resolvedMatches.length}
            </strong>
          </span>

          <button
            type="button"
            onClick={handleApplyDefaultVenue}
            className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#1F1F24] bg-[#141417] px-3 py-1.5 font-mono text-xs text-[#8E8E93] hover:border-white/30 hover:text-white transition cursor-pointer"
          >
            <span>📍 Fill Default Venue</span>
          </button>

          <button
            type="submit"
            className="flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#A60E13] px-4 py-1.5 font-mono text-xs font-bold uppercase tracking-wider text-white hover:bg-[#BF1218] transition cursor-pointer active:scale-95 shadow-md shadow-[#A60E13]/30"
          >
            <span>{savedSuccess ? "✓ Schedule Saved" : "Save Schedule"}</span>
          </button>
        </div>
      </div>

      {/* ---------------- STAGE FILTER PILLS ---------------- */}
      <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
        <button
          type="button"
          onClick={() => setStageFilter("ALL")}
          className={`rounded-xl px-3.5 py-1.5 transition cursor-pointer ${
            stageFilter === "ALL"
              ? "bg-[#A60E13] text-white font-bold"
              : "border border-[#1F1F24] bg-[#0A0A0A] text-[#8E8E93] hover:text-white"
          }`}
        >
          All Fixtures ({resolvedMatches.length})
        </button>

        {stages.map((stage) => {
          const count = resolvedMatches.filter((m) => m.stage === stage).length
          return (
            <button
              key={stage}
              type="button"
              onClick={() => setStageFilter(stage)}
              className={`rounded-xl px-3.5 py-1.5 transition cursor-pointer ${
                stageFilter === stage
                  ? "bg-[#A60E13] text-white font-bold"
                  : "border border-[#1F1F24] bg-[#0A0A0A] text-[#8E8E93] hover:text-white"
              }`}
            >
              {stage} ({count})
            </button>
          )
        })}
      </div>

      {/* ---------------- MATCH-BY-MATCH SCHEDULE CARDS ---------------- */}
      <div className="space-y-3.5">
        {visibleMatches.map((match) => {
          const entry = scheduleMap[match.matchId] || {
            matchId: match.matchId,
            stage: match.stage,
            label: match.label,
            date: "",
            startTime: "",
            endTime: "",
            venue: defaultVenue,
          }

          const isComplete = Boolean(
            entry.date && entry.startTime && entry.endTime && entry.venue.trim(),
          )
          const hasInvalidTimeOrder =
            Boolean(entry.startTime && entry.endTime) && entry.endTime <= entry.startTime

          return (
            <div
              key={match.matchId}
              className={`rounded-2xl sm:rounded-3xl border bg-[#0A0A0A] p-4 sm:p-5 shadow-lg transition ${
                hasInvalidTimeOrder
                  ? "border-amber-500/60"
                  : isComplete
                    ? "border-emerald-500/35"
                    : "border-[#1F1F24]"
              }`}
            >
              {/* Match Identity Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#1F1F24] pb-3 mb-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="rounded-lg bg-[#A60E13]/20 border border-[#A60E13]/40 px-2.5 py-0.5 font-mono text-[10px] font-black uppercase text-[#A60E13]">
                    {match.label}
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#8E8E93]">
                    {match.stage}
                  </span>

                  <div className="flex items-center gap-2 text-sm font-sans font-bold text-white">
                    <span className="inline-flex items-center gap-1.5">
                      {match.teamACode && (
                        <span
                          className="inline-flex h-5 w-7 items-center justify-center rounded font-mono text-[9px] font-black text-white"
                          style={{ backgroundColor: match.teamAColor || "#A60E13" }}
                        >
                          {match.teamACode}
                        </span>
                      )}
                      <span>{match.teamAName}</span>
                    </span>

                    <span className="font-mono text-[10px] text-[#A60E13] px-1">VS</span>

                    <span className="inline-flex items-center gap-1.5">
                      {match.teamBCode && (
                        <span
                          className="inline-flex h-5 w-7 items-center justify-center rounded font-mono text-[9px] font-black text-white"
                          style={{ backgroundColor: match.teamBColor || "#1D4ED8" }}
                        >
                          {match.teamBCode}
                        </span>
                      )}
                      <span>{match.teamBName}</span>
                    </span>
                  </div>
                </div>

                <div className="shrink-0">
                  {hasInvalidTimeOrder ? (
                    <span className="inline-flex items-center gap-1 rounded-lg border border-amber-500/50 bg-amber-950/30 px-2.5 py-0.5 font-mono text-[10px] font-bold text-amber-400">
                      ⚠️ Finish time must be after start
                    </span>
                  ) : isComplete ? (
                    <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-400">
                      ✓ Scheduled
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-lg border border-[#27272C] bg-[#141417] px-2.5 py-0.5 font-mono text-[10px] text-[#8E8E93]">
                      Pending Schedule
                    </span>
                  )}
                </div>
              </div>

              {/* Match Schedule Inputs: Date, Start Time, Finish Time, Venue */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 text-xs">
                <div className="lg:col-span-3">
                  <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                    Match Date *
                  </label>
                  <input
                    type="date"
                    value={entry.date}
                    onChange={(e) => handleFieldChange(match.matchId, "date", e.target.value)}
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3 py-2.5 font-mono text-xs text-white focus:border-[#A60E13] focus:outline-none [color-scheme:dark]"
                  />
                </div>

                <div className="lg:col-span-2">
                  <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                    Start Time *
                  </label>
                  <input
                    type="time"
                    value={entry.startTime}
                    onChange={(e) => handleFieldChange(match.matchId, "startTime", e.target.value)}
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3 py-2.5 font-mono text-xs text-white focus:border-[#A60E13] focus:outline-none [color-scheme:dark]"
                  />
                </div>

                <div className="lg:col-span-2">
                  <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                    Finish Time *
                  </label>
                  <input
                    type="time"
                    value={entry.endTime}
                    onChange={(e) => handleFieldChange(match.matchId, "endTime", e.target.value)}
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3 py-2.5 font-mono text-xs text-white focus:border-[#A60E13] focus:outline-none [color-scheme:dark]"
                  />
                </div>

                <div className="lg:col-span-5">
                  <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                    Venue / Pitch *
                  </label>
                  <input
                    type="text"
                    value={entry.venue}
                    onChange={(e) => handleFieldChange(match.matchId, "venue", e.target.value)}
                    placeholder={defaultVenue || "e.g. Cairo International Stadium — Pitch 3"}
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-xs text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </form>
  )
}
