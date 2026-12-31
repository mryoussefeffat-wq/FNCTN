import { useState } from "react"
import type { CommitteeTournament } from "../../types/organizer"
import { formatDateRange } from "../../utils/adapters"

interface OrganizerDashboardViewProps {
  tournaments: CommitteeTournament[]
  distinctUniversitiesCount?: number
  pendingIdCount: number
  pendingFeeCount: number
  loading?: boolean
  error?: string | null
  canDelete?: boolean
  mutatingTournamentId?: string | null
  onRetry?: () => void
  onOpenPitchController: (tournamentId: string) => void
  onOpenReviewDesk: (tournamentId: string) => void
  onOpenSetup: (tournamentId: string) => void
  onOpenStudioCreate?: () => void
  onToggleVisibility?: (tournamentId: string, isPublished: boolean) => void
  onToggleFeatured?: (tournamentId: string, isCurrentlyFeatured: boolean) => void
  onDeleteTournament?: (tournamentId: string) => void
}

type FilterTab = "all" | "live" | "upcoming" | "completed"

export default function OrganizerDashboardView({
  tournaments,
  distinctUniversitiesCount = 0,
  pendingIdCount,
  pendingFeeCount,
  loading = false,
  error = null,
  canDelete = false,
  mutatingTournamentId = null,
  onRetry,
  onOpenPitchController,
  onOpenReviewDesk,
  onOpenSetup,
  onOpenStudioCreate,
  onToggleVisibility,
  onToggleFeatured,
  onDeleteTournament,
}: OrganizerDashboardViewProps) {
  const [filter, setFilter] = useState<FilterTab>("all")

  const totalCollectedFees = tournaments.reduce((acc, t) => acc + t.collectedFeesEgp, 0)
  const totalEnrolledTeams = tournaments.reduce((acc, t) => acc + t.enrolledTeamsCount, 0)
  const activeCount = tournaments.filter((t) => t.status === "live").length

  const filteredTournaments = tournaments.filter((t) => {
    if (filter === "all") return true
    return t.status === filter
  })

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* ---------------- 1. DASHBOARD HEADER ---------------- */}
      <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-[#1F1F24] pb-5 gap-4">
        <div>
          <span className="font-mono text-xs font-bold uppercase tracking-widest text-[#A60E13]">
            Tournament Committee Command Center
          </span>
          <h1 className="mt-1 font-sans font-bold text-2xl sm:text-3xl text-white">
            Organizers Dashboard
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#8E8E93]">
            Oversee collegiate championship fixtures, verify student-athlete teams, and control pitch-side match days.
          </p>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#A60E13]/60 bg-[#A60E13]/15 px-4 py-3 font-mono text-xs text-[#FF6B70]">
          <span>⚠️ {error}</span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="rounded-lg border border-[#A60E13] px-3 py-1 text-white hover:bg-[#A60E13] transition cursor-pointer"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* ---------------- 2. COMMITTEE KEY PERFORMANCE CARDS ---------------- */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Metric 1 */}
        <div className="rounded-2xl border border-[#1F1F24] bg-[#0A0A0A] p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase text-[#8E8E93]">Active Fixtures</span>
            <span className="flex h-2 w-2 rounded-full bg-[#A60E13] animate-pulse" />
          </div>
          <p className="mt-2 font-mono text-2xl sm:text-3xl font-black text-white">
            {activeCount}
          </p>
          <span className="font-mono text-[11px] text-emerald-400">Live Tournament Hubs</span>
        </div>

        {/* Metric 2 */}
        <div className="rounded-2xl border border-[#1F1F24] bg-[#0A0A0A] p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase text-[#8E8E93]">Teams Enrolled</span>
            <span className="text-sm">🛡️</span>
          </div>
          <p className="mt-2 font-mono text-2xl sm:text-3xl font-black text-white">
            {totalEnrolledTeams}
          </p>
          <span className="font-mono text-[11px] text-[#8E8E93]">
            Across {distinctUniversitiesCount} Universities
          </span>
        </div>

        {/* Metric 3: Pending Verifications */}
        <div className="rounded-2xl border border-[#A60E13]/40 bg-[#0A0A0A] p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase text-[#A60E13] font-bold">
              Pending ID Desk
            </span>
            <span className="rounded-full bg-[#A60E13] px-1.5 py-0.5 font-mono text-[9px] font-black text-white">
              {pendingIdCount}
            </span>
          </div>
          <p className="mt-2 font-mono text-2xl sm:text-3xl font-black text-white">
            {pendingIdCount} IDs
          </p>
          <span className="font-mono text-[11px] text-[#A60E13]">Action required pre-match</span>
        </div>

        {/* Metric 4: Collected Fees */}
        <div className="rounded-2xl border border-[#1F1F24] bg-[#0A0A0A] p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase text-[#8E8E93]">Fees Collected</span>
            <span className="text-sm">💳</span>
          </div>
          <p className="mt-2 font-mono text-xl sm:text-2xl font-black text-emerald-400">
            {totalCollectedFees.toLocaleString()} EGP
          </p>
          <span className="font-mono text-[11px] text-[#8E8E93]">
            {pendingFeeCount} fees pending review
          </span>
        </div>
      </div>

      {/* ---------------- 3. TOURNAMENTS LIST & FILTER TABS ---------------- */}
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b border-[#1F1F24] pb-2">
          <div className="flex items-center gap-1.5 font-mono text-xs">
            <button
              type="button"
              onClick={() => setFilter("all")}
              className={`rounded-lg px-3 py-1.5 transition cursor-pointer ${
                filter === "all"
                  ? "bg-[#A60E13] text-white font-bold"
                  : "bg-[#1C1C1E] text-[#8E8E93] hover:text-white"
              }`}
            >
              All ({tournaments.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter("live")}
              className={`rounded-lg px-3 py-1.5 transition cursor-pointer ${
                filter === "live"
                  ? "bg-[#A60E13] text-white font-bold"
                  : "bg-[#1C1C1E] text-[#8E8E93] hover:text-white"
              }`}
            >
              Live ({activeCount})
            </button>
            <button
              type="button"
              onClick={() => setFilter("upcoming")}
              className={`rounded-lg px-3 py-1.5 transition cursor-pointer ${
                filter === "upcoming"
                  ? "bg-[#A60E13] text-white font-bold"
                  : "bg-[#1C1C1E] text-[#8E8E93] hover:text-white"
              }`}
            >
              Upcoming
            </button>
            <button
              type="button"
              onClick={() => setFilter("completed")}
              className={`rounded-lg px-3 py-1.5 transition cursor-pointer ${
                filter === "completed"
                  ? "bg-[#A60E13] text-white font-bold"
                  : "bg-[#1C1C1E] text-[#8E8E93] hover:text-white"
              }`}
            >
              Completed
            </button>
          </div>

          <span className="font-mono text-xs text-[#8E8E93] hidden sm:inline">
            Showing {filteredTournaments.length} Tournament Fixtures
          </span>
        </div>

        {/* Tournament Cards Grid */}
        <div className="grid grid-cols-1 gap-4 sm:gap-6">
          {loading && tournaments.length === 0 ? (
            <div className="rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-12 text-center font-mono text-xs text-[#8E8E93]">
              Loading tournaments from server...
            </div>
          ) : filteredTournaments.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[#1F1F24] bg-[#0A0A0A] p-10 text-center space-y-3">
              <p className="font-sans text-base font-bold text-white">No tournaments found</p>
              <p className="font-mono text-xs text-[#8E8E93]">
                Head to Tournaments Studio to create your first collegiate tournament.
              </p>
              {onOpenStudioCreate && (
                <button
                  type="button"
                  onClick={onOpenStudioCreate}
                  className="rounded-xl bg-[#A60E13] px-5 py-2.5 font-mono text-xs font-bold uppercase text-white hover:bg-[#BF1218] transition cursor-pointer"
                >
                  Open Tournaments Studio →
                </button>
              )}
            </div>
          ) : null}
          {filteredTournaments.map((t) => {
            const isBusy = mutatingTournamentId === t.id
            const venueText = [
              t.venue ? (t.pitchName ? `${t.venue} (${t.pitchName})` : t.venue) : t.pitchName,
              t.city,
            ]
              .filter(Boolean)
              .join(", ") || "Venue TBD"

            return (
              <div
                key={t.id}
                className="relative overflow-hidden rounded-2xl sm:rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-5 sm:p-7 shadow-xl transition hover:border-white/20"
              >
                {/* Card Header Row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#1F1F24] pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold uppercase text-[#A60E13]">
                        {t.sport}
                        {t.universityLeague ? ` · ${t.universityLeague}` : ""}
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 font-mono text-[9px] font-bold uppercase ${
                          t.status === "live"
                            ? "bg-emerald-950/60 border border-emerald-500/40 text-emerald-400"
                            : t.status === "completed"
                              ? "bg-[#A60E13]/15 border border-[#A60E13]/40 text-[#FF6B70]"
                              : "bg-[#1C1C1E] text-[#8E8E93]"
                        }`}
                      >
                        {t.status === "live"
                          ? "● Live In Progress"
                          : t.status === "completed"
                            ? "Completed"
                            : "Upcoming"}
                      </span>

                      <span
                        className={`rounded-md px-2 py-0.5 font-mono text-[9px] font-bold uppercase ${
                          t.isPublished
                            ? "bg-sky-950/60 border border-sky-500/40 text-sky-300"
                            : "bg-zinc-900 border border-zinc-700 text-zinc-400"
                        }`}
                      >
                        {t.isPublished ? "🌐 Published" : "🔒 Draft (Hidden)"}
                      </span>

                      {t.isFeatured && (
                        <span className="rounded-md bg-amber-500/15 border border-amber-400/50 px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-amber-300">
                          ★ Featured on Website
                        </span>
                      )}
                    </div>

                    <h3 className="mt-1 font-sans font-bold text-lg sm:text-2xl text-white">
                      {t.title}
                    </h3>

                    <p className="mt-0.5 font-mono text-xs text-[#8E8E93]">
                      📍 {venueText} · 🗓️ {formatDateRange(t.startDate, t.endDate)}
                    </p>
                  </div>

                  {/* Teams Capacity Badge */}
                  <div className="shrink-0 rounded-xl border border-[#1F1F24] bg-[#000000] p-2.5 sm:text-right">
                    <span className="font-mono text-[10px] uppercase text-[#8E8E93] block">
                      Enrolled Capacity
                    </span>
                    <span className="font-mono text-base font-black text-white">
                      {t.enrolledTeamsCount} / {t.maxTeams} Teams
                    </span>
                  </div>
                </div>

                {/* Middle Financial & Service Badges */}
                <div className="my-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-xl border border-[#1F1F24] bg-[#000000] p-3">
                    <span className="font-mono text-[10px] text-[#8E8E93] uppercase block">
                      Entry Fee / Team
                    </span>
                    <span className="font-mono font-bold text-white">
                      {t.entryFeeEgp.toLocaleString()} EGP
                    </span>
                  </div>

                  <div className="rounded-xl border border-[#1F1F24] bg-[#000000] p-3">
                    <span className="font-mono text-[10px] text-[#8E8E93] uppercase block">
                      Collected Fees
                    </span>
                    <span className="font-mono font-bold text-emerald-400">
                      {t.collectedFeesEgp.toLocaleString()} / {t.totalExpectedFeesEgp.toLocaleString()} EGP
                    </span>
                  </div>

                  <div className="rounded-xl border border-[#1F1F24] bg-[#000000] p-3">
                    <span className="font-mono text-[10px] text-[#8E8E93] uppercase block">
                      Fan Services
                    </span>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1">
                      {t.fanServices.filter((s) => s.enabled !== false).length > 0 ? (
                        t.fanServices
                          .filter((s) => s.enabled !== false)
                          .slice(0, 3)
                          .map((s) => (
                            <span
                              key={s.id}
                              className="rounded-md border border-[#1F1F24] bg-[#141417] px-2 py-0.5 font-mono text-[10px] text-white/85"
                            >
                              {s.label}
                            </span>
                          ))
                      ) : (
                        <span className="font-mono text-[10px] text-[#71717A]">None listed</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Website Publishing & Featured Showcase Quick Controls */}
                {(onToggleVisibility || onToggleFeatured) && (
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#8E8E93]">
                      Public Website Controls
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {onToggleVisibility && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onToggleVisibility(t.id, !t.isPublished)}
                          className={`rounded-lg border px-3 py-1.5 font-mono text-[11px] font-bold transition cursor-pointer disabled:opacity-50 ${
                            t.isPublished
                              ? "border-zinc-700 bg-[#141418] text-zinc-200 hover:border-amber-400/60 hover:text-amber-300"
                              : "border-sky-500/50 bg-sky-950/40 text-sky-300 hover:bg-sky-900/60"
                          }`}
                        >
                          {isBusy
                            ? "Updating..."
                            : t.isPublished
                              ? "Unpublish (Hide)"
                              : "Publish to Website"}
                        </button>
                      )}

                      {onToggleFeatured && (
                        <button
                          type="button"
                          disabled={isBusy || (!t.isPublished && !t.isFeatured)}
                          title={
                            !t.isPublished && !t.isFeatured
                              ? "Publish this tournament first before featuring it on the website."
                              : t.isFeatured
                                ? "Remove from the main website hero placeholder"
                                : "Pin this tournament to the main website hero showcase"
                          }
                          onClick={() => onToggleFeatured(t.id, t.isFeatured)}
                          className={`rounded-lg border px-3 py-1.5 font-mono text-[11px] font-bold transition ${
                            !t.isPublished && !t.isFeatured
                              ? "border-[#1F1F24] bg-[#0F0F12] text-[#52525B] cursor-not-allowed"
                              : t.isFeatured
                                ? "border-amber-400/60 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 cursor-pointer"
                                : "border-[#1F1F24] bg-[#141418] text-white hover:border-amber-400/60 hover:text-amber-300 cursor-pointer"
                          } disabled:opacity-60`}
                        >
                          {t.isFeatured ? "★ Unfeature" : "☆ Feature on Website"}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Bottom Quick Action CTAs (Pitch-Side Optimized) */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#1F1F24]">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenReviewDesk(t.id)}
                      className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#1F1F24] bg-[#1C1C1E] px-4 py-2 font-mono text-xs font-bold text-white hover:border-[#A60E13] hover:text-[#A60E13] transition cursor-pointer active:scale-95"
                    >
                      <span>🛡️ Review Desk</span>
                      {t.pendingVerificationsCount > 0 && (
                        <span className="rounded-full bg-[#A60E13] px-1.5 py-0.2 font-mono text-[9px] font-black text-white">
                          {t.pendingVerificationsCount}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenSetup(t.id)}
                      className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#1F1F24] bg-[#1C1C1E] px-4 py-2 font-mono text-xs text-[#8E8E93] hover:text-white transition cursor-pointer active:scale-95"
                    >
                      <span>⚙️ Tournaments Studio</span>
                    </button>

                    {canDelete && onDeleteTournament && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          if (window.confirm(`Are you sure you want to delete "${t.title}"?`)) {
                            onDeleteTournament(t.id)
                          }
                        }}
                        title="Delete Tournament (Admin Only)"
                        className="flex min-h-[42px] items-center justify-center rounded-xl border border-[#1F1F24] bg-[#1C1C1E] px-3 py-2 font-mono text-xs text-[#8E8E93] hover:text-[#A60E13] hover:border-[#A60E13]/50 transition cursor-pointer active:scale-95 disabled:opacity-50"
                      >
                        🗑️
                      </button>
                    )}
                  </div>

                  {/* Primary Pitch Day Controller Action */}
                  <button
                    type="button"
                    onClick={() => onOpenPitchController(t.id)}
                    className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#A60E13] px-5 py-2 font-mono text-xs font-bold uppercase tracking-wider text-white hover:bg-[#BF1218] transition cursor-pointer active:scale-95 shadow-md shadow-[#A60E13]/30"
                  >
                    <span>⚽ Fixtures Control</span>
                    <span className="text-[10px] opacity-80">(Roll Call &amp; Live Score)</span>
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
