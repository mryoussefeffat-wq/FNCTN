/**
 * FNCTN Data Adapters
 * Normalizes backend API transport schemas into UI presentation models.
 */

import type { FeaturedTournamentItem } from "../types/api"
import type { TournamentEvent, EventStatusTab } from "../types/tournament"
import { getTournamentFallbackImage } from "../data/staticAssets"

/**
 * Formats two ISO date strings into a readable range (e.g., "Oct 15 – Oct 28, 2026").
 */
export function formatDateRange(startDateStr: string, endDateStr: string): string {
  try {
    const start = new Date(startDateStr)
    const end = new Date(endDateStr)

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return "TBD"
    }

    const optionsShort: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }
    const startFormatted = start.toLocaleDateString("en-US", optionsShort)
    const endFormatted = end.toLocaleDateString("en-US", optionsShort)
    const year = end.getFullYear()

    if (start.getFullYear() === end.getFullYear()) {
      if (start.getMonth() === end.getMonth()) {
        return `${startFormatted} – ${end.getDate()}, ${year}`
      }
      return `${startFormatted} – ${endFormatted}, ${year}`
    }
    return `${startFormatted}, ${start.getFullYear()} – ${endFormatted}, ${year}`
  } catch {
    return "TBD"
  }
}

/**
 * Maps a single FeaturedTournamentItem from GET /api/public/landing to a TournamentEvent for UI display.
 */
export function mapFeaturedTournamentToEvent(item: FeaturedTournamentItem): TournamentEvent {
  const status: EventStatusTab =
    item.statusCategory === "live"
      ? "live"
      : item.statusCategory === "past"
        ? "past"
        : "upcoming"

  const venueString = item.city && !item.venue.includes(item.city)
    ? `${item.venue}, ${item.city}`
    : item.venue

  const teamsCountString =
    typeof item.teamsCount === "number"
      ? `${item.teamsCount} Universities`
      : String(item.teamsCount || "16 Universities")

  const sponsorName = item.sponsor?.name || "FNCTN Official"
  const sponsorBadge =
    item.sponsor?.badge ||
    (item.sponsor?.name ? item.sponsor.name.slice(0, 8).toUpperCase() : "FNCTN")

  const primarySponsor = {
    name: sponsorName,
    tagline: item.sponsor?.tagline || `Presented by ${sponsorName}`,
    badge: sponsorBadge,
    tier: item.sponsor?.tier || undefined,
  }

  const mappedSponsors =
    item.sponsors && item.sponsors.length > 0
      ? item.sponsors.map((s) => ({
          name: s.name,
          tagline: s.tagline || `Presented by ${s.name}`,
          badge: s.badge || s.name.slice(0, 8).toUpperCase(),
          tier: s.tier || undefined,
        }))
      : [primarySponsor]

  const participatingUniversities = Array.isArray(item.participatingUniversities)
    ? item.participatingUniversities
    : [
        "Cairo University",
        "American University in Cairo (AUC)",
        "German University in Cairo (GUC)",
        "British University in Egypt (BUE)",
        "Ain Shams University",
        "MSA University",
      ]

  return {
    id: item.id,
    title: item.title,
    sport: item.sport as TournamentEvent["sport"],
    statusCategory: status,
    date: formatDateRange(item.startDate, item.endDate),
    venue: venueString,
    sponsor: primarySponsor,
    sponsors: mappedSponsors,
    participatingUniversities,
    fanServices:
      item.fanServices && item.fanServices.length > 0
        ? item.fanServices
        : [{ icon: "🏆", label: "Spectator Access" }],
    teamsCount: teamsCountString,
    prize: "EGP 250,000",
    scoreOrWinner:
      status === "live"
        ? "AUC 2 - 1 GUC (Live)"
        : status === "past"
          ? "Champion: AUC Titans"
          : undefined,
    matchClock: status === "live" ? "Live Matchday" : undefined,
    teams: [
      { name: "Cairo Univ Lions", uni: "CU", seed: 1 },
      { name: "AUC Titans", uni: "AUC", seed: 2 },
      { name: "GUC Eagles", uni: "GUC", seed: 3 },
      { name: "BUE Knights", uni: "BUE", seed: 4 },
      { name: "Ain Shams Warriors", uni: "ASU", seed: 5 },
      { name: "MSA Stallions", uni: "MSA", seed: 6 },
    ],
    rulesSummary:
      "Official Collegiate Regulations · Knockout Stages · Full University Rosters",
    image: item.coverImageUrl || getTournamentFallbackImage(item.sport),
  }
}
