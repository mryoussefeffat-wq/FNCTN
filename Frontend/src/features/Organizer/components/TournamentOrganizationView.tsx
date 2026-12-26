import { useState, useEffect, useMemo } from "react"
import type {
  MatchScheduleApiItem,
  SaveTournamentScheduleApiPayload,
} from "../../../services/organizerService"

interface TournamentOrganizationViewProps {
  tournamentId: string
  defaultVenue: string
  matches: MatchScheduleApiItem[]
  loading?: boolean
  isSaving?: boolean
  error?: string | null
  onSaveSchedule: (payload: SaveTournamentScheduleApiPayload) => Promise<void>
}

export default function TournamentOrganizationView({
  tournamentId,
  defaultVenue,
  matches,
  loading = false,
  isSaving = false,
  error = null,
  onSaveSchedule,
}: TournamentOrganizationViewProps) {
  const [scheduleMap, setScheduleMap] = useState<
    Record<string, { date: string; startTime: string; endTime: string; venue: string }>
  >({})
  const [stageFilter, setStageFilter] = useState<string>("ALL")
  const [savedSuccess, setSavedSuccess] = useState(false)

  useEffect(() => {
    const next: Record<string, { date: string; startTime: string; endTime: string; venue: string }> = {}
    for (const m of matches) {
      next[m.matchId] = {
        date: m.date || "",
        startTime: m.startTime || "",
        endTime: m.endTime || "",
        venue: m.venue || defaultVenue,
      }
    }
    setScheduleMap(next)
    setStageFilter("ALL")
    setSavedSuccess(false)
  }, [tournamentId, matches, defaultVenue])

  const stages = useMemo(() => {
    const unique: string[] = []
    for (const m of matches) {
      if (!unique.includes(m.stage)) unique.push(m.stage)
    }
    return unique
  }, [matches])

  const visibleMatches = useMemo(
    () => (stageFilter === "ALL" ? matches : matches.filter((m) => m.stage === stageFilter)),
    [matches, stageFilter],
  )

  const scheduledCount = useMemo(() => {
    return matches.filter((m) => {
      const s = scheduleMap[m.matchId]
      return Boolean(s && s.date && s.startTime && s.endTime && s.venue.trim())
    }).length
  }, [matches, scheduleMap])

  function handleFieldChange(
    matchId: string,
    field: "date" | "startTime" | "endTime" | "venue",
    value: string,
  ) {
    setScheduleMap((prev) => ({
      ...prev,
      [matchId]: {
        ...(prev[matchId] || { date: "", startTime: "", endTime: "", venue: defaultVenue }),
        [field]: value,
      },
    }))
    setSavedSuccess(false)
  }

  function handleApplyDefaultVenue() {
    setScheduleMap((prev) => {
      const next = { ...prev }
      for (const m of matches) {
        if (!next[m.matchId]?.venue?.trim()) {
          next[m.matchId] = {
            ...(next[m.matchId] || { date: "", startTime: "", endTime: "", venue: "" }),
            venue: defaultVenue,
          }
        }
      }
      return next
    })
    setSavedSuccess(false)
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    const payload: SaveTournamentScheduleApiPayload = {
      schedules: matches.map((m) => {
        const s = scheduleMap[m.matchId] || { date: "", startTime: "", endTime: "", venue: "" }
        return {
          matchId: m.matchId,
          date: s.date,
          startTime: s.startTime,
          endTime: s.endTime,
          venue: s.venue,
        }
      }),
    }
    try {
      await onSaveSchedule(payload)
      setSavedSuccess(true)
      setTimeout(() => setSavedSuccess(false), 3000)
    } catch {
      // Error surfaced via parent error banner
    }
  }

  if (loading && matches.length === 0) {
    return (
      <div className="rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-12 text-center font-mono text-xs text-[#8E8E93]">
        Loading match schedule...
      </div>
    )
  }

  return (
    <form onSubmit={handleSave} className="space-y-5">
      {error && (
        <div className="rounded-xl border border-[#A60E13]/60 bg-[#A60E13]/15 px-4 py-3 font-mono text-xs text-[#FF6B70]">
          ⚠️ {error}
        </div>
      )}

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
              className={scheduledCount === matches.length && matches.length > 0 ? "text-emerald-400" : "text-white"}
            >
              {scheduledCount} / {matches.length}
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
            disabled={isSaving}
            className="flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#A60E13] px-4 py-1.5 font-mono text-xs font-bold uppercase tracking-wider text-white hover:bg-[#BF1218] transition cursor-pointer active:scale-95 shadow-md shadow-[#A60E13]/30 disabled:opacity-60"
          >
            <span>
              {isSaving ? "Saving..." : savedSuccess ? "✓ Schedule Saved" : "Save Schedule"}
            </span>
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
          All Fixtures ({matches.length})
        </button>

        {stages.map((stage) => {
          const count = matches.filter((m) => m.stage === stage).length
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
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#1F1F24] pb-3 mb-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="rounded-lg bg-[#A60E13]/20 border border-[#A60E13]/40 px-2.5 py-0.5 font-mono text-[10px] font-black uppercase text-[#A60E13]">
                    {match.label}
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#8E8E93]">
                    {match.stage}
                  </span>

                  <div className="flex items-center gap-2 text-sm font-sans font-bold text-white">
                    <span>{match.teamAName || "TBD (Seed A)"}</span>
                    <span className="font-mono text-[10px] text-[#A60E13] px-1">VS</span>
                    <span>{match.teamBName || "TBD (Seed B)"}</span>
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
