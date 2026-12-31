"""Pydantic schemas for Tournament Organizer Portal (Staff / Committee Pitch Tools)."""

from typing import Dict, List, Optional, Literal
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field, model_validator


TournamentStatusEnum = Literal["live", "upcoming", "completed"]
TicketTierStatusEnum = Literal["AVAILABLE", "LIMITED", "SOLD_OUT"]
RollCallStatusEnum = Literal["present", "no_show", "unmarked"]
PaymentReviewStatusEnum = Literal["paid", "pending", "rejected"]
FixtureMatchStatusEnum = Literal["scheduled", "completed", "postponed", "cancelled"]
BracketSizeEnum = Literal[4, 8, 16]
MatchPeriodEnum = Literal[
    "Pre-Match Roll Call",
    "1st Half",
    "Halftime",
    "2nd Half",
    "Extra Time",
    "Penalties",
    "Full-Time (Ended)",
]


# ==========================================
# TOURNAMENT INFO, SPONSORS & FAN SERVICES
# ==========================================
class OrganizerSponsorSchema(BaseModel):
    id: Optional[str] = None
    name: str
    badge: Optional[str] = None
    tier: Literal["Title", "Presenting", "Official Partner", "Supporter"] = "Official Partner"
    logoUrl: Optional[str] = ""
    tagline: Optional[str] = None
    description: Optional[str] = None


class OrganizerFanServiceSchema(BaseModel):
    id: Optional[str] = None
    icon: Optional[str] = ""
    label: str
    enabled: bool = True


class FanTicketTierInput(BaseModel):
    id: Optional[UUID] = None
    tier: str = Field(..., min_length=1, max_length=100)
    priceEgp: int = Field(default=0, ge=0)
    description: Optional[str] = None
    totalCapacity: Optional[int] = Field(default=None, ge=0)
    status: TicketTierStatusEnum = "AVAILABLE"
    sortOrder: Optional[int] = Field(default=None, ge=0)


class FanTicketTierSchema(BaseModel):
    id: str
    tier: str
    priceEgp: int = 0
    description: Optional[str] = None
    totalCapacity: Optional[int] = None
    soldCount: int = 0
    status: TicketTierStatusEnum = "AVAILABLE"
    sortOrder: int = 0


class TournamentRulesSchema(BaseModel):
    matchDurationMinutes: int = 90
    extraTimeEnabled: bool = False
    penaltyShootoutEnabled: bool = False
    maxSubstitutes: int = 5
    summary: str = ""


class OrganizerTournamentSummary(BaseModel):
    id: str
    title: str
    sport: str
    universityLeague: str = ""
    status: TournamentStatusEnum
    startDate: Optional[str] = None
    endDate: Optional[str] = None
    venue: str
    pitchName: str = ""
    city: Optional[str] = None
    coverImageUrl: Optional[str] = None
    isPublished: bool = False
    isFeatured: bool = False
    enrolledTeamsCount: int
    maxTeams: int
    entryFeeEgp: int
    prizePoolEgp: Optional[int] = None
    showPrizePool: bool = False
    showFanTickets: bool = False
    showTicketCapacity: bool = False
    fanTicketModalities: Optional[str] = None
    fanTickets: List[FanTicketTierSchema] = Field(default_factory=list)
    collectedFeesEgp: int
    totalExpectedFeesEgp: int
    pendingVerificationsCount: int
    fanServices: List[OrganizerFanServiceSchema] = Field(default_factory=list)


class OrganizerDashboardResponse(BaseModel):
    organizerCommittee: str
    distinctUniversitiesCount: int = 0
    pendingIdCount: int = 0
    pendingFeeCount: int = 0
    tournaments: List[OrganizerTournamentSummary] = Field(default_factory=list)


class TournamentDropdownItem(BaseModel):
    id: str
    title: str
    sport: str
    status: TournamentStatusEnum
    isPublished: bool = False
    isFeatured: bool = False
    enrolledTeamsCount: int
    maxTeams: int
    bracketSize: BracketSizeEnum = 8


class CreateTournamentPayload(BaseModel):
    title: str = Field(..., min_length=3, max_length=150)
    sport: str = Field(..., min_length=2, max_length=50)
    universityLeague: Optional[str] = Field(default="Egyptian Inter-University League", max_length=150)
    status: TournamentStatusEnum = "upcoming"
    startDate: Optional[str] = None
    endDate: Optional[str] = None
    venue: str = Field(..., min_length=2, max_length=255)
    pitchName: Optional[str] = ""
    city: Optional[str] = Field(default=None, max_length=100)
    coverImageUrl: Optional[str] = None
    isPublished: bool = False
    maxTeams: int = Field(default=8, ge=2, le=128)
    entryFeeEgp: int = Field(default=0, ge=0)
    prizePoolEgp: Optional[int] = Field(default=None, ge=0)
    showPrizePool: bool = False
    showFanTickets: bool = False
    showTicketCapacity: bool = False
    fanTicketModalities: Optional[str] = None
    fanTickets: List[FanTicketTierInput] = Field(default_factory=list)
    paymentInstructions: Optional[str] = ""
    rulesSummary: Optional[str] = ""
    bracketSize: Optional[BracketSizeEnum] = None
    fanServices: List[OrganizerFanServiceSchema] = Field(default_factory=list)
    sponsors: List[OrganizerSponsorSchema] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_visibility_invariants(self) -> "CreateTournamentPayload":
        if self.showPrizePool and (self.prizePoolEgp is None or self.prizePoolEgp <= 0):
            raise ValueError(
                "Enter a positive prize pool amount (EGP) before enabling prize visibility on the website."
            )
        has_tiers = any(t.tier.strip() for t in self.fanTickets)
        has_modalities = bool((self.fanTicketModalities or "").strip())
        if self.showFanTickets and not has_tiers and not has_modalities:
            raise ValueError(
                "Add at least one fan ticket tier or entry modality details before showing fan tickets on the website."
            )
        return self


class TournamentSetupData(BaseModel):
    id: str
    title: str
    sport: str
    universityLeague: str = ""
    status: TournamentStatusEnum = "upcoming"
    startDate: Optional[str] = None
    endDate: Optional[str] = None
    venue: str = ""
    pitchName: str = ""
    city: Optional[str] = None
    coverImageUrl: Optional[str] = None
    isPublished: bool = False
    isFeatured: bool = False
    maxTeams: int = 8
    enrolledTeamsCount: int = 0
    entryFeeEgp: int = 0
    prizePoolEgp: Optional[int] = None
    showPrizePool: bool = False
    showFanTickets: bool = False
    showTicketCapacity: bool = False
    fanTicketModalities: Optional[str] = None
    fanTickets: List[FanTicketTierSchema] = Field(default_factory=list)
    paymentInstructions: str = ""
    bracketSize: BracketSizeEnum = 8
    rules: TournamentRulesSchema
    sponsors: List[OrganizerSponsorSchema] = Field(default_factory=list)
    fanServices: List[OrganizerFanServiceSchema] = Field(default_factory=list)


class UpdateTournamentSetupPayload(BaseModel):
    title: Optional[str] = None
    sport: Optional[str] = None
    universityLeague: Optional[str] = None
    status: Optional[TournamentStatusEnum] = None
    startDate: Optional[str] = None
    endDate: Optional[str] = None
    venue: Optional[str] = None
    pitchName: Optional[str] = None
    city: Optional[str] = Field(default=None, max_length=100)
    coverImageUrl: Optional[str] = None
    isPublished: Optional[bool] = None
    maxTeams: Optional[int] = Field(default=None, ge=2, le=128)
    entryFeeEgp: Optional[int] = Field(default=None, ge=0)
    prizePoolEgp: Optional[int] = Field(default=None, ge=0)
    showPrizePool: Optional[bool] = None
    showFanTickets: Optional[bool] = None
    showTicketCapacity: Optional[bool] = None
    fanTicketModalities: Optional[str] = None
    fanTickets: Optional[List[FanTicketTierInput]] = None
    paymentInstructions: Optional[str] = None
    rulesSummary: Optional[str] = None
    rules: Optional[TournamentRulesSchema] = None
    sponsors: Optional[List[OrganizerSponsorSchema]] = None
    fanServices: Optional[List[OrganizerFanServiceSchema]] = None

    @model_validator(mode="after")
    def validate_visibility_invariants(self) -> "UpdateTournamentSetupPayload":
        if (
            self.showPrizePool is True
            and "prizePoolEgp" in self.model_fields_set
            and (self.prizePoolEgp is None or self.prizePoolEgp <= 0)
        ):
            raise ValueError(
                "Enter a positive prize pool amount (EGP) before enabling prize visibility on the website."
            )
        if (
            self.showFanTickets is True
            and "fanTickets" in self.model_fields_set
            and "fanTicketModalities" in self.model_fields_set
        ):
            has_tiers = any(t.tier.strip() for t in (self.fanTickets or []))
            has_modalities = bool((self.fanTicketModalities or "").strip())
            if not has_tiers and not has_modalities:
                raise ValueError(
                    "Add at least one fan ticket tier or entry modality details before showing fan tickets on the website."
                )
        return self


class TournamentVisibilityPayload(BaseModel):
    isPublished: bool


class TournamentVisibilityResponse(BaseModel):
    tournamentId: str
    isPublished: bool
    isFeatured: bool


class TournamentFeaturedResponse(BaseModel):
    tournamentId: Optional[str] = None
    isFeatured: bool


# ==========================================
# TOURNAMENTS STUDIO: BRACKET SETUP & SCHEDULE
# ==========================================
class TournamentTeamSlotSchema(BaseModel):
    id: str
    name: str
    university: str
    code: str
    color: Optional[str] = "#A60E13"
    status: Literal["verified", "pending"] = "verified"


class BracketMatchSlotSchema(BaseModel):
    id: Optional[str] = None
    matchNumber: int = Field(..., ge=1)
    label: str
    teamAId: Optional[str] = None
    teamBId: Optional[str] = None


class TournamentBracketResponse(BaseModel):
    tournamentId: str
    bracketSize: BracketSizeEnum
    assignedTeams: List[TournamentTeamSlotSchema] = Field(default_factory=list)
    bracketMatches: List[BracketMatchSlotSchema] = Field(default_factory=list)


class SaveTournamentBracketPayload(BaseModel):
    bracketSize: BracketSizeEnum
    bracketMatches: List[BracketMatchSlotSchema] = Field(default_factory=list)


class MatchScheduleItemSchema(BaseModel):
    matchId: str
    stage: str
    label: str
    teamAName: Optional[str] = None
    teamBName: Optional[str] = None
    date: str = ""
    startTime: str = ""
    endTime: str = ""
    venue: str = ""


class TournamentScheduleResponse(BaseModel):
    tournamentId: str
    defaultVenue: str = ""
    matches: List[MatchScheduleItemSchema] = Field(default_factory=list)


class SaveMatchScheduleInput(BaseModel):
    matchId: str
    date: str = ""
    startTime: str = ""
    endTime: str = ""
    venue: str = ""


class SaveTournamentSchedulePayload(BaseModel):
    schedules: List[SaveMatchScheduleInput] = Field(default_factory=list)


# ==========================================
# MANAGE TEAMS & UNIVERSITY ROSTERS
# ==========================================
class UniversityPlayerCandidateSchema(BaseModel):
    id: str
    name: str
    university: str
    faculty: str = ""
    sport: str = "Football"
    position: str = ""
    jerseyNumber: int = 0
    studentAcademicId: str = ""
    avatarUrl: str = "/standard-athlete-avatar.jpg"
    verificationStatus: Literal["verified", "pending"] = "pending"
    otherTeamNames: List[str] = Field(default_factory=list)


class OrganizerManagedTeamSchema(BaseModel):
    id: str
    name: str
    code: str
    university: str
    sport: str
    color: str = "#A60E13"
    createdAt: str
    captainPlayerId: Optional[str] = None
    playerIds: List[str] = Field(default_factory=list)
    playerCount: int = 0


class CreateOrganizerTeamPayload(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)
    university: str = Field(..., min_length=2, max_length=255)
    sport: str = Field(..., min_length=2, max_length=50)
    code: Optional[str] = Field(default=None, max_length=10)
    color: Optional[str] = Field(default="#A60E13", max_length=7)


class TeamRosterResponse(BaseModel):
    teamId: str
    teamName: str
    university: str
    captainPlayerId: Optional[str] = None
    players: List[UniversityPlayerCandidateSchema] = Field(default_factory=list)


class UniversityPlayersResponse(BaseModel):
    university: str
    total: int
    page: int
    limit: int
    players: List[UniversityPlayerCandidateSchema] = Field(default_factory=list)


class AddTeamPlayersPayload(BaseModel):
    playerIds: List[str] = Field(..., min_length=1)


class SetTeamCaptainPayload(BaseModel):
    playerId: str


# ==========================================
# TOURNAMENT ENROLLMENTS
# ==========================================
class TournamentEnrollmentsResponse(BaseModel):
    tournamentId: str
    tournamentTitle: str
    sport: str
    maxTeams: int
    enrolledTeams: List[TournamentTeamSlotSchema] = Field(default_factory=list)


class EnrollTeamPayload(BaseModel):
    teamId: str


# ==========================================
# FIXTURES CONTROL (BRACKET RESULTS & ACTIONS)
# ==========================================
class FixtureMatchSchema(BaseModel):
    matchId: str
    roundNumber: int
    matchNumber: int
    stage: str
    label: str
    teamA: Optional[TournamentTeamSlotSchema] = None
    teamB: Optional[TournamentTeamSlotSchema] = None
    placeholderA: str = "TBD"
    placeholderB: str = "TBD"
    scoreA: int = 0
    scoreB: int = 0
    winnerSlot: Optional[Literal["teamA", "teamB"]] = None
    winnerTeamId: Optional[str] = None
    status: FixtureMatchStatusEnum = "scheduled"
    note: Optional[str] = None
    date: str = ""
    startTime: str = ""
    endTime: str = ""
    venue: str = ""


class FixtureRoundSchema(BaseModel):
    roundNumber: int
    title: str
    matches: List[FixtureMatchSchema] = Field(default_factory=list)


class TournamentFixturesResponse(BaseModel):
    tournamentId: str
    tournamentTitle: str
    sport: str
    bracketSize: BracketSizeEnum
    champion: Optional[TournamentTeamSlotSchema] = None
    rounds: List[FixtureRoundSchema] = Field(default_factory=list)


class UpdateFixtureMatchPayload(BaseModel):
    scoreA: int = Field(default=0, ge=0)
    scoreB: int = Field(default=0, ge=0)
    status: FixtureMatchStatusEnum = "scheduled"
    winnerSlot: Optional[Literal["teamA", "teamB"]] = None
    note: Optional[str] = None


# ==========================================
# VERIFICATION & PAYMENT REVIEW DESK
# ==========================================
class TeamPaymentItemSchema(BaseModel):
    id: str
    tournamentId: str
    tournamentTitle: str
    teamId: str
    teamName: str
    university: str
    amountEgp: int
    method: Literal["InstaPay", "Bank Transfer", "Cash Desk"]
    referenceCode: str
    receiptImageUrl: str
    submittedAt: str
    status: PaymentReviewStatusEnum
    rejectionReason: Optional[str] = None
    rosterCount: int = 0
    rosterVerifiedCount: int = 0


class PlayerReviewItemSchema(BaseModel):
    id: str
    tournamentId: str
    tournamentTitle: str
    teamId: str
    teamName: str
    university: str
    playerName: str
    jerseyNumber: int
    position: str
    avatarUrl: str
    studentIdCardUrl: str = ""
    nationalIdCardFrontUrl: str = ""
    nationalIdCardBackUrl: str = ""
    studentAcademicId: str
    nationalIdNumber: str
    submittedAt: str
    status: Literal["pending", "verified", "rejected"]
    rejectionReason: Optional[str] = None


class VerificationDeskResponse(BaseModel):
    tournamentId: str
    tournamentTitle: str
    pendingPayments: List[TeamPaymentItemSchema] = Field(default_factory=list)
    playerCardReviews: List[PlayerReviewItemSchema] = Field(default_factory=list)


class PaymentReviewPayload(BaseModel):
    status: PaymentReviewStatusEnum
    rejectionReason: Optional[str] = None


class PlayerCardReviewPayload(BaseModel):
    status: Literal["verified", "rejected"]
    rejectionReason: Optional[str] = None


# ==========================================
# LEGACY LIVE MATCH CONTROLLER SCHEMAS (KEPT FOR BACKWARD COMPATIBILITY)
# ==========================================
class RollCallPlayerSchema(BaseModel):
    id: str
    name: str
    jerseyNumber: int
    position: str
    photoUrl: str
    isCaptain: bool = False
    verificationStatus: Literal["verified", "pending", "rejected"] = "verified"
    rollCallStatus: RollCallStatusEnum = "present"
    checkInTime: Optional[str] = None


class ControllerTeamSchema(BaseModel):
    id: str
    name: str
    university: str
    logoUrl: str
    score: int = 0
    roster: List[RollCallPlayerSchema] = Field(default_factory=list)


class MatchEventSchema(BaseModel):
    id: str
    minute: int
    type: Literal["goal", "yellow_card", "red_card", "substitution"]
    team: Literal["teamA", "teamB"]
    playerName: str
    details: Optional[str] = None


class LiveMatchControllerState(BaseModel):
    id: str
    tournamentId: str
    tournamentTitle: str
    stage: str
    pitch: str
    scheduledTime: str
    teamA: ControllerTeamSchema
    teamB: ControllerTeamSchema
    clockSeconds: int = 0
    clockRunning: bool = False
    period: MatchPeriodEnum = "Pre-Match Roll Call"
    events: List[MatchEventSchema] = Field(default_factory=list)
    isEnded: bool = False
    winnerTeamId: Optional[str] = None

    model_config = ConfigDict(populate_by_name=True)


class RollCallUpdatePayload(BaseModel):
    playerId: str
    status: RollCallStatusEnum


class MatchScoreEventPayload(BaseModel):
    type: Literal["goal", "yellow_card", "red_card", "substitution"]
    team: Literal["teamA", "teamB"]
    playerName: str
    minute: int
    details: Optional[str] = None


class MatchScoreEventResponse(BaseModel):
    matchId: str
    scoreA: int
    scoreB: int
    eventLoggedId: str


class MatchClockUpdatePayload(BaseModel):
    action: Literal["start", "pause", "reset", "set_period"]
    clockSeconds: Optional[int] = None
    period: Optional[MatchPeriodEnum] = None


class EndMatchPayload(BaseModel):
    winnerTeamId: Optional[str] = None
