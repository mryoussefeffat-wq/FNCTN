"""Pydantic schemas for Tournament Organizer & Match Day Controller."""

from typing import List, Optional, Literal
from pydantic import BaseModel, ConfigDict, Field


TournamentStatusEnum = Literal["live", "upcoming", "completed"]
RollCallStatusEnum = Literal["present", "no_show", "unmarked"]
PaymentReviewStatusEnum = Literal["paid", "pending", "rejected"]
MatchPeriodEnum = Literal[
    "Pre-Match Roll Call",
    "1st Half",
    "Halftime",
    "2nd Half",
    "Extra Time",
    "Penalties",
    "Full-Time (Ended)",
]


class OrganizerSponsorSchema(BaseModel):
    id: Optional[str] = None
    name: str
    tier: Literal["Title", "Presenting", "Official Partner", "Supporter"] = "Title"
    logoUrl: str
    tagline: Optional[str] = None


class OrganizerFanServiceSchema(BaseModel):
    id: Optional[str] = None
    icon: str
    label: str
    enabled: bool = True


class TournamentRulesSchema(BaseModel):
    matchDurationMinutes: int = 80
    extraTimeEnabled: bool = True
    penaltyShootoutEnabled: bool = True
    maxSubstitutes: int = 5
    summary: str = "Standard ECAL collegiate rules."


class OrganizerTournamentSummary(BaseModel):
    id: str
    title: str
    sport: str
    status: TournamentStatusEnum
    startDate: str
    endDate: str
    venue: str
    enrolledTeamsCount: int
    maxTeams: int
    entryFeeEgp: int
    collectedFeesEgp: int
    totalExpectedFeesEgp: int
    pendingVerificationsCount: int


class OrganizerDashboardResponse(BaseModel):
    organizerCommittee: str
    tournaments: List[OrganizerTournamentSummary] = Field(default_factory=list)


class CreateTournamentPayload(BaseModel):
    title: str = Field(..., min_length=3, max_length=150)
    sport: str = Field(..., min_length=2, max_length=50)
    universityLeague: str = Field(..., min_length=2, max_length=100)
    startDate: str
    endDate: str
    venue: str
    pitchName: str
    maxTeams: int = Field(default=16, ge=2, le=128)
    entryFeeEgp: int = Field(default=0, ge=0)
    paymentInstructions: Optional[str] = ""


class TournamentSetupData(BaseModel):
    id: str
    title: str
    sport: str
    rules: TournamentRulesSchema
    sponsors: List[OrganizerSponsorSchema] = Field(default_factory=list)
    fanServices: List[OrganizerFanServiceSchema] = Field(default_factory=list)


class UpdateTournamentSetupPayload(BaseModel):
    rules: Optional[TournamentRulesSchema] = None
    sponsors: Optional[List[OrganizerSponsorSchema]] = None
    fanServices: Optional[List[OrganizerFanServiceSchema]] = None


# Verification Desk Schemas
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
    studentIdCardUrl: str
    nationalIdCardFrontUrl: str
    nationalIdCardBackUrl: str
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


# Match Day Controller Schemas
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
