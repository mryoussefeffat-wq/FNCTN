import { useCallback, useEffect, useMemo, useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import Logo from "./Logo"
import { fetchPublicMatchCenter } from "../services/publicService"
import type {
  PublicGroupStandingTable,
  PublicKnockoutBracket,
  PublicMatchCenterMatch,
  PublicMatchCenterResponse,
  PublicMatchStatusBucket,
} from "../types/api"

type MatchCenterTab = "matches" | "standings" | "bracket"
type MatchFilterOption = "all" | PublicMatchStatusBucket

function formatDateHeading(dateStr: string | null): string {
  if (!dateStr) return "Date TBD"
  const parsed = new Date(`${dateStr}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return dateStr
  const today = new Date()
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`
  if (dateStr === todayIso) {
    return `Today · ${parsed.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
  }
  return parsed.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  })
}

function formatDateRange(start: string | null, end: string | null): string {
  if (!start && !end) return "Dates TBD"
  const fmt = (iso: string) => {
    const d = new Date(iso.includes("T") ? iso : `${iso}T00:00:00`)
    if (Number.isNaN(d.getTime())) return iso.slice(0, 10)
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
  }
  if (start && end && start.slice(0, 10) !== end.slice(0, 10)) {
    return `${fmt(start)} – ${fmt(end)}`
  }
  return fmt(start || end!)
}

function getBucketBadge(match: PublicMatchCenterMatch): {
  label: string
  classes: string
  pulse: boolean
} {
  if (match.status === "ongoing") {
    return {
      label: match.rawStatus === "halftime" ? "Halftime" : "Ongoing",
      classes: "border-[#A60E13] bg-[#A60E13]/20 text-white",
      pulse: true,
    }
  }
  if (match.status === "past") {
    return {
      label: "Final",
      classes: "border-emerald-500/40 bg-emerald-950/40 text-emerald-300",
      pulse: false,
    }
  }
  if (match.rawStatus === "postponed") {
    return {
      label: "Postponed",
      classes: "border-amber-500/40 bg-amber-950/40 text-amber-300",
      pulse: false,
    }
  }
  return {
    label: "Upcoming",
    classes: "border-[#27272C] bg-[#141418] text-[#A1A1AA]",
    pulse: false,
  }
}

function MatchCard({
  match,
  showTournamentLink,
  onSelectTournament,
}: {
  match: PublicMatchCenterMatch
  showTournamentLink: boolean
  onSelectTournament: (tournamentId: string) => void
}) {
  const badge = getBucketBadge(match)
  const aWon = match.status === "past" && match.winnerSlot === "teamA"
  const bWon = match.status === "past" && match.winnerSlot === "teamB"
  const showScore = match.status === "ongoing" || match.status === "past"
  const hasPenalties =
    match.penaltyScoreA !== null &&
    match.penaltyScoreA !== undefined &&
    match.penaltyScoreB !== null &&
    match.penaltyScoreB !== undefined

  return (
    <div
      className={`rounded-2xl border p-4 transition ${
        match.status === "ongoing"
          ? "border-[#A60E13]/70 bg-gradient-to-b from-[#A60E13]/10 to-[#0A0A0A] shadow-lg shadow-[#A60E13]/10"
          : match.isThirdPlace
            ? "border-amber-500/35 bg-[#0A0A0A]"
            : "border-[#1F1F24] bg-[#0A0A0A]"
      }`}
    >
      {/* Top Meta Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1F1F24] pb-2.5 mb-3">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="rounded bg-[#141418] border border-[#27272C] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-white">
            {match.stage}
          </span>
          {match.label && match.label !== match.stage && (
            <span className="font-mono text-[10px] text-[#8E8E93]">
              {match.label}
            </span>
          )}
          {showTournamentLink && (
            <button
              type="button"
              onClick={() => onSelectTournament(match.tournamentId)}
              className="rounded border border-[#A60E13]/30 bg-[#A60E13]/10 px-2 py-0.5 font-mono text-[10px] font-bold text-[#FF8A8E] hover:bg-[#A60E13] hover:text-white transition cursor-pointer truncate max-w-[200px]"
            >
              {match.tournamentTitle}
            </button>
          )}
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold uppercase shrink-0 ${badge.classes}`}
        >
          {badge.pulse && (
            <span className="h-1.5 w-1.5 rounded-full bg-[#A60E13] animate-ping" />
          )}
          <span>{badge.label}</span>
        </span>
      </div>

      {/* Teams & Scoreboard */}
      <div className="space-y-2">
        {/* Team A */}
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 ${
            aWon
              ? "border-emerald-500/40 bg-emerald-950/20"
              : "border-[#1F1F24] bg-[#050507]"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {match.teamA ? (
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-[10px] font-black text-white shadow-sm"
                style={{ backgroundColor: match.teamA.color || "#A60E13" }}
              >
                {match.teamA.code}
              </span>
            ) : (
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-dashed border-[#2E2E35] font-mono text-[10px] text-[#71717A]">
                ?
              </span>
            )}
            <div className="min-w-0">
              <p
                className={`truncate text-sm ${
                  aWon
                    ? "font-bold text-emerald-300"
                    : match.teamA
                      ? "font-semibold text-white"
                      : "italic text-[#71717A]"
                }`}
              >
                {match.teamA?.name || match.placeholderA}
              </p>
              {match.teamA?.university && (
                <p className="truncate font-mono text-[10px] text-[#8E8E93]">
                  {match.teamA.university}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 font-mono">
            {showScore ? (
              <>
                <span
                  className={`text-lg font-black ${
                    aWon ? "text-emerald-400" : "text-white"
                  }`}
                >
                  {match.scoreA}
                </span>
                {hasPenalties && (
                  <span className="text-xs text-[#8E8E93]">({match.penaltyScoreA})</span>
                )}
              </>
            ) : (
              <span className="text-xs text-[#52525B]">–</span>
            )}
          </div>
        </div>

        {/* Team B */}
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 ${
            bWon
              ? "border-emerald-500/40 bg-emerald-950/20"
              : "border-[#1F1F24] bg-[#050507]"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {match.teamB ? (
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-[10px] font-black text-white shadow-sm"
                style={{ backgroundColor: match.teamB.color || "#1D4ED8" }}
              >
                {match.teamB.code}
              </span>
            ) : (
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-dashed border-[#2E2E35] font-mono text-[10px] text-[#71717A]">
                ?
              </span>
            )}
            <div className="min-w-0">
              <p
                className={`truncate text-sm ${
                  bWon
                    ? "font-bold text-emerald-300"
                    : match.teamB
                      ? "font-semibold text-white"
                      : "italic text-[#71717A]"
                }`}
              >
                {match.teamB?.name || match.placeholderB}
              </p>
              {match.teamB?.university && (
                <p className="truncate font-mono text-[10px] text-[#8E8E93]">
                  {match.teamB.university}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 font-mono">
            {showScore ? (
              <>
                <span
                  className={`text-lg font-black ${
                    bWon ? "text-emerald-400" : "text-white"
                  }`}
                >
                  {match.scoreB}
                </span>
                {hasPenalties && (
                  <span className="text-xs text-[#8E8E93]">({match.penaltyScoreB})</span>
                )}
              </>
            ) : (
              <span className="text-xs text-[#52525B]">–</span>
            )}
          </div>
        </div>
      </div>

      {/* Footer Meta: Time, Venue, Organizer Note */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#1F1F24] pt-2.5 font-mono text-[11px] text-[#8E8E93]">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {match.startTime && (
            <span>
              🕒 {match.startTime}
              {match.endTime ? `–${match.endTime}` : ""}
            </span>
          )}
          {match.venue && <span className="truncate">📍 {match.venue}</span>}
          {!match.startTime && !match.venue && <span>Schedule TBD</span>}
        </div>

        {match.note && (
          <span className="rounded-md border border-[#A60E13]/35 bg-[#A60E13]/10 px-2 py-0.5 text-[10px] font-bold text-white">
            {match.note}
          </span>
        )}
      </div>
    </div>
  )
}

function StandingsViewSection({
  standings,
  pointsWin,
  pointsDraw,
  pointsLoss,
}: {
  standings: PublicGroupStandingTable[]
  pointsWin: number
  pointsDraw: number
  pointsLoss: number
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#1F1F24] bg-[#0A0A0A] px-4 py-3 font-mono text-xs text-[#8E8E93]">
        <span>Standings are automatically calculated from completed group matches.</span>
        <span className="rounded-lg border border-[#1F1F24] bg-[#000000] px-2.5 py-1 text-white">
          Win: <strong className="text-emerald-400">{pointsWin}</strong> · Draw:{" "}
          <strong className="text-amber-300">{pointsDraw}</strong> · Loss:{" "}
          <strong className="text-[#A1A1AA]">{pointsLoss}</strong>
        </span>
      </div>

      {standings.map((group) => (
        <div
          key={group.groupId}
          className="overflow-hidden rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-[#1F1F24] px-5 py-3.5">
            <h3 className="font-sans text-base sm:text-lg font-bold text-white">
              {group.groupName}
            </h3>
            <span className="font-mono text-[11px] text-[#8E8E93]">
              {group.rows.length} {group.rows.length === 1 ? "Team" : "Teams"}
            </span>
          </div>

          {group.rows.length === 0 ? (
            <div className="p-8 text-center font-mono text-xs text-[#8E8E93]">
              Teams have not been assigned to this group yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[540px]">
                <thead>
                  <tr className="border-b border-[#1F1F24] bg-[#050507] font-mono text-[10px] uppercase tracking-wider text-[#8E8E93]">
                    <th className="py-3 pl-5 pr-2 w-10">#</th>
                    <th className="py-3 px-2">Team</th>
                    <th className="py-3 px-2 text-center">P</th>
                    <th className="py-3 px-2 text-center">W</th>
                    <th className="py-3 px-2 text-center">D</th>
                    <th className="py-3 px-2 text-center">L</th>
                    <th className="py-3 px-2 text-center">PF/GF</th>
                    <th className="py-3 px-2 text-center">PA/GA</th>
                    <th className="py-3 px-2 text-center">Diff</th>
                    <th className="py-3 pl-2 pr-5 text-right text-white">Pts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1F1F24]/70 text-xs">
                  {group.rows.map((row) => (
                    <tr
                      key={row.teamId}
                      className="hover:bg-[#111115] transition-colors"
                    >
                      <td className="py-3 pl-5 pr-2 font-mono font-bold text-[#8E8E93]">
                        {row.rank}
                      </td>
                      <td className="py-3 px-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-[10px] font-black text-white"
                            style={{ backgroundColor: row.color || "#A60E13" }}
                          >
                            {row.code}
                          </span>
                          <div className="min-w-0">
                            <p className="font-sans font-semibold text-white truncate">
                              {row.teamName}
                            </p>
                            <p className="font-mono text-[10px] text-[#8E8E93] truncate">
                              {row.university}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-2 text-center font-mono text-white">
                        {row.played}
                      </td>
                      <td className="py-3 px-2 text-center font-mono text-emerald-400">
                        {row.won}
                      </td>
                      <td className="py-3 px-2 text-center font-mono text-[#A1A1AA]">
                        {row.drawn}
                      </td>
                      <td className="py-3 px-2 text-center font-mono text-[#FF6B70]">
                        {row.lost}
                      </td>
                      <td className="py-3 px-2 text-center font-mono text-[#A1A1AA]">
                        {row.scored}
                      </td>
                      <td className="py-3 px-2 text-center font-mono text-[#A1A1AA]">
                        {row.conceded}
                      </td>
                      <td
                        className={`py-3 px-2 text-center font-mono font-semibold ${
                          row.diff > 0
                            ? "text-emerald-400"
                            : row.diff < 0
                              ? "text-[#FF6B70]"
                              : "text-[#8E8E93]"
                        }`}
                      >
                        {row.diff > 0 ? `+${row.diff}` : row.diff}
                      </td>
                      <td className="py-3 pl-2 pr-5 text-right font-mono text-sm font-black text-white">
                        {row.points}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

function KnockoutBracketSection({
  bracket,
}: {
  bracket: PublicKnockoutBracket
}) {
  const [mobileRoundIdx, setMobileRoundIdx] = useState(0)

  const mobileTabs = useMemo(() => {
    const items: { key: string; title: string; matches: PublicMatchCenterMatch[] }[] =
      bracket.rounds.map((r) => ({
        key: `round-${r.roundNumber}`,
        title: r.title,
        matches: r.matches,
      }))
    if (bracket.thirdPlaceMatch) {
      items.push({
        key: "third-place",
        title: "Third Place",
        matches: [bracket.thirdPlaceMatch],
      })
    }
    return items
  }, [bracket])

  useEffect(() => {
    setMobileRoundIdx(0)
  }, [bracket.rounds.length, bracket.thirdPlaceMatch?.matchId])

  const activeMobileTab = mobileTabs[mobileRoundIdx] || mobileTabs[0] || null

  return (
    <div className="space-y-6">
      {/* Champion Banner */}
      {bracket.champion && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-3xl border border-emerald-500/50 bg-gradient-to-r from-emerald-950/40 via-[#0A0A0A] to-[#0A0A0A] p-5 shadow-xl">
          <div className="flex items-center gap-3.5">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-500/40 bg-emerald-950/50 text-2xl">
              🏆
            </span>
            <div>
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-emerald-400">
                Tournament Champion
              </span>
              <h3 className="font-sans text-xl font-black text-white">
                {bracket.champion.name}
              </h3>
              <p className="font-mono text-xs text-[#8E8E93]">
                {bracket.champion.university}
              </p>
            </div>
          </div>
          <span
            className="self-start sm:self-center rounded-xl px-3 py-1.5 font-mono text-xs font-black text-white shadow"
            style={{ backgroundColor: bracket.champion.color || "#A60E13" }}
          >
            {bracket.champion.code}
          </span>
        </div>
      )}

      {/* DESKTOP (md+): Round-by-Round Visual Bracket Tree */}
      <div className="hidden md:block rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-6 shadow-xl overflow-x-auto">
        <div className="flex gap-6 min-w-[680px] items-stretch">
          {bracket.rounds.map((round) => (
            <div key={round.roundNumber} className="flex-1 min-w-[245px] flex flex-col">
              <div className="mb-3.5 flex items-center justify-between border-b border-[#1F1F24] pb-2">
                <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-[#A60E13]">
                  {round.title}
                </span>
                <span className="font-mono text-[10px] text-[#71717A]">
                  {round.matches.length} {round.matches.length === 1 ? "Match" : "Matches"}
                </span>
              </div>
              <div className="flex flex-1 flex-col justify-around gap-4">
                {round.matches.map((m) => (
                  <MatchCard
                    key={m.matchId}
                    match={m}
                    showTournamentLink={false}
                    onSelectTournament={() => {}}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Third Place Match (Desktop) */}
        {bracket.thirdPlaceMatch && (
          <div className="mt-6 border-t border-[#1F1F24] pt-5">
            <div className="mb-3 flex items-center gap-2">
              <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-amber-300">
                🥉 Third Place Playoff
              </span>
            </div>
            <div className="max-w-sm">
              <MatchCard
                match={bracket.thirdPlaceMatch}
                showTournamentLink={false}
                onSelectTournament={() => {}}
              />
            </div>
          </div>
        )}
      </div>

      {/* MOBILE (<md): Round Tabs so nothing clips */}
      <div className="md:hidden space-y-4">
        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
          {mobileTabs.map((tab, idx) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setMobileRoundIdx(idx)}
              className={`shrink-0 rounded-xl border px-3.5 py-2 font-mono text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                mobileRoundIdx === idx
                  ? "border-[#A60E13] bg-[#A60E13] text-white"
                  : "border-[#1F1F24] bg-[#0A0A0A] text-[#8E8E93]"
              }`}
            >
              {tab.title}
            </button>
          ))}
        </div>

        {activeMobileTab && (
          <div className="space-y-3">
            {activeMobileTab.matches.map((m) => (
              <MatchCard
                key={m.matchId}
                match={m}
                showTournamentLink={false}
                onSelectTournament={() => {}}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default function MatchCenterPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const tournamentIdParam = searchParams.get("tournament") || null

  const [data, setData] = useState<PublicMatchCenterResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [notFoundError, setNotFoundError] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<MatchCenterTab>("matches")
  const [statusFilter, setStatusFilter] = useState<MatchFilterOption>("all")
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null)

  // Always reset active tab to Matches when switching tournaments or back to All Tournaments
  useEffect(() => {
    setActiveTab("matches")
  }, [tournamentIdParam])

  const loadMatchCenter = useCallback(
    async (bypassCache = false, silent = false) => {
      if (silent) {
        setRefreshing(true)
      } else {
        setLoading(true)
      }
      setErrorMessage(null)
      setNotFoundError(false)
      try {
        const res = await fetchPublicMatchCenter(
          { tournamentId: tournamentIdParam },
          bypassCache,
        )
        setData(res)
        setLastUpdatedAt(new Date())
      } catch (err: unknown) {
        const status =
          err && typeof err === "object" && "status" in err
            ? Number((err as { status: unknown }).status)
            : 0
        if (status === 404 && tournamentIdParam) {
          setNotFoundError(true)
          setData(null)
        } else {
          const detail =
            err &&
            typeof err === "object" &&
            "detail" in err &&
            typeof (err as { detail: unknown }).detail === "string"
              ? (err as { detail: string }).detail
              : "Unable to load Match Center right now."
          setErrorMessage(detail)
        }
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [tournamentIdParam],
  )

  useEffect(() => {
    void loadMatchCenter(false, false)
  }, [loadMatchCenter])

  // Visibility-aware 60s polling ONLY when at least one ongoing match exists
  const hasOngoing = Boolean(data?.hasOngoingMatches)
  useEffect(() => {
    if (!hasOngoing) return

    let intervalId: number | null = null

    const startTimer = () => {
      if (intervalId !== null) return
      intervalId = window.setInterval(() => {
        if (document.visibilityState === "visible") {
          void loadMatchCenter(true, true)
        }
      }, 60_000)
    }

    const stopTimer = () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId)
        intervalId = null
      }
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        startTimer()
      } else {
        stopTimer()
      }
    }

    if (document.visibilityState === "visible") {
      startTimer()
    }
    document.addEventListener("visibilitychange", handleVisibilityChange)

    return () => {
      stopTimer()
      document.removeEventListener("visibilitychange", handleVisibilityChange)
    }
  }, [hasOngoing, loadMatchCenter])

  const isSingleTournament = Boolean(tournamentIdParam && data?.selectedTournament)
  const hasGroups = Boolean(isSingleTournament && (data?.standings?.length ?? 0) > 0)
  const hasKnockout = Boolean(
    isSingleTournament &&
      data?.bracket &&
      (data.bracket.rounds.length > 0 || Boolean(data.bracket.thirdPlaceMatch)),
  )

  // Defensive tab guard if data updates and a tab becomes unavailable
  const effectiveTab: MatchCenterTab =
    activeTab === "standings" && !hasGroups
      ? "matches"
      : activeTab === "bracket" && !hasKnockout
        ? "matches"
        : activeTab

  const allMatches = data?.matches ?? []
  const countsByBucket = useMemo(
    () => ({
      all: allMatches.length,
      ongoing: allMatches.filter((m) => m.status === "ongoing").length,
      upcoming: allMatches.filter((m) => m.status === "upcoming").length,
      past: allMatches.filter((m) => m.status === "past").length,
    }),
    [allMatches],
  )

  const filteredMatches = useMemo(() => {
    if (statusFilter === "all") return allMatches
    return allMatches.filter((m) => m.status === statusFilter)
  }, [allMatches, statusFilter])

  // Group filtered matches by date heading
  const groupedMatches = useMemo(() => {
    const groups: { key: string; heading: string; matches: PublicMatchCenterMatch[] }[] = []
    const byKey = new Map<string, PublicMatchCenterMatch[]>()
    for (const m of filteredMatches) {
      const k = m.date || "__tbd__"
      if (!byKey.has(k)) {
        byKey.set(k, [])
      }
      byKey.get(k)!.push(m)
    }
    for (const [key, list] of byKey.entries()) {
      groups.push({
        key,
        heading: formatDateHeading(key === "__tbd__" ? null : key),
        matches: list,
      })
    }
    return groups
  }, [filteredMatches])

  function handleSelectTournament(nextId: string) {
    if (!nextId) {
      setSearchParams({})
    } else {
      setSearchParams({ tournament: nextId })
    }
  }

  return (
    <div className="min-h-screen w-full bg-[#000000] font-sans text-white selection:bg-[#A60E13] selection:text-white pb-20">
      {/* ---------------- STICKY HEADER ---------------- */}
      <header className="sticky top-0 z-40 border-b border-[#1F1F24] bg-[#000000]/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3.5 sm:px-8">
          <div className="flex items-center gap-3">
            <Logo size="text-2xl sm:text-3xl" onClick={() => navigate("/")} />
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-[#A60E13]/40 bg-[#A60E13]/15 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white">
              Match Center
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => navigate("/")}
              className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#1F1F24] bg-[#0A0A0A] px-3.5 py-1.5 font-mono text-xs text-[#8E8E93] hover:border-white hover:text-white transition cursor-pointer"
            >
              <span>← Website</span>
            </button>
            <button
              type="button"
              onClick={() => navigate("/signup/athlete")}
              className="flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#A60E13] px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#BF1218] transition cursor-pointer"
            >
              <span className="hidden sm:inline">Athlete Sign Up</span>
              <span className="sm:hidden">Sign Up</span>
            </button>
          </div>
        </div>
      </header>

      {/* ---------------- MAIN CONTENT ---------------- */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-8 sm:py-8 space-y-6">
        {/* Page Title & Refresh Controls */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#1F1F24] pb-5">
          <div>
            <span className="font-mono text-xs font-bold uppercase tracking-widest text-[#A60E13]">
              Official Collegiate Scores &amp; Brackets
            </span>
            <h1 className="mt-1 font-sans text-2xl sm:text-4xl font-black tracking-tight text-white">
              {isSingleTournament
                ? data!.selectedTournament!.title
                : "FNCTN Match Center"}
            </h1>
            {isSingleTournament && data?.selectedTournament ? (
              <div className="mt-2 flex flex-wrap items-center gap-2.5 font-mono text-xs text-[#8E8E93]">
                <span className="rounded bg-[#A60E13] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                  {data.selectedTournament.sport}
                </span>
                <span>
                  📅{" "}
                  {formatDateRange(
                    data.selectedTournament.startDate,
                    data.selectedTournament.endDate,
                  )}
                </span>
                {data.selectedTournament.venue && (
                  <span>📍 {data.selectedTournament.venue}</span>
                )}
              </div>
            ) : (
              <p className="mt-1.5 text-xs sm:text-sm text-[#8E8E93]">
                Follow official match results, standings tables, and knockout brackets across all published Egyptian university tournaments.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {lastUpdatedAt && (
              <span className="font-mono text-[11px] text-[#71717A]">
                Updated{" "}
                {lastUpdatedAt.toLocaleTimeString("en-US", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
                {hasOngoing ? " · Auto-refresh 60s" : ""}
              </span>
            )}
            <button
              type="button"
              disabled={loading || refreshing}
              onClick={() => void loadMatchCenter(true, true)}
              className="flex min-h-[40px] items-center gap-2 rounded-xl border border-[#1F1F24] bg-[#0A0A0A] px-4 py-2 font-mono text-xs font-bold text-white hover:border-[#A60E13] hover:text-[#A60E13] transition cursor-pointer disabled:opacity-50"
            >
              <span className={refreshing ? "animate-spin inline-block" : ""}>↻</span>
              <span>{refreshing ? "Refreshing..." : "Refresh"}</span>
            </button>
          </div>
        </div>

        {/* 404 State (Invalid, Draft, or Deleted ?tournament={id}) */}
        {notFoundError ? (
          <div className="rounded-3xl border border-[#A60E13]/50 bg-[#0A0A0A] p-10 text-center space-y-4">
            <span className="text-4xl block">🏟️</span>
            <h2 className="font-sans text-xl font-bold text-white">
              Tournament Not Available
            </h2>
            <p className="text-xs sm:text-sm text-[#8E8E93] max-w-md mx-auto">
              This tournament does not exist or is not currently published on the FNCTN website.
            </p>
            <button
              type="button"
              onClick={() => handleSelectTournament("")}
              className="rounded-xl bg-[#A60E13] px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-white hover:bg-[#BF1218] transition cursor-pointer"
            >
              View All Published Tournaments
            </button>
          </div>
        ) : loading && !data ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-44 rounded-2xl border border-[#1F1F24] bg-[#0A0A0A]"
              />
            ))}
          </div>
        ) : errorMessage && !data ? (
          <div className="rounded-3xl border border-[#A60E13]/50 bg-[#0A0A0A] p-10 text-center space-y-4">
            <span className="text-3xl block">⚠️</span>
            <p className="text-sm font-semibold text-white">{errorMessage}</p>
            <button
              type="button"
              onClick={() => void loadMatchCenter(true, false)}
              className="rounded-xl bg-[#A60E13] px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-white hover:bg-[#BF1218] transition cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : data && data.tournaments.length === 0 ? (
          <div className="rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-12 text-center space-y-4">
            <span className="text-4xl block">🏟️</span>
            <h2 className="font-sans text-xl font-bold text-white">
              No Published Tournaments Yet
            </h2>
            <p className="text-xs sm:text-sm text-[#8E8E93] max-w-md mx-auto">
              Fixtures, standings, and knockout brackets will appear here as soon as tournament committees publish upcoming championships.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate("/")}
                className="rounded-xl border border-[#1F1F24] bg-[#141418] px-5 py-2.5 font-mono text-xs font-bold uppercase text-white hover:border-white transition cursor-pointer"
              >
                ← Back to Home
              </button>
              <button
                type="button"
                onClick={() => navigate("/signup/athlete")}
                className="rounded-xl bg-[#A60E13] px-5 py-2.5 font-mono text-xs font-bold uppercase text-white hover:bg-[#BF1218] transition cursor-pointer"
              >
                Athlete Sign Up →
              </button>
            </div>
          </div>
        ) : data ? (
          <>
            {/* ---------------- TOURNAMENT SELECTOR & MODE BAR ---------------- */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-2xl border border-[#1F1F24] bg-[#0A0A0A] p-4">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 min-w-0">
                <label
                  htmlFor="match-center-tournament-select"
                  className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#8E8E93] shrink-0"
                >
                  Tournament:
                </label>
                <select
                  id="match-center-tournament-select"
                  value={tournamentIdParam || ""}
                  onChange={(e) => handleSelectTournament(e.target.value)}
                  className="flex-1 max-w-xl rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-white focus:border-[#A60E13] focus:outline-none cursor-pointer"
                >
                  <option value="" className="bg-black text-white">
                    All Published Tournaments ({data.tournaments.length})
                  </option>
                  {data.tournaments.map((t) => (
                    <option key={t.id} value={t.id} className="bg-black text-white">
                      {t.title} ({t.sport})
                    </option>
                  ))}
                </select>
              </div>

              {isSingleTournament ? (
                <button
                  type="button"
                  onClick={() => handleSelectTournament("")}
                  className="self-start lg:self-center rounded-xl border border-[#1F1F24] bg-[#141418] px-3.5 py-2 font-mono text-xs text-[#8E8E93] hover:border-white hover:text-white transition cursor-pointer"
                >
                  ← All Tournaments
                </button>
              ) : (
                <p className="font-mono text-[11px] text-[#8E8E93]">
                  Select a tournament above to view{" "}
                  <span className="text-white font-semibold">Standings</span> &amp;{" "}
                  <span className="text-white font-semibold">Knockout Bracket</span>.
                </p>
              )}
            </div>

            {/* ---------------- SINGLE-TOURNAMENT TABS (HIDE UNUSED TABS) ---------------- */}
            {isSingleTournament && (hasGroups || hasKnockout) && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab("matches")}
                  className={`flex min-h-[42px] items-center gap-2 rounded-xl border px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                    effectiveTab === "matches"
                      ? "border-[#A60E13] bg-[#A60E13] text-white shadow-md shadow-[#A60E13]/30"
                      : "border-[#1F1F24] bg-[#0A0A0A] text-[#8E8E93] hover:text-white"
                  }`}
                >
                  <span>⚽ Matches</span>
                  <span className="rounded bg-black/30 px-1.5 py-0.5 text-[10px]">
                    {allMatches.length}
                  </span>
                </button>

                {hasGroups && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("standings")}
                    className={`flex min-h-[42px] items-center gap-2 rounded-xl border px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                      effectiveTab === "standings"
                        ? "border-[#A60E13] bg-[#A60E13] text-white shadow-md shadow-[#A60E13]/30"
                        : "border-[#1F1F24] bg-[#0A0A0A] text-[#8E8E93] hover:text-white"
                    }`}
                  >
                    <span>📊 Standings</span>
                    <span className="rounded bg-black/30 px-1.5 py-0.5 text-[10px]">
                      {data.standings.length}
                    </span>
                  </button>
                )}

                {hasKnockout && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("bracket")}
                    className={`flex min-h-[42px] items-center gap-2 rounded-xl border px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                      effectiveTab === "bracket"
                        ? "border-[#A60E13] bg-[#A60E13] text-white shadow-md shadow-[#A60E13]/30"
                        : "border-[#1F1F24] bg-[#0A0A0A] text-[#8E8E93] hover:text-white"
                    }`}
                  >
                    <span>🏆 Knockout Bracket</span>
                  </button>
                )}
              </div>
            )}

            {/* ---------------- TAB 1: MATCHES ---------------- */}
            {effectiveTab === "matches" && (
              <div className="space-y-6">
                {/* Status Filter Pills */}
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { id: "all", label: "All Matches" },
                      { id: "ongoing", label: "Ongoing" },
                      { id: "upcoming", label: "Upcoming" },
                      { id: "past", label: "Past" },
                    ] as { id: MatchFilterOption; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setStatusFilter(opt.id)}
                      className={`flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3.5 py-1.5 font-mono text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                        statusFilter === opt.id
                          ? "border-[#A60E13] bg-[#A60E13] text-white shadow-md shadow-[#A60E13]/30"
                          : "border-[#1F1F24] bg-[#0A0A0A] text-[#8E8E93] hover:text-white"
                      }`}
                    >
                      {opt.id === "ongoing" && countsByBucket.ongoing > 0 && (
                        <span className="h-1.5 w-1.5 rounded-full bg-white animate-ping" />
                      )}
                      <span>{opt.label}</span>
                      <span className="rounded bg-black/30 px-1.5 py-0.5 text-[10px]">
                        {countsByBucket[opt.id]}
                      </span>
                    </button>
                  ))}
                </div>

                {/* Matches List Grouped by Date */}
                {allMatches.length === 0 ? (
                  <div className="rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-12 text-center space-y-3">
                    <span className="text-3xl block">📅</span>
                    <h3 className="font-sans text-lg font-bold text-white">
                      No Matches Scheduled Yet
                    </h3>
                    <p className="text-xs text-[#8E8E93] max-w-md mx-auto">
                      {isSingleTournament
                        ? "Tournament organizers have not published fixtures for this tournament yet. Check back soon."
                        : "No fixtures have been scheduled across published tournaments yet."}
                    </p>
                  </div>
                ) : filteredMatches.length === 0 ? (
                  <div className="rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-10 text-center space-y-3">
                    <span className="text-3xl block">⏱️</span>
                    <h3 className="font-sans text-base font-bold text-white">
                      No {statusFilter} matches right now
                    </h3>
                    <p className="text-xs text-[#8E8E93]">
                      Jump to another match filter to view scheduled fixtures or final scores.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      {(["ongoing", "upcoming", "past"] as PublicMatchStatusBucket[])
                        .filter((b) => b !== statusFilter && countsByBucket[b] > 0)
                        .map((b) => (
                          <button
                            key={b}
                            type="button"
                            onClick={() => setStatusFilter(b)}
                            className="rounded-xl border border-[#1F1F24] bg-[#141418] px-3.5 py-2 font-mono text-xs font-bold uppercase text-white hover:border-[#A60E13] hover:text-[#A60E13] transition cursor-pointer"
                          >
                            View {b} ({countsByBucket[b]})
                          </button>
                        ))}
                      <button
                        type="button"
                        onClick={() => setStatusFilter("all")}
                        className="rounded-xl border border-[#1F1F24] bg-[#141418] px-3.5 py-2 font-mono text-xs font-bold uppercase text-[#8E8E93] hover:text-white transition cursor-pointer"
                      >
                        Show All ({countsByBucket.all})
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {groupedMatches.map((grp) => (
                      <section key={grp.key} className="space-y-3">
                        <div className="flex items-center gap-3">
                          <h2 className="font-mono text-xs font-bold uppercase tracking-widest text-[#A60E13]">
                            {grp.heading}
                          </h2>
                          <div className="h-px flex-1 bg-[#1F1F24]" />
                          <span className="font-mono text-[10px] text-[#71717A]">
                            {grp.matches.length}{" "}
                            {grp.matches.length === 1 ? "match" : "matches"}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                          {grp.matches.map((m) => (
                            <MatchCard
                              key={m.matchId}
                              match={m}
                              showTournamentLink={!isSingleTournament}
                              onSelectTournament={handleSelectTournament}
                            />
                          ))}
                        </div>
                      </section>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ---------------- TAB 2: STANDINGS ---------------- */}
            {effectiveTab === "standings" && hasGroups && data.selectedTournament && (
              <StandingsViewSection
                standings={data.standings}
                pointsWin={data.selectedTournament.pointsWin}
                pointsDraw={data.selectedTournament.pointsDraw}
                pointsLoss={data.selectedTournament.pointsLoss}
              />
            )}

            {/* ---------------- TAB 3: KNOCKOUT BRACKET ---------------- */}
            {effectiveTab === "bracket" && hasKnockout && data.bracket && (
              <KnockoutBracketSection bracket={data.bracket} />
            )}
          </>
        ) : null}
      </main>
    </div>
  )
}
