export type EventStatusTab = "live" | "upcoming" | "past"

export interface FanService {
  icon: string
  label: string
}

export interface TournamentSponsor {
  name: string
  badge: string
  tier?: string | null
  tagline?: string | null
  description?: string | null
  logoUrl?: string | null
}

export interface PublicTicketTier {
  id: string
  tier: string
  priceEgp: number
  description: string | null
  totalCapacity: number | null
  remainingCapacity: number | null
  status: "AVAILABLE" | "LIMITED" | "SOLD_OUT"
  sortOrder: number
}

export interface TournamentEvent {
  id: string
  title: string
  sport: string
  universityLeague?: string | null
  statusCategory: EventStatusTab
  isFeatured: boolean
  date: string
  venue: string
  city?: string | null
  sponsor: TournamentSponsor | null
  sponsors: TournamentSponsor[]
  participatingUniversities: string[]
  fanServices: FanService[]
  fanTickets: PublicTicketTier[]
  fanTicketModalities: string | null
  ticketSummaryLabel: string | null
  enrolledTeamsCount: number
  maxTeams: number
  teamsCount: string
  prizePoolEgp: number | null
  prize: string | null
  rulesSummary: string | null
  image: string
}
