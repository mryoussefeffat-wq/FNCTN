/**
 * Domain Interfaces for FNCTN Organizer Pages (Tournament Committee)
 * Section 3: Organizer Pages in fnctn_frontend_architecture.md
 */

export type TournamentStatus = "live" | "upcoming" | "completed"
export type TicketTierStatus = "AVAILABLE" | "LIMITED" | "SOLD_OUT"

export interface OrganizerFanTicketTier {
  id: string | null
  clientKey?: string
  tier: string
  priceEgp: number
  description?: string | null
  totalCapacity: number | null
  soldCount: number
  status: TicketTierStatus
  sortOrder: number
}

export interface OrganizerSponsor {
  id: string
  name: string
  badge?: string | null
  tier: "Title" | "Presenting" | "Official Partner" | "Supporter"
  logoUrl: string
  tagline?: string | null
  description?: string | null
}

export interface OrganizerFanService {
  id: string
  icon: string
  label: string
  enabled: boolean
}

export interface TournamentRules {
  matchDurationMinutes: number
  extraTimeEnabled: boolean
  penaltyShootoutEnabled: boolean
  maxSubstitutes: number
  summary: string
}

export interface TournamentTeamSlot {
  id: string
  name: string
  university: string
  code: string
  color?: string
  status?: "verified" | "pending"
}

export interface UniversityPlayerCandidate {
  id: string
  name: string
  university: string
  faculty: string
  sport: string
  position: string
  jerseyNumber: number
  studentAcademicId: string
  avatarUrl: string
  verificationStatus: "verified" | "pending"
}

export interface OrganizerManagedTeam {
  id: string
  name: string
  code: string
  university: string
  sport: string
  color: string
  createdAt: string
  captainPlayerId?: string
  playerIds: string[]
}

export interface BracketMatchNode {
  id: string
  matchNumber: number
  label: string
  teamAId: string | null
  teamBId: string | null
}

export interface MatchScheduleEntry {
  matchId: string
  stage: string
  label: string
  date: string
  startTime: string
  endTime: string
  venue: string
}

export type FixtureMatchStatus = "scheduled" | "live" | "completed" | "postponed" | "cancelled"
export type MatchType = "group" | "knockout"

export interface FixtureMatchResult {
  matchId: string
  scoreA: number
  scoreB: number
  winnerSlot: "teamA" | "teamB" | null
  status: FixtureMatchStatus
  note?: string
}

export interface CommitteeTournament {
  id: string
  title: string
  sport: string
  universityLeague: string
  status: TournamentStatus
  startDate: string | null
  endDate: string | null
  venue: string
  pitchName: string
  city?: string | null
  coverImageUrl?: string | null
  isPublished: boolean
  isFeatured: boolean
  maxTeams: number
  enrolledTeamsCount: number
  entryFeeEgp: number
  prizePoolEgp?: number | null
  showPrizePool?: boolean
  showFanTickets?: boolean
  showTicketCapacity?: boolean
  fanTicketModalities?: string | null
  fanTickets?: OrganizerFanTicketTier[]
  pointsWin?: number
  pointsDraw?: number
  pointsLoss?: number
  includeThirdPlace?: boolean
  paymentInstructions: string
  rules: TournamentRules
  fanServices: OrganizerFanService[]
  sponsors: OrganizerSponsor[]
  collectedFeesEgp: number
  totalExpectedFeesEgp: number
  pendingVerificationsCount: number
  assignedTeams?: TournamentTeamSlot[]
  bracketSize?: 4 | 8 | 16
  bracketMatches?: BracketMatchNode[]
  matchSchedules?: MatchScheduleEntry[]
  fixtureResults?: Record<string, FixtureMatchResult>
}

// Verification Desk Types
export type IdVerificationStatus = "pending" | "verified" | "rejected"

export interface PlayerReviewItem {
  id: string
  tournamentId: string
  tournamentTitle: string
  teamId: string
  teamName: string
  university: string
  playerName: string
  jerseyNumber: number
  position: string
  avatarUrl: string
  studentIdCardUrl: string
  nationalIdCardFrontUrl: string
  nationalIdCardBackUrl: string
  studentAcademicId: string
  nationalIdNumber: string
  submittedAt: string
  status: IdVerificationStatus
  rejectionReason?: string
}

export type PaymentReviewStatus = "paid" | "pending" | "rejected"

export interface TeamPaymentItem {
  id: string
  tournamentId: string
  tournamentTitle: string
  teamId: string
  teamName: string
  university: string
  amountEgp: number
  method: "InstaPay" | "Bank Transfer" | "Cash Desk"
  referenceCode: string
  receiptImageUrl: string
  submittedAt: string
  status: PaymentReviewStatus
  rejectionReason?: string
  rosterCount: number
  rosterVerifiedCount: number
}

// Match Day Controller Types
export type RollCallStatus = "present" | "no_show" | "unmarked"

export interface RollCallPlayer {
  id: string
  name: string
  jerseyNumber: number
  position: string
  photoUrl: string
  isCaptain: boolean
  verificationStatus: "verified" | "pending" | "rejected"
  rollCallStatus: RollCallStatus
  checkInTime?: string
}

export type MatchPeriod =
  | "Pre-Match Roll Call"
  | "1st Half"
  | "Halftime"
  | "2nd Half"
  | "Extra Time"
  | "Penalties"
  | "Full-Time (Ended)"

export interface MatchEvent {
  id: string
  minute: number
  type: "goal" | "yellow_card" | "red_card" | "substitution"
  team: "teamA" | "teamB"
  playerName: string
  details?: string
}

export interface LiveMatchControllerState {
  id: string
  tournamentId: string
  tournamentTitle: string
  stage: string
  pitch: string
  scheduledTime: string
  teamA: {
    id: string
    name: string
    university: string
    logoUrl: string
    score: number
    roster: RollCallPlayer[]
  }
  teamB: {
    id: string
    name: string
    university: string
    logoUrl: string
    score: number
    roster: RollCallPlayer[]
  }
  clockSeconds: number
  clockRunning: boolean
  period: MatchPeriod
  events: MatchEvent[]
  isEnded: boolean
  winnerTeamId?: string
}
