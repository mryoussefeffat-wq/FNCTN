import { useCallback, useEffect, useMemo, useState } from "react"
import { useNavigate, useParams } from "react-router-dom"
import Logo from "./Logo"
import { fetchPublicTournamentSchedule } from "../services/publicService"
import { formatDateRange } from "../utils/adapters"
import type {
  PublicScheduleMatch,
  PublicTournamentScheduleResponse,
} from "../types/api"

type MatchStatusFilter = "all" | "live" | "completed" | "scheduled"

function formatMatchDateTime(match: PublicScheduleMatch): string {
  const parts: string[] = []
  if (match.date) {
    const parsed = new Date(`${match.date}T00:00:00`)
    if (!Number.isNaN(parsed.getTime())) {
      parts.push(
        parsed.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        }),
      )
    } else {
      parts.push(match.date)
    }
  }
  if (match.startTime) {
    parts.push(match.endTime ? `${match.startTime} – ${match.endTime}` : match.startTime)
  }
  return parts.length > 0 ? parts.join(" · ") : "Time TBD"
}

export default function PublicTournamentSchedulePage() {
  const { tournamentId } = useParams<{ tournamentId: string }>()
  const navigate = useNavigate()

  const [schedule, setSchedule] = useState<PublicTournamentScheduleResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<MatchStatusFilter>("all")

  const loadSchedule = useCallback(async () => {
    if (!tournamentId) {
      setError("Tournament not found.")
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const data = await fetchPublicTournamentSchedule(tournamentId)
      setSchedule(data)
    } catch (err) {
      const detail =
        err &&
        typeof err === "object" &&
        "detail" in err &&
        typeof (err as { detail: unknown }).detail === "string"
          ? (err as { detail: string }).detail
          : "This tournament schedule is unavailable or has not been published yet."
      setError(detail)
      setSchedule(null)
    } finally {
      setLoading(false)
    }
  }, [tournamentId])

  useEffect(() => {
    void loadSchedule()
  }, [loadSchedule])

  const allMatches = useMemo(
    () => (schedule?.rounds ?? []).flatMap((r) => r.matches),
    [schedule],
  )

  const filteredRounds = useMemo(() => {
    if (!schedule) return []
    if (statusFilter === "all") return schedule.rounds
    return schedule.rounds
      .map((round) => ({
        ...round,
        matches: round.matches.filter((m) => m.status === statusFilter),
      }))
      .filter((round) => round.matches.length > 0)
  }, [schedule, statusFilter])

  return (
    <div className="min-h-screen w-full bg-[#000000] font-sans text-white selection:bg-[#A60E13] selection:text-white">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-[#1F1F24] bg-[#000000]/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-8">
          <Logo size="text-2xl sm:text-3xl" onClick={() => navigate("/")} />

          <div className="flex items-center gap-2.5">
            {schedule && (
              <button
                type="button"
                onClick={() => void loadSchedule()}
                disabled={loading}
                className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#1F1F24] bg-[#0A0A0A] px-3.5 py-2 font-mono text-xs text-white transition hover:border-[#A60E13] hover:text-[#A60E13] cursor-pointer disabled:opacity-50"
              >
                <span>↻</span>
                <span className="hidden sm:inline">Refresh Scores</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate("/")}
              className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#1F1F24] bg-[#0A0A0A] px-4 py-2 font-mono text-xs font-bold text-white transition hover:border-[#A60E13] hover:text-[#A60E13] cursor-pointer"
            >
              <span>←</span>
              <span>Back to Website</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
        {loading && !schedule ? (
          <div className="space-y-6 animate-pulse">
            <div className="h-28 rounded-3xl border border-[#1F1F24] bg-[#0A0A0A]" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="h-40 rounded-2xl border border-[#1F1F24] bg-[#0A0A0A]" />
              <div className="h-40 rounded-2xl border border-[#1F1F24] bg-[#0A0A0A]" />
            </div>
          </div>
        ) : error || !schedule ? (
          <div className="mx-auto max-w-lg rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-8 text-center space-y-4">
            <span className="text-4xl block">🏟️</span>
            <h1 className="font-sans text-xl font-bold text-white">
              Tournament Schedule Unavailable
            </h1>
            <p className="text-xs text-[#8E8E93] leading-relaxed">
              {error || "This tournament could not be found or is not currently published."}
            </p>
            <button
              type="button"
              onClick={() => navigate("/")}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#A60E13] px-6 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-white hover:bg-[#BF1218] transition cursor-pointer"
            >
              ← Return to Tournaments
            </button>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Tournament Banner */}
            <div className="rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-6 sm:p-8 shadow-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-[#A60E13] px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-white">
                  {schedule.sport}
                </span>
                <span
                  className={`rounded-md border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                    schedule.statusCategory === "live"
                      ? "border-emerald-500/40 bg-emerald-950/40 text-emerald-300"
                      : schedule.statusCategory === "past"
                        ? "border-zinc-700 bg-zinc-900 text-zinc-300"
                        : "border-white/15 bg-[#1C1C1E] text-white"
                  }`}
                >
                  {schedule.statusCategory === "live"
                    ? "● Live Now"
                    : schedule.statusCategory === "past"
                      ? "Completed"
                      : "Upcoming"}
                </span>
                <span className="font-mono text-[10px] uppercase tracking-widest text-[#8E8E93]">
                  Schedule &amp; Scores
                </span>
              </div>

              <h1 className="mt-3 font-sans text-2xl sm:text-4xl font-bold text-white">
                {schedule.tournamentTitle}
              </h1>

              <div className="mt-3 flex flex-wrap items-center gap-3 font-mono text-xs text-[#8E8E93]">
                <span>📅 {formatDateRange(schedule.startDate, schedule.endDate)}</span>
                <span>·</span>
                <span>📍 {schedule.venue || "Venue TBD"}</span>
              </div>

              {schedule.champion && (
                <div className="mt-5 inline-flex items-center gap-3 rounded-2xl border border-amber-400/40 bg-amber-500/10 px-4 py-3">
                  <span className="text-xl">🏆</span>
                  <div>
                    <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300">
                      Tournament Champion
                    </span>
                    <span className="font-sans text-sm font-bold text-white">
                      {schedule.champion.name} · {schedule.champion.university}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Filter Bar */}
            {allMatches.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#1F1F24] bg-[#0A0A0A] p-1 font-mono text-xs">
                  {(["all", "live", "completed", "scheduled"] as MatchStatusFilter[]).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setStatusFilter(tab)}
                      className={`rounded-lg px-3.5 py-1.5 uppercase transition cursor-pointer ${
                        statusFilter === tab
                          ? "bg-[#A60E13] font-bold text-white"
                          : "text-[#8E8E93] hover:text-white"
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
                <span className="font-mono text-xs text-[#8E8E93]">
                  {allMatches.length} {allMatches.length === 1 ? "fixture" : "fixtures"}
                </span>
              </div>
            )}

            {/* Rounds & Scorecards */}
            {allMatches.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-[#1F1F24] bg-[#0A0A0A] p-12 text-center space-y-3">
                <span className="text-3xl block">📅</span>
                <h2 className="font-sans text-lg font-bold text-white">
                  Schedule &amp; Scores Coming Soon
                </h2>
                <p className="mx-auto max-w-md text-xs text-[#8E8E93] leading-relaxed">
                  Match fixtures and live scores for this tournament have not been published yet.
                  Check back closer to kickoff.
                </p>
              </div>
            ) : filteredRounds.length === 0 ? (
              <div className="rounded-2xl border border-[#1F1F24] bg-[#0A0A0A] p-10 text-center space-y-2">
                <p className="text-sm font-semibold text-white">
                  No {statusFilter} matches right now
                </p>
                <button
                  type="button"
                  onClick={() => setStatusFilter("all")}
                  className="font-mono text-xs text-[#A60E13] hover:underline cursor-pointer"
                >
                  Show all matches
                </button>
              </div>
            ) : (
              <div className="space-y-8">
                {filteredRounds.map((round) => (
                  <section key={round.roundNumber} className="space-y-3.5">
                    <div className="flex items-center gap-3">
                      <span className="rounded-lg border border-[#A60E13]/40 bg-[#A60E13]/15 px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#A60E13]">
                        Round {round.roundNumber}
                      </span>
                      <h2 className="font-sans text-lg sm:text-xl font-bold text-white">
                        {round.title}
                      </h2>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {round.matches.map((match) => {
                        const showScore = match.status === "live" || match.status === "completed"
                        const teamAWon = match.winnerSlot === "teamA"
                        const teamBWon = match.winnerSlot === "teamB"

                        return (
                          <div
                            key={match.matchId}
                            className="rounded-2xl border border-[#1F1F24] bg-[#0A0A0A] p-4 sm:p-5 space-y-3.5"
                          >
                            {/* Match Meta Top Row */}
                            <div className="flex items-center justify-between gap-2 border-b border-[#1F1F24] pb-2.5 font-mono text-[10px]">
                              <span className="font-bold uppercase text-[#8E8E93]">
                                {match.label}
                              </span>
                              <span
                                className={`rounded-md border px-2 py-0.5 font-bold uppercase ${
                                  match.status === "live"
                                    ? "border-emerald-500/40 bg-emerald-950/50 text-emerald-300 animate-pulse"
                                    : match.status === "completed"
                                      ? "border-[#A60E13]/40 bg-[#A60E13]/15 text-white"
                                      : match.status === "postponed" || match.status === "cancelled"
                                        ? "border-amber-400/40 bg-amber-500/10 text-amber-300"
                                        : "border-[#1F1F24] bg-[#000000] text-[#8E8E93]"
                                }`}
                              >
                                {match.status === "live"
                                  ? "● Live"
                                  : match.status === "completed"
                                    ? "Final"
                                    : match.status}
                              </span>
                            </div>

                            {/* Scoreboard Rows */}
                            <div className="space-y-2">
                              {/* Team A */}
                              <div
                                className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${
                                  teamAWon
                                    ? "border-emerald-500/40 bg-emerald-950/20"
                                    : "border-[#1F1F24] bg-[#000000]"
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span
                                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-[10px] font-bold text-white"
                                    style={{ backgroundColor: match.teamA?.color || "#1F1F24" }}
                                  >
                                    {match.teamA?.code || "TBD"}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-semibold text-white">
                                      {match.teamA?.name || match.placeholderA}
                                    </p>
                                    {match.teamA?.university && (
                                      <p className="truncate font-mono text-[10px] text-[#8E8E93]">
                                        {match.teamA.university}
                                      </p>
                                    )}
                                  </div>
                                </div>
                                <span className="font-mono text-lg font-black text-white">
                                  {showScore ? match.scoreA : "—"}
                                </span>
                              </div>

                              {/* Team B */}
                              <div
                                className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${
                                  teamBWon
                                    ? "border-emerald-500/40 bg-emerald-950/20"
                                    : "border-[#1F1F24] bg-[#000000]"
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span
                                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-[10px] font-bold text-white"
                                    style={{ backgroundColor: match.teamB?.color || "#1F1F24" }}
                                  >
                                    {match.teamB?.code || "TBD"}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-semibold text-white">
                                      {match.teamB?.name || match.placeholderB}
                                    </p>
                                    {match.teamB?.university && (
                                      <p className="truncate font-mono text-[10px] text-[#8E8E93]">
                                        {match.teamB.university}
                                      </p>
                                    )}
                                  </div>
                                </div>
                                <span className="font-mono text-lg font-black text-white">
                                  {showScore ? match.scoreB : "—"}
                                </span>
                              </div>
                            </div>

                            {/* Schedule & Venue Footer */}
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 font-mono text-[11px] text-[#8E8E93]">
                              <span>🕒 {formatMatchDateTime(match)}</span>
                              {match.venue && <span className="truncate">📍 {match.venue}</span>}
                            </div>

                            {match.note && (
                              <p className="rounded-lg border border-[#1F1F24] bg-[#000000] px-3 py-1.5 font-mono text-[10px] text-amber-300">
                                Note: {match.note}
                              </p>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  )
}
