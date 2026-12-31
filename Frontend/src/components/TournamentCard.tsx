import type { TournamentEvent } from "../types/tournament"
import { getTournamentFallbackImage } from "../data/staticAssets"

interface TournamentCardProps {
  event: TournamentEvent
  onSelect: (event: TournamentEvent) => void
  onFollowScore?: (tournamentId: string) => void
}

export default function TournamentCard({
  event,
  onSelect,
  onFollowScore,
}: TournamentCardProps) {
  return (
    <div
      onClick={() => onSelect(event)}
      className="group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-[#1F1F24] bg-[#0A0A0A] transition hover:border-[#A60E13]/80 hover:shadow-xl hover:shadow-[#A60E13]/10 active:scale-[0.99]"
    >
      {/* Event Photo & Sport Badge */}
      <div className="relative h-44 sm:h-48 w-full overflow-hidden bg-[#000000]">
        <img
          src={event.image || getTournamentFallbackImage(event.sport)}
          alt={event.title}
          loading="lazy"
          onError={(e) => {
            const img = e.currentTarget
            if (img.dataset.fallbackApplied) return
            img.dataset.fallbackApplied = "1"
            img.src = getTournamentFallbackImage(event.sport)
          }}
          className="h-full w-full object-cover opacity-65 transition duration-500 group-hover:scale-105 group-hover:opacity-85"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-[#0A0A0A]/30 to-transparent" />

        <div className="absolute left-3 top-3 flex items-center gap-2">
          <span className="rounded-md bg-[#A60E13] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-white shadow-sm">
            {event.sport}
          </span>
          {event.statusCategory === "live" && (
            <span className="animate-pulse rounded-md bg-[#A60E13] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-white border border-white/30">
              LIVE NOW
            </span>
          )}
          {event.statusCategory === "past" && (
            <span className="rounded-md bg-[#000000]/80 border border-[#1F1F24] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#8E8E93]">
              COMPLETED
            </span>
          )}
        </div>

        {event.prize && (
          <div className="absolute bottom-2.5 left-3 rounded-md bg-[#000000]/85 border border-[#A60E13]/50 px-2 py-0.5 font-mono text-[11px] font-bold text-white backdrop-blur-md">
            🏆 {event.prize}
          </div>
        )}

        <div className="absolute bottom-2.5 right-3 rounded-md bg-[#000000]/80 border border-[#1F1F24] px-2 py-0.5 font-mono text-[10px] font-bold text-white/90 backdrop-blur-md">
          {event.teamsCount}
        </div>
      </div>

      {/* Card Body */}
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <h3 className="font-sans font-semibold text-lg sm:text-xl leading-snug text-white transition group-hover:text-[#A60E13]">
          {event.title}
        </h3>

        {/* Dates & Venue */}
        <div className="mt-2.5 sm:mt-3 space-y-1.5 text-xs text-[#8E8E93]">
          <div className="flex items-center gap-2">
            <span className="text-[#A60E13]">📅</span>
            <span>{event.date}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[#A60E13]">📍</span>
            <span className="truncate">{event.venue}</span>
          </div>
        </div>

        {/* Compact Fan Ticket Summary Pill (hidden when fanTickets.length === 0) */}
        {event.ticketSummaryLabel && (
          <div className="mt-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[10px] font-bold ${
                event.ticketSummaryLabel === "Tickets Sold Out"
                  ? "border-zinc-700 bg-zinc-900 text-zinc-400"
                  : event.ticketSummaryLabel === "Free Entry"
                    ? "border-emerald-500/40 bg-emerald-950/40 text-emerald-300"
                    : "border-[#A60E13]/40 bg-[#A60E13]/15 text-white"
              }`}
            >
              <span>🎟️</span>
              <span>{event.ticketSummaryLabel}</span>
            </span>
          </div>
        )}

        {/* Sponsor Display (clean text without short badge box) */}
        {event.sponsor && (
          <div className="mt-3 flex items-center gap-1.5 border-t border-[#1F1F24] pt-2.5">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#8E8E93] shrink-0">
              Sponsored by
            </span>
            <span className="font-sans font-semibold text-xs text-white/90 truncate">
              {event.sponsor.name}
            </span>
          </div>
        )}

        {/* Fan Services Spectator Perks List (only when services exist) */}
        {event.fanServices.length > 0 && (
          <div className="mt-3 border-t border-[#1F1F24] pt-3">
            <p className="mb-2 font-mono text-[10px] uppercase tracking-wider text-[#8E8E93]">
              Fan Services Available:
            </p>
            <div className="flex flex-wrap gap-1.5 sm:gap-2">
              {event.fanServices.map((fs, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1 rounded-md border border-[#1F1F24] bg-[#000000] px-2 py-1 font-mono text-[9px] sm:text-[10px] text-white"
                >
                  {fs.icon && <span>{fs.icon}</span>}
                  <span>{fs.label}</span>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Card Tap CTA */}
        <div className="mt-auto pt-4 sm:pt-5">
          <div className="flex min-h-[44px] items-center justify-between gap-2 border-t border-[#1F1F24] pt-3.5">
            <span className="font-mono text-xs font-bold text-white transition group-hover:text-[#A60E13]">
              View Tournament Hub →
            </span>
            {onFollowScore ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onFollowScore(event.id)
                }}
                className="rounded-lg border border-[#A60E13]/50 bg-[#A60E13]/15 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-[#A60E13] cursor-pointer"
              >
                Follow Score
              </button>
            ) : (
              <span className="rounded-full bg-[#A60E13]/15 p-1.5 text-[#A60E13]">
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                >
                  <path d="M5 12h14M12 5l7 7-7 7" />
                </svg>
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
