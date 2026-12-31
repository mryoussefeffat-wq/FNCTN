import type { TournamentEvent, TournamentSponsor } from "../types/tournament"

interface TournamentHubModalProps {
  isOpen: boolean
  event: TournamentEvent | null
  onClose: () => void
  onFollowScore?: (tournamentId: string) => void
  onSignUpAthlete?: () => void
}

function getUniversityBadge(name: string): string {
  const parenMatch = name.match(/\(([A-Z0-9]{2,5})\)/)
  if (parenMatch) return parenMatch[1]
  const words = name
    .replace(/[^a-zA-Z0-9\s]/g, "")
    .split(/\s+/)
    .filter((w) => w.length > 0 && !["of", "in", "for", "and", "the"].includes(w.toLowerCase()))
  if (words.length >= 2) {
    return words
      .slice(0, 3)
      .map((w) => w[0].toUpperCase())
      .join("")
  }
  return name.slice(0, 3).toUpperCase()
}

function resolveParticipatingUniversities(
  event: TournamentEvent,
): { code: string; name: string }[] {
  const seen = new Set<string>()
  const result: { code: string; name: string }[] = []

  for (const rawName of event.participatingUniversities || []) {
    const cleanName = rawName.trim()
    if (!cleanName) continue
    const key = cleanName.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push({
      code: getUniversityBadge(cleanName),
      name: cleanName,
    })
  }
  return result
}

function resolveSponsors(event: TournamentEvent): TournamentSponsor[] {
  if (event.sponsors && event.sponsors.length > 0) {
    return event.sponsors
  }
  return event.sponsor?.name ? [event.sponsor] : []
}

export default function TournamentHubModal({
  isOpen,
  event,
  onClose,
  onFollowScore,
}: TournamentHubModalProps) {
  if (!isOpen || !event) return null

  const sponsors = resolveSponsors(event)
  const universities = resolveParticipatingUniversities(event)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-4 backdrop-blur-md">
      <div className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl sm:rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-4 sm:p-8 shadow-2xl no-scrollbar [overscroll-behavior-y:contain] [-webkit-overflow-scrolling:touch]">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute right-3.5 top-3.5 sm:right-5 sm:top-5 flex h-9 w-9 items-center justify-center rounded-full border border-[#1F1F24] bg-[#000000] p-2 text-[#8E8E93] transition hover:text-white cursor-pointer active:scale-95 z-10"
          aria-label="Close hub"
        >
          ✕
        </button>

        {/* Tournament Header */}
        <div className="border-b border-[#1F1F24] pb-3.5 pr-10 sm:pb-4 sm:pr-0">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-[#A60E13] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-white">
              {event.sport}
            </span>
            {event.universityLeague && (
              <span className="font-mono text-[10px] uppercase text-[#8E8E93]">
                {event.universityLeague}
              </span>
            )}
          </div>
          <h2 className="font-sans font-semibold text-2xl sm:text-3xl text-white">
            {event.title}
          </h2>
          <div className="mt-2 flex flex-wrap items-center gap-2 sm:gap-3 font-mono text-[11px] sm:text-xs text-[#8E8E93]">
            <span>📍 {event.venue}</span>
            <span>·</span>
            <span>📅 {event.date}</span>
            <span>·</span>
            <span className="font-bold text-[#A60E13]">{event.teamsCount}</span>
            {event.prize && (
              <>
                <span>·</span>
                <span className="rounded-md border border-[#A60E13]/40 bg-[#A60E13]/15 px-2 py-0.5 font-bold text-white">
                  🏆 {event.prize}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Fan Tickets & Modalities Section (omitted when both tiers & modalities are empty) */}
        {(event.fanTickets.length > 0 || event.fanTicketModalities) && (
          <div className="my-4 sm:my-5 rounded-2xl border border-[#1F1F24] bg-[#000000] p-3.5 sm:p-4 space-y-3">
            <p className="font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#A60E13] font-bold">
              🎟️ Fan Tickets &amp; Entry Modalities:
            </p>

            {event.fanTickets.length > 0 && (
              <div className="space-y-2">
                {event.fanTickets.map((tk) => {
                  const statusStyle =
                    tk.status === "SOLD_OUT"
                      ? "border-zinc-700 bg-zinc-900 text-zinc-400"
                      : tk.status === "LIMITED"
                        ? "border-amber-400/50 bg-amber-500/15 text-amber-300"
                        : "border-emerald-500/40 bg-emerald-950/40 text-emerald-300"
                  const statusLabel =
                    tk.status === "SOLD_OUT"
                      ? "Sold Out"
                      : tk.status === "LIMITED"
                        ? "Limited"
                        : "Available"

                  return (
                    <div
                      key={tk.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-[#1F1F24] bg-[#0A0A0A] p-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-white">{tk.tier}</span>
                          <span
                            className={`rounded-md border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${statusStyle}`}
                          >
                            {statusLabel}
                          </span>
                        </div>
                        {tk.description && (
                          <p className="mt-1 text-[11px] text-white/75">{tk.description}</p>
                        )}
                        {tk.totalCapacity !== null && (
                          <p className="mt-0.5 font-mono text-[10px] text-[#8E8E93]">
                            {tk.totalCapacity.toLocaleString("en-US")}{" "}
                            {tk.totalCapacity === 1 ? "place" : "places"}
                          </p>
                        )}
                      </div>

                      <div className="shrink-0 font-mono text-sm font-bold text-white sm:text-right">
                        {tk.priceEgp === 0
                          ? "Free"
                          : `EGP ${tk.priceEgp.toLocaleString("en-US")}`}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            {event.fanTicketModalities && (
              <div className="rounded-xl border border-[#1F1F24] bg-[#0A0A0A] p-3 text-xs text-white/80">
                <p className="mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#8E8E93]">
                  Entry &amp; Purchase Modalities
                </p>
                <p className="leading-relaxed whitespace-pre-line">
                  {event.fanTicketModalities}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Spectator & Fan Services Section */}
        <div className="my-4 sm:my-5 rounded-2xl border border-[#1F1F24] bg-[#000000] p-3.5 sm:p-4">
          <p className="mb-2 font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#A60E13] font-bold">
            Spectator &amp; Fan Services:
          </p>
          {event.fanServices.length > 0 ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {event.fanServices.map((fs, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-2 rounded-lg bg-[#0A0A0A] border border-[#1F1F24] p-2 sm:p-2.5 text-xs text-white"
                >
                  {fs.icon && <span className="text-sm sm:text-base">{fs.icon}</span>}
                  <span className="text-[10px] sm:text-[11px] font-medium truncate">
                    {fs.label}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#8E8E93]">
              Spectator amenities and fan zone perks will be announced soon.
            </p>
          )}
        </div>

        {/* Official Sponsors Section (under Spectator & Fan Services) */}
        {sponsors.length > 0 && (
          <div className="mb-4 sm:mb-5 rounded-2xl border border-[#1F1F24] bg-[#000000] p-3.5 sm:p-4">
            <p className="mb-2.5 font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#A60E13] font-bold">
              Sponsors:
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {sponsors.map((sp, idx) => (
                <div
                  key={`${sp.name}-${idx}`}
                  className="flex items-center gap-2.5 rounded-xl border border-[#1F1F24] bg-[#0A0A0A] p-2.5 sm:p-3 text-xs"
                >
                  <span className="flex shrink-0 items-center justify-center rounded-lg border border-[#A60E13]/40 bg-[#A60E13]/15 px-2 py-1 font-mono text-[10px] font-bold uppercase text-white">
                    {sp.badge}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">{sp.name}</p>
                    {sp.tier && (
                      <p className="truncate font-mono text-[10px] text-[#8E8E93]">
                        {sp.tier}
                      </p>
                    )}
                    {(sp.description || sp.tagline) && (
                      <p className="mt-0.5 truncate text-[11px] text-white/70">
                        {sp.description || sp.tagline}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Participating Universities List */}
        <div className="mb-4 sm:mb-5">
          <h4 className="mb-2 font-mono text-[11px] sm:text-xs font-bold uppercase tracking-wider text-white">
            Participating Universities:
          </h4>
          {universities.length > 0 ? (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {universities.map((u, idx) => (
                <div
                  key={`${u.name}-${idx}`}
                  className="flex items-center gap-2.5 rounded-xl border border-[#1F1F24] bg-[#000000] p-2.5 sm:p-3 text-xs"
                >
                  <span className="flex h-7 min-w-7 px-1.5 shrink-0 items-center justify-center rounded-lg bg-[#0A0A0A] border border-[#A60E13]/30 font-mono text-[10px] font-bold text-[#A60E13]">
                    {u.code}
                  </span>
                  <span className="truncate font-semibold text-white">{u.name}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-[#1F1F24] bg-[#000000] p-3 text-xs text-[#8E8E93]">
              Participating universities will be listed as campus teams enroll.
            </p>
          )}
        </div>

        {/* Rules Summary */}
        <div className="rounded-xl border border-[#1F1F24] bg-[#000000] p-3.5 sm:p-4 text-xs text-white/80 font-normal">
          <p className="mb-1 font-semibold text-white">
            Official Tournament Regulations:
          </p>
          <p className="leading-relaxed whitespace-pre-line">
            {event.rulesSummary ||
              "Official tournament rules and regulations will be published ahead of kickoff."}
          </p>
        </div>

        {/* CTA */}
        <div className="mt-5 sm:mt-6 flex flex-col gap-2.5 sm:flex-row sm:gap-3">
          {event.id && onFollowScore && (
            <button
              type="button"
              onClick={() => {
                onClose()
                onFollowScore(event.id)
              }}
              className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#A60E13] py-3 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#BF1218] active:scale-[0.99] cursor-pointer shadow-md shadow-[#A60E13]/30"
            >
              <span>Follow Score</span>
              <span>→</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[48px] items-center justify-center rounded-xl border border-[#1F1F24] bg-[#000000] px-6 py-3 font-mono text-xs text-white transition hover:border-[#A60E13] hover:text-[#A60E13] cursor-pointer"
          >
            Close Viewer
          </button>
        </div>
      </div>
    </div>
  )
}
