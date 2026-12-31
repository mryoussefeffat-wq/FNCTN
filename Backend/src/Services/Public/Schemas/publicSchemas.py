"""Pydantic schemas for Public Showcase endpoints."""

from typing import List, Literal, Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field


PublicTournamentStatus = Literal["live", "upcoming", "past"]


class SponsorSchema(BaseModel):
    name: str = Field(..., description="Brand sponsor name")
    badge: str = Field(..., description="Short logo badge code (e.g. REDBULL)")
    tier: Optional[str] = Field(default=None, description="Sponsor tier (e.g. Title)")
    tagline: Optional[str] = Field(default=None, description="Sponsor tagline")
    description: Optional[str] = Field(default=None, description="What the sponsor provides")
    logoUrl: Optional[str] = Field(default=None, description="Brand icon URL")


class FanServiceSchema(BaseModel):
    icon: str = Field(default="", description="Optional icon emoji or indicator")
    label: str = Field(..., description="Fan amenity description")


class PublicTicketTierSchema(BaseModel):
    id: str = Field(..., description="Ticket tier UUID")
    tier: str = Field(..., description="Ticket tier display name (e.g. General Admission, VIP)")
    priceEgp: int = Field(default=0, ge=0, description="Ticket price in EGP (0 = Free)")
    description: Optional[str] = Field(default=None, description="Short tier perk or access note")
    totalCapacity: Optional[int] = Field(
        default=None, description="Maximum ticket allocation (None = Unlimited)"
    )
    remainingCapacity: Optional[int] = Field(
        default=None, description="Remaining tickets when totalCapacity is set"
    )
    status: Literal["AVAILABLE", "LIMITED", "SOLD_OUT"] = Field(
        default="AVAILABLE", description="Current availability status"
    )
    sortOrder: int = Field(default=0, description="Organizer-defined display order")


class FeaturedTournamentSchema(BaseModel):
    id: str = Field(..., description="Tournament UUID")
    title: str = Field(..., description="Tournament title")
    sport: str = Field(..., description="Sport category")
    universityLeague: Optional[str] = Field(default=None, description="League affiliation")
    statusCategory: PublicTournamentStatus = Field(
        ..., description="Normalized public status category (live | upcoming | past)"
    )
    isFeatured: bool = Field(
        default=False, description="Whether explicitly selected as the featured website hero"
    )
    startDate: Optional[str] = Field(default=None, description="Commencement ISO timestamp")
    endDate: Optional[str] = Field(default=None, description="Conclusion ISO timestamp")
    venue: Optional[str] = Field(default=None, description="Host stadium / facility")
    pitchName: Optional[str] = Field(default=None, description="Default pitch name")
    city: Optional[str] = Field(default=None, description="Host city / governorate")
    coverImageUrl: Optional[str] = Field(default=None, description="Banner image URL")
    maxTeams: int = Field(default=8, description="Maximum teams capacity")
    enrolledTeamsCount: int = Field(default=0, description="Currently enrolled teams count")
    teamsCount: int = Field(default=0, description="Teams capacity (legacy alias for maxTeams)")
    prizePoolEgp: Optional[int] = Field(
        default=None,
        description="Publicly visible prize pool in EGP (masked to None when hidden or unset)",
    )
    rulesSummary: Optional[str] = Field(default=None, description="Official tournament regulations")
    sponsor: Optional[SponsorSchema] = Field(
        default=None, description="Primary brand sponsor (None if no sponsors)"
    )
    sponsors: List[SponsorSchema] = Field(
        default_factory=list, description="All tournament sponsors"
    )
    participatingUniversities: List[str] = Field(
        default_factory=list, description="Distinct participating university names"
    )
    fanServices: List[FanServiceSchema] = Field(
        default_factory=list, description="On-site spectator amenities"
    )
    fanTickets: List[PublicTicketTierSchema] = Field(
        default_factory=list,
        description="Publicly visible fan ticket tiers (empty when show_fan_tickets is FALSE)",
    )
    fanTicketModalities: Optional[str] = Field(
        default=None,
        description="Spectator purchase & entry modalities (None when show_fan_tickets is FALSE)",
    )

    model_config = ConfigDict(populate_by_name=True)


class LandingShowcaseResponse(BaseModel):
    featuredTournament: Optional[FeaturedTournamentSchema] = Field(
        default=None,
        description="Resolved hero tournament (explicit isFeatured, else live -> upcoming -> past, else None)",
    )
    featuredTournaments: List[FeaturedTournamentSchema] = Field(
        default_factory=list,
        description="All published non-deleted tournaments for the public website",
    )


class PublicScheduleTeamSchema(BaseModel):
    id: str
    name: str
    university: str
    code: str
    color: str = "#A60E13"


class PublicScheduleMatchSchema(BaseModel):
    matchId: str
    roundNumber: int
    matchNumber: int
    stage: str
    label: str
    teamA: Optional[PublicScheduleTeamSchema] = None
    teamB: Optional[PublicScheduleTeamSchema] = None
    placeholderA: str = "TBD"
    placeholderB: str = "TBD"
    scoreA: int = 0
    scoreB: int = 0
    winnerSlot: Optional[Literal["teamA", "teamB"]] = None
    status: Literal["scheduled", "live", "completed", "postponed", "cancelled"] = "scheduled"
    note: Optional[str] = None
    date: Optional[str] = None
    startTime: Optional[str] = None
    endTime: Optional[str] = None
    venue: Optional[str] = None


class PublicScheduleRoundSchema(BaseModel):
    roundNumber: int
    title: str
    matches: List[PublicScheduleMatchSchema] = Field(default_factory=list)


class PublicTournamentScheduleResponse(BaseModel):
    tournamentId: str
    tournamentTitle: str
    sport: str
    statusCategory: PublicTournamentStatus
    venue: Optional[str] = None
    startDate: Optional[str] = None
    endDate: Optional[str] = None
    champion: Optional[PublicScheduleTeamSchema] = None
    rounds: List[PublicScheduleRoundSchema] = Field(default_factory=list)


PublicMatchStatusFilter = Literal["ongoing", "upcoming", "past"]


class PublicScoresTournamentOption(BaseModel):
    id: str
    title: str
    sport: str
    statusCategory: PublicTournamentStatus
    hasGroups: bool = False
    hasKnockout: bool = False


class PublicScoresTournamentSummary(BaseModel):
    id: str
    title: str
    sport: str
    statusCategory: PublicTournamentStatus
    venue: Optional[str] = None
    startDate: Optional[str] = None
    endDate: Optional[str] = None
    pointsWin: int = 3
    pointsDraw: int = 1
    pointsLoss: int = 0
    champion: Optional[PublicScheduleTeamSchema] = None


class PublicMatchCenterMatchSchema(BaseModel):
    matchId: str
    tournamentId: str
    tournamentTitle: str
    sport: str
    matchType: Literal["group", "knockout"] = "knockout"
    groupId: Optional[str] = None
    groupName: Optional[str] = None
    stage: str
    label: str
    roundNumber: Optional[int] = None
    matchNumber: Optional[int] = None
    bracketSlot: Optional[int] = None
    isThirdPlace: bool = False
    status: PublicMatchStatusFilter
    rawStatus: Literal["scheduled", "live", "halftime", "completed", "postponed"] = "scheduled"
    note: Optional[str] = None
    date: Optional[str] = None
    startTime: Optional[str] = None
    endTime: Optional[str] = None
    scheduledTime: Optional[str] = None
    venue: Optional[str] = None
    teamA: Optional[PublicScheduleTeamSchema] = None
    teamB: Optional[PublicScheduleTeamSchema] = None
    placeholderA: str = "TBD"
    placeholderB: str = "TBD"
    scoreA: int = 0
    scoreB: int = 0
    penaltyScoreA: Optional[int] = None
    penaltyScoreB: Optional[int] = None
    winnerSlot: Optional[Literal["teamA", "teamB"]] = None
    nextMatchId: Optional[str] = None
    nextMatchSlot: Optional[Literal["TEAM_A", "TEAM_B"]] = None


class PublicStandingRowSchema(BaseModel):
    rank: int
    teamId: str
    teamName: str
    university: str
    code: str
    color: str = "#A60E13"
    played: int = 0
    won: int = 0
    drawn: int = 0
    lost: int = 0
    scored: int = 0
    conceded: int = 0
    diff: int = 0
    points: int = 0


class PublicGroupStandingTableSchema(BaseModel):
    groupId: str
    groupName: str
    sortOrder: int = 0
    rows: List[PublicStandingRowSchema] = Field(default_factory=list)


class PublicKnockoutRoundSchema(BaseModel):
    roundNumber: int
    title: str
    matches: List[PublicMatchCenterMatchSchema] = Field(default_factory=list)


class PublicKnockoutBracketSchema(BaseModel):
    rounds: List[PublicKnockoutRoundSchema] = Field(default_factory=list)
    thirdPlaceMatch: Optional[PublicMatchCenterMatchSchema] = None
    champion: Optional[PublicScheduleTeamSchema] = None


class PublicMatchCenterResponse(BaseModel):
    tournaments: List[PublicScoresTournamentOption] = Field(default_factory=list)
    selectedTournament: Optional[PublicScoresTournamentSummary] = None
    matches: List[PublicMatchCenterMatchSchema] = Field(default_factory=list)
    standings: List[PublicGroupStandingTableSchema] = Field(default_factory=list)
    bracket: Optional[PublicKnockoutBracketSchema] = None
    hasOngoingMatches: bool = False


class MailingListSubscribeRequest(BaseModel):
    email: EmailStr = Field(..., description="Subscriber email address")
    source: Optional[str] = Field(
        default="operations_desk",
        max_length=100,
        description="Signup source identifier",
    )


class MailingListSubscribeResponse(BaseModel):
    subscribed: bool = True
    message: str = "You're subscribed to FNCTN updates."
