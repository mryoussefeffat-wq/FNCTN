/**
 * FNCTN Data Adapters
 * Normalizes backend API transport schemas into UI presentation models
 * without fabricating placeholder sponsors, prizes, teams, or dates.
 */

import type {
  FeaturedTournamentItem,
  PublicSponsorItem,
  PublicTicketTierItem,
} from "../types/api"
import type {
  TournamentEvent,
  EventStatusTab,
  TournamentSponsor,
  PublicTicketTier,
} from "../types/tournament"
import { getTournamentFallbackImage } from "../data/staticAssets"

/**
 * Formats one or two ISO date strings into a readable label
 * (e.g., "Oct 15 – 28, 2026", "Oct 15, 2026", or "Dates TBD").
 */
export function formatDateRange(
  startDateStr?: string | null,
  endDateStr?: string | null,
): string {
  const parseValid = (raw?: string | null): Date | null => {
    if (!raw || !raw.trim()) return null
    const d = new Date(raw)
    return Number.isNaN(d.getTime()) ? null : d
  }

  const start = parseValid(startDateStr)
  const end = parseValid(endDateStr)

  if (!start && !end) return "Dates TBD"

  const optionsFull: Intl.DateTimeFormatOptions = {
    month: "short",
    day: "numeric",
    year: "numeric",
  }
  const optionsShort: Intl.DateTimeFormatOptions = {
    month: "short",
    day: "numeric",
  }

  if (start && !end) {
    return start.toLocaleDateString("en-US", optionsFull)
  }
  if (!start && end) {
    return `Ends ${end.toLocaleDateString("en-US", optionsFull)}`
  }

  const s = start!
  const e = end!
  const startFormatted = s.toLocaleDateString("en-US", optionsShort)
  const endFormatted = e.toLocaleDateString("en-US", optionsShort)
  const year = e.getFullYear()

  if (s.getFullYear() === e.getFullYear()) {
    if (s.getMonth() === e.getMonth() && s.getDate() === e.getDate()) {
      return s.toLocaleDateString("en-US", optionsFull)
    }
    if (s.getMonth() === e.getMonth()) {
      return `${startFormatted} – ${e.getDate()}, ${year}`
    }
    return `${startFormatted} – ${endFormatted}, ${year}`
  }

  return `${startFormatted}, ${s.getFullYear()} – ${endFormatted}, ${year}`
}

function mapSponsor(s: PublicSponsorItem): TournamentSponsor {
  return {
    name: s.name,
    badge: s.badge || s.name.slice(0, 10).toUpperCase(),
    tier: s.tier ?? null,
    tagline: s.tagline ?? s.description ?? null,
    description: s.description ?? s.tagline ?? null,
    logoUrl: s.logoUrl ?? null,
  }
}

function formatPrizePoolEgp(amount?: number | null): string | null {
  if (amount === null || amount === undefined || !Number.isFinite(amount) || amount <= 0) {
    return null
  }
  return `EGP ${Math.round(amount).toLocaleString("en-US")}`
}

function mapPublicTicketTier(tk: PublicTicketTierItem): PublicTicketTier {
  const cap =
    typeof tk.totalCapacity === "number" && Number.isFinite(tk.totalCapacity)
      ? Math.max(0, Math.round(tk.totalCapacity))
      : null
  const rem =
    typeof tk.remainingCapacity === "number" && Number.isFinite(tk.remainingCapacity)
      ? Math.max(0, Math.round(tk.remainingCapacity))
      : null
  const status =
    tk.status === "LIMITED" || tk.status === "SOLD_OUT" ? tk.status : "AVAILABLE"

  return {
    id: tk.id,
    tier: tk.tier.trim(),
    priceEgp:
      typeof tk.priceEgp === "number" && Number.isFinite(tk.priceEgp)
        ? Math.max(0, Math.round(tk.priceEgp))
        : 0,
    description: tk.description?.trim() || null,
    totalCapacity: cap,
    remainingCapacity: rem,
    status,
    sortOrder: typeof tk.sortOrder === "number" ? tk.sortOrder : 0,
  }
}

export function formatTicketPriceSummary(tiers: PublicTicketTier[]): string | null {
  if (!tiers || tiers.length === 0) return null

  const activeTiers = tiers.filter((t) => t.status !== "SOLD_OUT")
  if (activeTiers.length === 0) {
    return "Tickets Sold Out"
  }

  const distinctPrices = Array.from(
    new Set(activeTiers.map((t) => Math.max(0, Math.round(t.priceEgp)))),
  ).sort((a, b) => a - b)

  if (distinctPrices.length === 1) {
    if (distinctPrices[0] === 0) return "Free Entry"
    return `Tickets: EGP ${distinctPrices[0].toLocaleString("en-US")}`
  }

  if (distinctPrices[0] === 0) {
    return "Tickets from Free"
  }

  return `Tickets from EGP ${distinctPrices[0].toLocaleString("en-US")}`
}

function formatVenueLine(
  venue?: string | null,
  pitchName?: string | null,
  city?: string | null,
): string {
  const parts: string[] = []
  const cleanVenue = venue?.trim()
  const cleanPitch = pitchName?.trim()
  const cleanCity = city?.trim()

  if (cleanVenue) {
    parts.push(cleanPitch ? `${cleanVenue} (${cleanPitch})` : cleanVenue)
  } else if (cleanPitch) {
    parts.push(cleanPitch)
  }

  if (
    cleanCity &&
    !parts.some((p) => p.toLowerCase().includes(cleanCity.toLowerCase()))
  ) {
    parts.push(cleanCity)
  }

  return parts.length > 0 ? parts.join(", ") : "Venue TBD"
}

/**
 * Maps a single FeaturedTournamentItem from GET /api/public/landing to a TournamentEvent.
 */
export function mapFeaturedTournamentToEvent(
  item: FeaturedTournamentItem,
): TournamentEvent {
  const status: EventStatusTab =
    item.statusCategory === "live"
      ? "live"
      : item.statusCategory === "past"
        ? "past"
        : "upcoming"

  const maxTeams = Number.isFinite(item.maxTeams) && item.maxTeams > 0
    ? item.maxTeams
    : Number.isFinite(item.teamsCount) && item.teamsCount > 0
      ? item.teamsCount
      : 0

  const enrolledTeamsCount =
    Number.isFinite(item.enrolledTeamsCount) && item.enrolledTeamsCount >= 0
      ? item.enrolledTeamsCount
      : 0

  const teamsCountLabel =
    maxTeams > 0
      ? enrolledTeamsCount > 0
        ? `${enrolledTeamsCount} / ${maxTeams} Teams`
        : `Up to ${maxTeams} Teams`
      : enrolledTeamsCount > 0
        ? `${enrolledTeamsCount} Teams`
        : "Teams TBD"

  const mappedSponsors = Array.isArray(item.sponsors)
    ? item.sponsors.filter((s) => Boolean(s?.name)).map(mapSponsor)
    : []

  const primarySponsor = item.sponsor?.name
    ? mapSponsor(item.sponsor)
    : mappedSponsors[0] ?? null

  const participatingUniversities = Array.isArray(item.participatingUniversities)
    ? item.participatingUniversities.filter((u): u is string => Boolean(u && u.trim()))
    : []

  const fanServices = Array.isArray(item.fanServices)
    ? item.fanServices
        .filter((fs) => Boolean(fs?.label && fs.label.trim()))
        .map((fs) => ({
          icon: fs.icon?.trim() || "",
          label: fs.label.trim(),
        }))
    : []

  const fanTickets = Array.isArray(item.fanTickets)
    ? item.fanTickets
        .filter((tk) => Boolean(tk?.tier && tk.tier.trim()))
        .map(mapPublicTicketTier)
        .sort((a, b) => a.sortOrder - b.sortOrder)
    : []

  const fanTicketModalities = item.fanTicketModalities?.trim() || null
  const ticketSummaryLabel = formatTicketPriceSummary(fanTickets)

  const validPrizePoolEgp =
    typeof item.prizePoolEgp === "number" &&
    Number.isFinite(item.prizePoolEgp) &&
    item.prizePoolEgp > 0
      ? Math.round(item.prizePoolEgp)
      : null

  return {
    id: item.id,
    title: item.title,
    sport: item.sport,
    universityLeague: item.universityLeague ?? null,
    statusCategory: status,
    isFeatured: Boolean(item.isFeatured),
    date: formatDateRange(item.startDate, item.endDate),
    venue: formatVenueLine(item.venue, item.pitchName, item.city),
    city: item.city ?? null,
    sponsor: primarySponsor,
    sponsors: mappedSponsors,
    participatingUniversities,
    fanServices,
    fanTickets,
    fanTicketModalities,
    ticketSummaryLabel,
    enrolledTeamsCount,
    maxTeams,
    teamsCount: teamsCountLabel,
    prizePoolEgp: validPrizePoolEgp,
    prize: formatPrizePoolEgp(validPrizePoolEgp),
    rulesSummary: item.rulesSummary?.trim() || null,
    image: item.coverImageUrl?.trim() || getTournamentFallbackImage(item.sport),
  }
}
