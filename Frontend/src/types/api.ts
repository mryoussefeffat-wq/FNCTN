/**
 * FNCTN Frontend API Data Contracts & Payload Specifications
 * Fully aligned with Docs/Technical/api_specifications.md, frontend-data-models.md & db.sql
 */

import type {
  LiveMatchControllerState,
  MatchEvent,
  MatchPeriod,
  PaymentReviewStatus,
  PlayerReviewItem,
  RollCallPlayer,
  RollCallStatus,
  TeamPaymentItem,
} from "./organizer"

import type {
  AthleteDocument,
  AthleteProfile,
  MedicalClearance,
  ParticipantAlert,
  ParticipantTeam,
  UpcomingMatch,
  VerificationStatus,
} from "./participant"

// ============================================================================
// Global API Transport Models
// ============================================================================

export interface ApiErrorDetail {
  loc?: (string | number)[]
  msg: string
  type?: string
}

export interface ApiProblemDetails {
  detail: string
  code?: string
  activePortal?: PortalType
  requiredPortal?: PortalType
  errors?: ApiErrorDetail[]
  status?: number
}

// ============================================================================
// Domain 1: Public & Showcase
// ============================================================================

export interface PublicSponsorItem {
  name: string
  badge: string
  tier?: string | null
  tagline?: string | null
  description?: string | null
  logoUrl?: string | null
}

export interface PublicTicketTierItem {
  id: string
  tier: string
  priceEgp: number
  description?: string | null
  totalCapacity: number | null
  remainingCapacity?: number | null
  status: "AVAILABLE" | "LIMITED" | "SOLD_OUT"
  sortOrder: number
}

export interface FeaturedTournamentItem {
  id: string
  title: string
  sport: string
  universityLeague?: string | null
  statusCategory: "live" | "upcoming" | "past"
  isFeatured: boolean
  startDate: string | null
  endDate: string | null
  venue: string | null
  pitchName: string | null
  city: string | null
  coverImageUrl: string | null
  maxTeams: number
  enrolledTeamsCount: number
  teamsCount: number
  prizePoolEgp?: number | null
  rulesSummary: string | null
  sponsor: PublicSponsorItem | null
  sponsors: PublicSponsorItem[]
  participatingUniversities: string[]
  fanServices: {
    icon: string
    label: string
  }[]
  fanTickets?: PublicTicketTierItem[]
  fanTicketModalities?: string | null
}

export interface LandingShowcaseResponse {
  featuredTournament: FeaturedTournamentItem | null
  featuredTournaments: FeaturedTournamentItem[]
}

export interface PublicScheduleTeam {
  id: string
  name: string
  university: string
  code: string
  color: string
}

export interface PublicScheduleMatch {
  matchId: string
  roundNumber: number
  matchNumber: number
  stage: string
  label: string
  teamA: PublicScheduleTeam | null
  teamB: PublicScheduleTeam | null
  placeholderA: string
  placeholderB: string
  scoreA: number
  scoreB: number
  winnerSlot: "teamA" | "teamB" | null
  status: "scheduled" | "live" | "completed" | "postponed" | "cancelled"
  note: string | null
  date: string | null
  startTime: string | null
  endTime: string | null
  venue: string | null
}

export interface PublicScheduleRound {
  roundNumber: number
  title: string
  matches: PublicScheduleMatch[]
}

export interface PublicTournamentScheduleResponse {
  tournamentId: string
  tournamentTitle: string
  sport: string
  statusCategory: "live" | "upcoming" | "past"
  venue: string | null
  startDate: string | null
  endDate: string | null
  champion: PublicScheduleTeam | null
  rounds: PublicScheduleRound[]
}

export type PublicMatchStatusBucket = "ongoing" | "upcoming" | "past"

export interface PublicScoresTournamentOption {
  id: string
  title: string
  sport: string
  statusCategory: "live" | "upcoming" | "past"
  hasGroups: boolean
  hasKnockout: boolean
}

export interface PublicScoresTournamentSummary {
  id: string
  title: string
  sport: string
  statusCategory: "live" | "upcoming" | "past"
  venue: string | null
  startDate: string | null
  endDate: string | null
  pointsWin: number
  pointsDraw: number
  pointsLoss: number
  champion: PublicScheduleTeam | null
}

export interface PublicMatchCenterMatch {
  matchId: string
  tournamentId: string
  tournamentTitle: string
  sport: string
  matchType: "group" | "knockout"
  groupId: string | null
  groupName: string | null
  stage: string
  label: string
  roundNumber: number | null
  matchNumber: number | null
  bracketSlot: number | null
  isThirdPlace: boolean
  status: PublicMatchStatusBucket
  rawStatus: "scheduled" | "live" | "halftime" | "completed" | "postponed"
  note: string | null
  date: string | null
  startTime: string | null
  endTime: string | null
  scheduledTime: string | null
  venue: string | null
  teamA: PublicScheduleTeam | null
  teamB: PublicScheduleTeam | null
  placeholderA: string
  placeholderB: string
  scoreA: number
  scoreB: number
  penaltyScoreA: number | null
  penaltyScoreB: number | null
  winnerSlot: "teamA" | "teamB" | null
  nextMatchId: string | null
  nextMatchSlot: "TEAM_A" | "TEAM_B" | null
}

export interface PublicStandingRow {
  rank: number
  teamId: string
  teamName: string
  university: string
  code: string
  color: string
  played: number
  won: number
  drawn: number
  lost: number
  scored: number
  conceded: number
  diff: number
  points: number
}

export interface PublicGroupStandingTable {
  groupId: string
  groupName: string
  sortOrder: number
  rows: PublicStandingRow[]
}

export interface PublicKnockoutRound {
  roundNumber: number
  title: string
  matches: PublicMatchCenterMatch[]
}

export interface PublicKnockoutBracket {
  rounds: PublicKnockoutRound[]
  thirdPlaceMatch: PublicMatchCenterMatch | null
  champion: PublicScheduleTeam | null
}

export interface PublicMatchCenterResponse {
  tournaments: PublicScoresTournamentOption[]
  selectedTournament: PublicScoresTournamentSummary | null
  matches: PublicMatchCenterMatch[]
  standings: PublicGroupStandingTable[]
  bracket: PublicKnockoutBracket | null
  hasOngoingMatches: boolean
}

export interface MailingListSubscribeRequest {
  email: string
  source?: string
}

export interface MailingListSubscribeResponse {
  subscribed: boolean
  message: string
}

// ============================================================================
// Domain 2: Authentication, Invitations & Onboarding
// ============================================================================

export type CanonicalRole = "ATHLETE" | "ORGANIZER" | "UNI_ADMIN" | "SCOUT" | "ADMIN"
export type InvitableRole = "ORGANIZER" | "UNI_ADMIN" | "SCOUT" | "ADMIN"
export type UserRole = "participant" | "organizer" | "university" | "scout" | "admin"
export type PortalType = "athlete" | "staff" | "university" | "scout"

export interface AuthUser {
  id: string
  email: string
  firstName: string
  lastName: string
  fullName: string
  roles: CanonicalRole[]
  role: UserRole
  activePortal?: PortalType
  universityId?: string | null
  isActive: boolean
  isOnboardingComplete: boolean
  emailVerified: boolean
  verificationStatus?: string | null
  avatarUrl?: string
}

export interface AuthSessionResponse {
  user: AuthUser
  csrfToken: string
  portal?: PortalType | null
}

export interface RegisterRequest {
  email: string
  password: string
  firstName?: string
  lastName?: string
  fullName?: string
}

export interface RegisterResponse {
  user: AuthUser
  csrfToken: string
  nextStep: "onboarding"
}

export interface CheckEmailResponse {
  email: string
  available: boolean
  exists?: boolean
}

export interface AthleteOnboardingRequest {
  firstName: string
  lastName: string
  phoneNumber: string
  gender: "Male" | "Female"
  age: number
  sports: string[]
  university: string
  bio?: string
}

export interface AthleteOnboardingResponse {
  profileId: string
  user: AuthUser
  profile: {
    firstName: string
    lastName: string
    email: string
    phoneNumber: string
    gender: "Male" | "Female"
    age: number
    sports: string[]
    university: string
    bio?: string
  }
}

export interface LoginRequest {
  email: string
  password: string
  portal: PortalType
}

export type LoginResponse = AuthSessionResponse

export interface RefreshResponse {
  user: AuthUser
  csrfToken: string
}

export interface ForgotPasswordRequest {
  email: string
}

export interface ForgotPasswordResponse {
  message: string
}

export interface ResetPasswordRequest {
  token: string
  newPassword: string
}

export interface ResetPasswordResponse {
  message: string
}

export interface VerifyEmailRequest {
  token: string
}

export interface VerifyEmailResponse {
  message: string
}

export interface CreateInvitationRequest {
  email: string
  role: InvitableRole
  universityId?: string | null
  expiresInHours?: number
}

export interface InvitationResponse {
  id: string
  email: string
  role: InvitableRole
  universityId?: string | null
  expiresAt: string
  message: string
}

export interface InvitationPreviewResponse {
  email: string
  role: InvitableRole
  universityId?: string | null
  existingAccount: boolean
  expiresAt: string
}

export interface AcceptInvitationRequest {
  token: string
  password?: string
  currentPassword?: string
  firstName?: string
  lastName?: string
}

export interface AcceptInvitationResponse {
  user: AuthUser
  csrfToken: string
  mode: "user_created" | "role_appended"
  passwordUnchanged: boolean
}

// ============================================================================
// Domain 3: Participant (Athlete) & Teams
// ============================================================================

export interface ActiveTeamSummary {
  id: string
  name: string
  code: string
  membersCount: number
  verifiedCount: number
  role?: string
  isCaptain?: boolean
}

export interface AthleteDashboardResponse {
  athlete: {
    id: string
    fullName: string
    university: string
    verificationStatus: VerificationStatus
  }
  upcomingMatches: UpcomingMatch[]
  activeTeamSummary?: ActiveTeamSummary | null
  alerts: ParticipantAlert[]
}

export interface UpdateAthleteProfilePayload {
  university?: string
  phone?: string
  faculty?: string
  academicYear?: string
  studentIdNumber?: string
  nationalIdNumber?: string
  sports?: string[]
  primaryPosition?: string
  jerseyNumber?: number | null
  dominantFoot?: "Right" | "Left" | "Both" | "None"
  heightCm?: number | null
  weightKg?: number | null
  bio?: string
  photoUrl?: string
  studentIdCardUrl?: string
  nationalIdFrontUrl?: string
  medicalClearance?: MedicalClearance
}

export interface DocumentUploadResponse {
  documentType: "student_id" | "national_id_front" | "national_id_back"
  fileUrl: string
  verificationStatus: VerificationStatus
}

export interface OpenTournamentItem {
  id: string
  title: string
  sport: string
  dates: string
  venue: string
  entryFee: string
  minTeamSize: number
  status?: string
}

export interface TeamsHubResponse {
  teams: ParticipantTeam[]
  openTournaments: OpenTournamentItem[]
}

export interface CreateTeamPayload {
  name: string
  sport: string
  university: string
  color?: string
  logoUrl?: string
}

export interface JoinTeamPayload {
  code: string
}

export interface TeamPreview {
  id: string
  name: string
  code: string
  sport: string
  university: string
  logoUrl?: string
  color?: string
  captainName?: string
  membersCount: number
}

export interface TournamentApplicationPayload {
  teamId: string
  captainCertified: boolean
}

export interface TournamentApplicationResponse {
  applicationId: string
  tournamentId: string
  teamId: string
  status: "applied" | "approved" | "rejected"
  submittedAt: string
}

// ============================================================================
// Domain 4: Tournament Organizer (Shared Review & Match Day Models)
// Canonical tournament CRUD/visibility contracts live in services/organizerService.ts
// ============================================================================

export interface TournamentVisibilityPayload {
  isPublished: boolean
}

export interface TournamentVisibilityResponse {
  tournamentId: string
  isPublished: boolean
  isFeatured: boolean
}

export interface TournamentFeaturedResponse {
  tournamentId: string | null
  isFeatured: boolean
}

export interface VerificationDeskResponse {
  tournamentId: string
  tournamentTitle: string
  pendingPayments: TeamPaymentItem[]
  playerCardReviews: PlayerReviewItem[]
}

export interface PaymentReviewPayload {
  status: PaymentReviewStatus
  rejectionReason?: string
}

export interface PlayerCardReviewPayload {
  status: "verified" | "rejected"
  rejectionReason?: string
}

// Match Day Controller Models
export interface RollCallUpdatePayload {
  playerId: string
  status: RollCallStatus
}

export interface MatchScoreEventPayload {
  type: "goal" | "yellow_card" | "red_card" | "substitution"
  team: "teamA" | "teamB"
  playerName: string
  minute: number
  details?: string
}

export interface MatchScoreEventResponse {
  matchId: string
  scoreA: number
  scoreB: number
  eventLoggedId: string
}

export interface MatchClockUpdatePayload {
  action: "start" | "pause" | "reset" | "set_period"
  clockSeconds?: number
  period?: MatchPeriod
}

export interface EndMatchPayload {
  winnerTeamId?: string
}

// ============================================================================
// Domain 5: University Admin & Scouting
// ============================================================================

export interface StudentReviewQueueItem {
  id: string
  studentName: string
  studentAcademicId: string
  nationalIdNumber: string
  faculty: string
  academicYear: string
  primarySport: string
  avatarUrl: string
  studentIdCardUrl: string
  nationalIdFrontUrl?: string
  nationalIdBackUrl?: string
  submittedAt: string
  status: "pending" | "approved" | "rejected"
  rejectionReason?: string
}

export interface StudentIdQueueResponse {
  universityId: string
  universityName: string
  pendingCount: number
  students: StudentReviewQueueItem[]
}

export interface StudentClearancePayload {
  status: "approved" | "rejected"
  rejectionReason?: string
}

export interface UniversityTeamMemberItem {
  studentId: string
  name: string
  jerseyNumber: number
  position: string
  faculty: string
  isEnrolledVerified: boolean
}

export interface UniversityTeamApprovalItem {
  id: string
  teamName: string
  teamLogoUrl: string
  sport: string
  targetTournamentTitle: string
  captainName: string
  captainEmail: string
  status: "pending" | "approved" | "rejected"
  officialPermitCode?: string
  rejectionReason?: string
  teamMembers: UniversityTeamMemberItem[]
}

export interface UniversityTeamsResponse {
  universityId: string
  teams: UniversityTeamApprovalItem[]
}

export interface TeamClearancePayload {
  status: "approved" | "rejected"
  officialPermitCode?: string
  rejectionReason?: string
}

export interface UniversityDirectoryItem {
  id: string
  name: string
  city?: string
  logoUrl?: string
}

export interface UniversityDirectoryResponse {
  universities: UniversityDirectoryItem[]
}

export interface UniversityOnboardingRequest {
  universityId: string
  universityName: string
  officialTitle: string
  department: string
  officePhone: string
  officeLocation: string
}

export interface UniversityOnboardingResponse {
  success: boolean
  universityId: string
  universityName: string
  officialTitle: string
  department: string
  officePhone: string
  officeLocation: string
  isOnboardingComplete: boolean
}

export interface ScoutAthleteItem {
  id: string
  fullName: string
  university: string
  sport: string
  primaryPosition: string
  age: number
  heightCm?: number
  dominantFoot?: "Right" | "Left" | "Both"
  avatarUrl: string
  stats: {
    matchesPlayed: number
    goalsOrPoints: number
    assists?: number
    mvpAwards: number
  }
  isBookmarked: boolean
}

export interface TalentDirectoryQuery {
  sport?: string
  university?: string
  position?: string
  minGoals?: number
  search?: string
  page?: number
  limit?: number
}

export interface TalentDirectoryResponse {
  totalAthletesCount: number
  page: number
  limit: number
  athletes: ScoutAthleteItem[]
}

export interface ScoutBookmarkPayload {
  athleteId: string
  notes?: string
}

// ============================================================================
// Domain 6: Platform Admin
// ============================================================================

export interface PlatformMetrics {
  totalUsersCount: number
  totalAthletesCount: number
  totalOrganizersCount: number
  totalUniversitiesCount: number
  activeTournamentsCount: number
  liveMatchesNowCount: number
  totalFeesProcessedEgp: number
}

export interface SystemHealthTelemetry {
  databaseStatus: "healthy" | "degraded" | "down"
  storageStatus: "healthy" | "degraded" | "down"
  apiLatencyMs: number
}

export interface AuditLogItem {
  id: string
  eventType: string
  description: string
  actorEmail: string
  timestamp: string
}

export interface AdminDashboardResponse {
  metrics: PlatformMetrics
  systemHealth: SystemHealthTelemetry
  recentActivity: AuditLogItem[]
}

export interface AdminUserItem {
  id: string
  email: string
  fullName: string
  role: UserRole
  universityName?: string
  status: "active" | "suspended" | "pending_approval"
  createdAt: string
  lastLoginAt?: string
}

export interface UserManagementQuery {
  page?: number
  limit?: number
  role?: UserRole
  status?: "active" | "suspended" | "pending_approval"
  search?: string
}

export interface UserManagementResponse {
  totalUsersCount: number
  page: number
  limit: number
  users: AdminUserItem[]
}

export interface UpdateUserRolePayload {
  role: UserRole
}

export interface UpdateUserStatusPayload {
  status: "active" | "suspended"
  reason?: string
}
