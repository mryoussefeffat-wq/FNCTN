import { useState, useEffect, useMemo } from "react"
import type {
  CommitteeTournament,
  TournamentTeamSlot,
  BracketMatchNode,
} from "../../../types/organizer"

interface TournamentBracketBuilderProps {
  tournament: CommitteeTournament
  onSaveSchema: (
    bracketSize: 4 | 8 | 16,
    bracketMatches: BracketMatchNode[],
    includeThirdPlace: boolean,
  ) => void
  onOpenManageTeams?: () => void
}

type SlotSide = "teamAId" | "teamBId"

interface DragPayload {
  teamId: string
  sourceMatchId?: string
  sourceSide?: SlotSide
}

function getRoundOneLabel(bracketSize: 4 | 8 | 16): string {
  if (bracketSize === 4) return "Semi-Finals"
  if (bracketSize === 8) return "Quarter-Finals"
  return "Round of 16"
}

function getMatchShortPrefix(bracketSize: 4 | 8 | 16): string {
  if (bracketSize === 4) return "SF"
  if (bracketSize === 8) return "QF"
  return "R16"
}

function buildInitialMatches(
  bracketSize: 4 | 8 | 16,
  existing?: BracketMatchNode[],
): BracketMatchNode[] {
  const count = bracketSize / 2
  const prefix = getMatchShortPrefix(bracketSize)

  if (existing && existing.length === count) {
    return existing.map((m, idx) => ({
      ...m,
      matchNumber: idx + 1,
      label: `${prefix} ${idx + 1}`,
    }))
  }

  return Array.from({ length: count }, (_, idx) => ({
    id: `m-${bracketSize}-${idx + 1}`,
    matchNumber: idx + 1,
    label: `${prefix} ${idx + 1}`,
    teamAId: existing?.[idx]?.teamAId ?? null,
    teamBId: existing?.[idx]?.teamBId ?? null,
  }))
}

export default function TournamentBracketBuilder({
  tournament,
  onSaveSchema,
  onOpenManageTeams,
}: TournamentBracketBuilderProps) {
  const assignedTeams: TournamentTeamSlot[] = useMemo(
    () => tournament.assignedTeams ?? [],
    [tournament.assignedTeams],
  )

  const defaultSize: 4 | 8 | 16 =
    tournament.bracketSize ??
    (tournament.maxTeams <= 4 ? 4 : tournament.maxTeams <= 8 ? 8 : 16)

  const [bracketSize, setBracketSize] = useState<4 | 8 | 16>(defaultSize)
  const [includeThirdPlace, setIncludeThirdPlace] = useState<boolean>(
    Boolean(tournament.includeThirdPlace),
  )
  const [matches, setMatches] = useState<BracketMatchNode[]>(() =>
    buildInitialMatches(defaultSize, tournament.bracketMatches),
  )
  const [dragged, setDragged] = useState<DragPayload | null>(null)
  const [dragOverKey, setDragOverKey] = useState<string | null>(null)
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null)
  const [teamSearch, setTeamSearch] = useState("")
  const [schemaSaved, setSchemaSaved] = useState(false)

  // Reset local bracket state when switching tournaments
  useEffect(() => {
    const nextSize: 4 | 8 | 16 =
      tournament.bracketSize ??
      (tournament.maxTeams <= 4 ? 4 : tournament.maxTeams <= 8 ? 8 : 16)
    setBracketSize(nextSize)
    setIncludeThirdPlace(Boolean(tournament.includeThirdPlace))
    setMatches(buildInitialMatches(nextSize, tournament.bracketMatches))
    setSelectedTeamId(null)
    setTeamSearch("")
    setSchemaSaved(false)
  }, [
    tournament.id,
    tournament.bracketSize,
    tournament.includeThirdPlace,
    tournament.maxTeams,
    tournament.bracketMatches,
  ])

  const teamMap = useMemo(() => {
    const map = new Map<string, TournamentTeamSlot>()
    for (const t of assignedTeams) {
      map.set(t.id, t)
    }
    return map
  }, [assignedTeams])

  // Track which team IDs are placed in which match label
  const placedTeamLocations = useMemo(() => {
    const loc = new Map<string, string>()
    for (const m of matches) {
      if (m.teamAId) loc.set(m.teamAId, m.label)
      if (m.teamBId) loc.set(m.teamBId, m.label)
    }
    return loc
  }, [matches])

  const unassignedTeams = useMemo(
    () => assignedTeams.filter((t) => !placedTeamLocations.has(t.id)),
    [assignedTeams, placedTeamLocations],
  )

  const filteredTeams = useMemo(() => {
    const q = teamSearch.trim().toLowerCase()
    if (!q) return assignedTeams
    return assignedTeams.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.university.toLowerCase().includes(q) ||
        t.code.toLowerCase().includes(q),
    )
  }, [assignedTeams, teamSearch])

  const totalSlots = bracketSize
  const filledSlots = matches.reduce(
    (acc, m) => acc + (m.teamAId ? 1 : 0) + (m.teamBId ? 1 : 0),
    0,
  )
  const emptySlots = totalSlots - filledSlots

  function handleChangeBracketSize(newSize: 4 | 8 | 16) {
    setBracketSize(newSize)
    setMatches((prev) => buildInitialMatches(newSize, prev))
    setSchemaSaved(false)
  }

  function placeTeamInSlot(
    teamId: string,
    targetMatchId: string,
    targetSide: SlotSide,
    sourceMatchId?: string,
    sourceSide?: SlotSide,
  ) {
    if (sourceMatchId === targetMatchId && sourceSide === targetSide) return

    setMatches((prev) => {
      const targetMatch = prev.find((m) => m.id === targetMatchId)
      const displacedTeamId = targetMatch ? targetMatch[targetSide] : null

      return prev.map((m) => {
        let nextA = m.teamAId
        let nextB = m.teamBId

        // Clear dragged team from any previous slot
        if (nextA === teamId) nextA = null
        if (nextB === teamId) nextB = null

        // If swapping from another bracket slot and target had a team, place displaced team into source slot
        if (sourceMatchId && sourceSide && displacedTeamId && m.id === sourceMatchId) {
          if (sourceSide === "teamAId") nextA = displacedTeamId
          if (sourceSide === "teamBId") nextB = displacedTeamId
        }

        // Place dragged team into target slot
        if (m.id === targetMatchId) {
          if (targetSide === "teamAId") nextA = teamId
          if (targetSide === "teamBId") nextB = teamId
        }

        return { ...m, teamAId: nextA, teamBId: nextB }
      })
    })
    setSelectedTeamId(null)
    setSchemaSaved(false)
  }

  function handleRemoveFromSlot(matchId: string, side: SlotSide) {
    setMatches((prev) =>
      prev.map((m) => (m.id === matchId ? { ...m, [side]: null } : m)),
    )
    setSchemaSaved(false)
  }

  function handleAutoAssignRemaining() {
    if (emptySlots === 0 || unassignedTeams.length === 0) return

    // Fisher-Yates shuffle on remaining unassigned teams
    const pool = [...unassignedTeams]
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[pool[i], pool[j]] = [pool[j], pool[i]]
    }

    let cursor = 0
    setMatches((prev) =>
      prev.map((m) => {
        let nextA = m.teamAId
        let nextB = m.teamBId

        if (!nextA && cursor < pool.length) {
          nextA = pool[cursor++].id
        }
        if (!nextB && cursor < pool.length) {
          nextB = pool[cursor++].id
        }

        return { ...m, teamAId: nextA, teamBId: nextB }
      }),
    )
    setSelectedTeamId(null)
    setSchemaSaved(false)
  }

  function handleClearBracket() {
    setMatches((prev) => prev.map((m) => ({ ...m, teamAId: null, teamBId: null })))
    setSelectedTeamId(null)
    setSchemaSaved(false)
  }

  function handleSave() {
    onSaveSchema(bracketSize, matches, includeThirdPlace)
    setSchemaSaved(true)
    setTimeout(() => setSchemaSaved(false), 3000)
  }

  function handleDragStart(
    e: React.DragEvent,
    payload: DragPayload,
  ) {
    setDragged(payload)
    e.dataTransfer.effectAllowed = "move"
    e.dataTransfer.setData("text/plain", JSON.stringify(payload))
  }

  function handleDropOnSlot(
    e: React.DragEvent,
    targetMatchId: string,
    targetSide: SlotSide,
  ) {
    e.preventDefault()
    setDragOverKey(null)

    let payload = dragged
    if (!payload) {
      try {
        const raw = e.dataTransfer.getData("text/plain")
        if (raw) payload = JSON.parse(raw) as DragPayload
      } catch {}
    }

    if (payload?.teamId) {
      placeTeamInSlot(
        payload.teamId,
        targetMatchId,
        targetSide,
        payload.sourceMatchId,
        payload.sourceSide,
      )
    }
    setDragged(null)
  }

  function renderSlot(match: BracketMatchNode, side: SlotSide, slotLabel: string) {
    const teamId = match[side]
    const team = teamId ? teamMap.get(teamId) : null
    const dropKey = `${match.id}-${side}`
    const isOver = dragOverKey === dropKey
    const isClickTarget = Boolean(selectedTeamId)

    return (
      <div
        onDragOver={(e) => {
          e.preventDefault()
          e.dataTransfer.dropEffect = "move"
          if (dragOverKey !== dropKey) setDragOverKey(dropKey)
        }}
        onDragLeave={() => {
          if (dragOverKey === dropKey) setDragOverKey(null)
        }}
        onDrop={(e) => handleDropOnSlot(e, match.id, side)}
        onClick={() => {
          if (selectedTeamId) {
            placeTeamInSlot(selectedTeamId, match.id, side)
          }
        }}
        className={`group relative flex min-h-[48px] items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-all ${
          isOver
            ? "border-[#A60E13] bg-[#A60E13]/20 shadow-md shadow-[#A60E13]/25 scale-[1.01]"
            : team
              ? "border-[#2C2C32] bg-[#141417] hover:border-white/25"
              : isClickTarget
                ? "border-dashed border-[#A60E13]/70 bg-[#A60E13]/5 hover:bg-[#A60E13]/15 cursor-pointer"
                : "border-dashed border-[#27272C] bg-[#000000]/70 hover:border-[#3F3F46]"
        }`}
      >
        {team ? (
          <div
            draggable
            onDragStart={(e) =>
              handleDragStart(e, {
                teamId: team.id,
                sourceMatchId: match.id,
                sourceSide: side,
              })
            }
            onDragEnd={() => {
              setDragged(null)
              setDragOverKey(null)
            }}
            className="flex flex-1 min-w-0 items-center gap-2.5 cursor-grab active:cursor-grabbing"
          >
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-[10px] font-black text-white shadow-sm"
              style={{ backgroundColor: team.color || "#A60E13" }}
            >
              {team.code}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-sans text-xs font-bold text-white">
                {team.name}
              </p>
              <p className="truncate font-mono text-[10px] text-[#8E8E93]">
                {team.university}
              </p>
            </div>
          </div>
        ) : (
          <div className="flex flex-1 items-center gap-2 text-[#71717A]">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-dashed border-[#2E2E35] font-mono text-[10px]">
              +
            </span>
            <span className="font-mono text-[11px]">
              {isClickTarget ? `Click to place in ${slotLabel}` : `Drop team (${slotLabel})`}
            </span>
          </div>
        )}

        {team && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              handleRemoveFromSlot(match.id, side)
            }}
            title="Remove team from slot"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-transparent text-[#8E8E93] hover:border-[#A60E13]/50 hover:bg-[#A60E13]/15 hover:text-[#A60E13] transition cursor-pointer text-xs"
          >
            ✕
          </button>
        )}
      </div>
    )
  }

  // Downstream preview rounds for visual knockout tree completeness
  const downstreamRounds = useMemo(() => {
    const rounds: { title: string; count: number; prefix: string }[] = []
    if (bracketSize === 16) {
      rounds.push({ title: "Quarter-Finals", count: 4, prefix: "QF" })
      rounds.push({ title: "Semi-Finals", count: 2, prefix: "SF" })
      rounds.push({ title: "Grand Final", count: 1, prefix: "FINAL" })
    } else if (bracketSize === 8) {
      rounds.push({ title: "Semi-Finals", count: 2, prefix: "SF" })
      rounds.push({ title: "Grand Final", count: 1, prefix: "FINAL" })
    } else {
      rounds.push({ title: "Grand Final", count: 1, prefix: "FINAL" })
    }
    return rounds
  }, [bracketSize])

  return (
    <div className="space-y-5">
      {/* ---------------- TOP SCHEMA TOOLBAR ---------------- */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-2xl border border-[#1F1F24] bg-[#0A0A0A] p-4 sm:p-5 shadow-xl">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-[#A60E13]">
              Knockout Bracket Schema
            </span>
            <p className="text-xs text-[#8E8E93] mt-0.5">
              Drag teams from the right list into bracket slots, swap seeds directly, or auto-assign remaining spots.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Bracket Size Switcher */}
          <div className="flex items-center gap-1 rounded-xl border border-[#1F1F24] bg-[#000000] p-1 font-mono text-[11px]">
            <span className="px-2 text-[10px] uppercase text-[#8E8E93]">Format:</span>
            {([4, 8, 16] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => handleChangeBracketSize(sz)}
                className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${
                  bracketSize === sz
                    ? "bg-[#A60E13] text-white font-bold"
                    : "text-[#8E8E93] hover:text-white"
                }`}
              >
                {sz} Teams
              </button>
            ))}
          </div>

          {/* Third Place Playoff Toggle */}
          <label className="flex min-h-[38px] items-center gap-2 rounded-xl border border-[#1F1F24] bg-[#000000] px-3 py-1.5 font-mono text-[11px] text-white cursor-pointer">
            <input
              type="checkbox"
              checked={includeThirdPlace}
              onChange={(e) => {
                setIncludeThirdPlace(e.target.checked)
                setSchemaSaved(false)
              }}
              className="h-3.5 w-3.5 accent-[#A60E13] cursor-pointer"
            />
            <span>Include 3rd Place</span>
          </label>

          {/* Auto-Assign Remaining Button */}
          <button
            type="button"
            onClick={handleAutoAssignRemaining}
            disabled={emptySlots === 0 || unassignedTeams.length === 0}
            className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-500/50 bg-emerald-950/30 px-3.5 py-1.5 font-mono text-xs font-bold text-emerald-300 hover:bg-emerald-600 hover:text-white transition cursor-pointer active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <span>⚡</span>
            <span>Auto-Assign ({Math.min(emptySlots, unassignedTeams.length)})</span>
          </button>

          {/* Clear Bracket Button */}
          <button
            type="button"
            onClick={handleClearBracket}
            disabled={filledSlots === 0}
            className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#1F1F24] bg-[#141417] px-3 py-1.5 font-mono text-xs text-[#8E8E93] hover:border-[#A60E13] hover:text-white transition cursor-pointer active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <span>↺ Clear</span>
          </button>

          {/* Save Schema Button */}
          <button
            type="button"
            onClick={handleSave}
            className="flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#A60E13] px-4 py-1.5 font-mono text-xs font-bold uppercase tracking-wider text-white hover:bg-[#BF1218] transition cursor-pointer active:scale-95 shadow-md shadow-[#A60E13]/30"
          >
            <span>{schemaSaved ? "✓ Schema Saved" : "Save Schema"}</span>
          </button>
        </div>
      </div>

      {/* ---------------- MAIN WORKSPACE: BRACKET SCHEMA (LEFT) + TEAMS LIST (RIGHT) ---------------- */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT: DRAG & DROP TOURNAMENT BRACKET SCHEMA */}
        <section className="xl:col-span-8 rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-4 sm:p-6 shadow-xl overflow-x-auto">
          <div className="flex items-center justify-between border-b border-[#1F1F24] pb-3 mb-5">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#A60E13]/20 border border-[#A60E13]/40 text-xs">
                🏆
              </span>
              <h2 className="font-sans font-bold text-base sm:text-lg text-white">
                Tournament Bracket Tree
              </h2>
            </div>
            <span className="font-mono text-xs text-[#8E8E93]">
              Slots Filled:{" "}
              <strong className={filledSlots === totalSlots ? "text-emerald-400" : "text-white"}>
                {filledSlots} / {totalSlots}
              </strong>
            </span>
          </div>

          <div className="flex gap-6 min-w-[640px] items-stretch">
            {/* Round 1: Interactive Drop Slots */}
            <div className="flex-1 min-w-[260px] flex flex-col">
              <div className="mb-3 flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#A60E13]">
                  Round 1 · {getRoundOneLabel(bracketSize)}
                </span>
                <span className="font-mono text-[10px] text-[#8E8E93]">
                  {matches.length} Fixtures
                </span>
              </div>

              <div className="flex flex-1 flex-col justify-around gap-4">
                {matches.map((match) => (
                  <div
                    key={match.id}
                    className="rounded-2xl border border-[#1F1F24] bg-[#050507] p-3 space-y-2 shadow-inner"
                  >
                    <div className="flex items-center justify-between px-1">
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#A60E13]">
                        {match.label}
                      </span>
                      <span className="font-mono text-[9px] text-[#71717A] uppercase">
                        Match #{match.matchNumber}
                      </span>
                    </div>

                    {renderSlot(match, "teamAId", "Seed A")}

                    <div className="flex items-center gap-2 px-1">
                      <div className="h-px flex-1 bg-[#1F1F24]" />
                      <span className="font-mono text-[9px] font-bold text-[#71717A]">VS</span>
                      <div className="h-px flex-1 bg-[#1F1F24]" />
                    </div>

                    {renderSlot(match, "teamBId", "Seed B")}
                  </div>
                ))}
              </div>
            </div>

            {/* Subsequent Progression Rounds */}
            {downstreamRounds.map((round) => (
              <div
                key={round.title}
                className="w-[180px] shrink-0 flex flex-col"
              >
                <div className="mb-3">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#8E8E93]">
                    {round.title}
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-around gap-4">
                  {Array.from({ length: round.count }, (_, idx) => {
                    const isFinal = round.prefix === "FINAL"
                    return (
                      <div
                        key={`${round.prefix}-${idx}`}
                        className={`rounded-2xl border p-3 space-y-2 ${
                          isFinal
                            ? "border-[#A60E13]/50 bg-gradient-to-b from-[#A60E13]/15 to-[#050507] shadow-lg shadow-[#A60E13]/10"
                            : "border-[#1F1F24] bg-[#050507]/80"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={`font-mono text-[10px] font-bold uppercase ${
                              isFinal ? "text-[#A60E13]" : "text-[#8E8E93]"
                            }`}
                          >
                            {isFinal ? "🏆 Grand Final" : `${round.prefix} ${idx + 1}`}
                          </span>
                        </div>

                        <div className="rounded-lg border border-[#1F1F24] bg-[#000000]/60 px-2.5 py-2 font-mono text-[10px] text-[#71717A]">
                          Winner M{idx * 2 + 1}
                        </div>
                        <div className="rounded-lg border border-[#1F1F24] bg-[#000000]/60 px-2.5 py-2 font-mono text-[10px] text-[#71717A]">
                          Winner M{idx * 2 + 2}
                        </div>
                      </div>
                    )
                  })}

                  {round.prefix === "FINAL" && includeThirdPlace && (
                    <div className="rounded-2xl border border-amber-500/40 bg-amber-950/15 p-3 space-y-2">
                      <span className="font-mono text-[10px] font-bold uppercase text-amber-300 block">
                        🥉 3rd Place Playoff
                      </span>
                      <div className="rounded-lg border border-[#1F1F24] bg-[#000000]/60 px-2.5 py-2 font-mono text-[10px] text-[#71717A]">
                        Loser SF 1
                      </div>
                      <div className="rounded-lg border border-[#1F1F24] bg-[#000000]/60 px-2.5 py-2 font-mono text-[10px] text-[#71717A]">
                        Loser SF 2
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* RIGHT: ASSIGNED TEAMS LIST */}
        <aside className="xl:col-span-4 rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-4 sm:p-5 shadow-xl space-y-4">
          <div className="flex items-center justify-between border-b border-[#1F1F24] pb-3">
            <div>
              <h2 className="font-sans font-bold text-base text-white">
                Assigned Teams
              </h2>
              <p className="font-mono text-[10px] text-[#8E8E93] mt-0.5">
                {unassignedTeams.length} remaining · {placedTeamLocations.size} placed
              </p>
            </div>
            <span className="rounded-lg border border-[#1F1F24] bg-[#000000] px-2.5 py-1 font-mono text-xs font-bold text-white">
              {assignedTeams.length}
            </span>
          </div>

          {/* Search Assigned Teams */}
          <div>
            <input
              type="text"
              value={teamSearch}
              onChange={(e) => setTeamSearch(e.target.value)}
              placeholder="Filter teams or university..."
              className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2 text-xs text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
            />
          </div>

          {selectedTeamId && (
            <div className="flex items-center justify-between rounded-xl border border-[#A60E13]/50 bg-[#A60E13]/15 px-3 py-2 text-[11px] font-mono text-white">
              <span>
                Selected: <strong>{teamMap.get(selectedTeamId)?.name}</strong> — click any bracket slot
              </span>
              <button
                type="button"
                onClick={() => setSelectedTeamId(null)}
                className="text-[#A60E13] hover:text-white cursor-pointer ml-2 font-bold"
              >
                ✕
              </button>
            </div>
          )}

          {/* Teams List */}
          <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
            {filteredTeams.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#1F1F24] bg-[#000000] p-6 text-center space-y-3">
                <p className="font-mono text-xs text-[#8E8E93]">
                  {assignedTeams.length === 0
                    ? "No approved teams enrolled in this tournament yet. Enroll teams in Manage Teams first."
                    : "No teams match your search filter."}
                </p>
                {assignedTeams.length === 0 && onOpenManageTeams && (
                  <button
                    type="button"
                    onClick={onOpenManageTeams}
                    className="rounded-xl bg-[#A60E13] px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-white hover:bg-[#BF1218] transition cursor-pointer"
                  >
                    Go to Manage Teams →
                  </button>
                )}
              </div>
            ) : (
              filteredTeams.map((team) => {
                const placedIn = placedTeamLocations.get(team.id)
                const isSelected = selectedTeamId === team.id

                return (
                  <div
                    key={team.id}
                    draggable={!placedIn}
                    onDragStart={(e) => {
                      if (placedIn) return
                      handleDragStart(e, { teamId: team.id })
                    }}
                    onDragEnd={() => {
                      setDragged(null)
                      setDragOverKey(null)
                    }}
                    onClick={() => {
                      if (placedIn) return
                      setSelectedTeamId((prev) => (prev === team.id ? null : team.id))
                    }}
                    className={`flex items-center justify-between gap-3 rounded-2xl border p-3 transition-all ${
                      placedIn
                        ? "border-[#1F1F24] bg-[#050507] opacity-60 cursor-default"
                        : isSelected
                          ? "border-[#A60E13] bg-[#A60E13]/15 shadow-md shadow-[#A60E13]/20 cursor-pointer"
                          : "border-[#1F1F24] bg-[#111114] hover:border-[#A60E13]/60 hover:bg-[#16161B] cursor-grab active:cursor-grabbing"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {!placedIn && (
                        <span
                          className="font-mono text-xs text-[#52525B] select-none"
                          aria-hidden="true"
                        >
                          ⋮⋮
                        </span>
                      )}
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-mono text-[10px] font-black text-white shadow-sm"
                        style={{ backgroundColor: team.color || "#A60E13" }}
                      >
                        {team.code}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-sans text-xs font-bold text-white">
                          {team.name}
                        </p>
                        <p className="truncate font-mono text-[10px] text-[#8E8E93]">
                          {team.university}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      {placedIn ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-950/30 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-400">
                          ✓ {placedIn}
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-md border border-[#27272C] bg-[#000000] px-2 py-0.5 font-mono text-[10px] text-[#8E8E93]">
                          Drag
                        </span>
                      )}
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}
