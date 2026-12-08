"""Pydantic schemas for Teams & Tournament Applications."""

from typing import List, Optional, Literal
from pydantic import BaseModel, ConfigDict, Field


class TeamMemberSchema(BaseModel):
    id: str
    name: str
    role: Literal["Captain", "Player", "Substitute"] = "Player"
    jerseyNumber: Optional[int] = None
    position: Optional[str] = "Player"
    university: str
    avatarUrl: str
    verificationStatus: Literal["verified", "under_review", "action_required", "not_uploaded"] = "not_uploaded"


class TeamTournamentApplicationSchema(BaseModel):
    tournamentId: str
    tournamentTitle: str
    appliedAt: str
    status: Literal["applied", "approved", "rejected"]
    seedGroup: Optional[str] = None


class ParticipantTeamSchema(BaseModel):
    id: str
    name: str
    code: str
    sport: str
    university: str
    logoUrl: Optional[str] = ""
    color: str
    captainId: str
    captainName: str
    createdAt: str
    record: dict = Field(default_factory=lambda: {"wins": 0, "losses": 0, "draws": 0})
    roster: List[TeamMemberSchema] = Field(default_factory=list)
    appliedTournaments: List[TeamTournamentApplicationSchema] = Field(default_factory=list)

    model_config = ConfigDict(populate_by_name=True)


class OpenTournamentItemSchema(BaseModel):
    id: str
    title: str
    sport: str
    dates: str
    venue: str
    entryFee: str
    minTeamSize: int
    status: Optional[str] = "UPCOMING"


class TeamsHubResponse(BaseModel):
    teams: List[ParticipantTeamSchema] = Field(default_factory=list)
    openTournaments: List[OpenTournamentItemSchema] = Field(default_factory=list)


class TeamPreviewSchema(BaseModel):
    id: str
    name: str
    code: str
    sport: str
    university: str
    logoUrl: Optional[str] = None
    color: Optional[str] = None
    captainName: Optional[str] = "Captain"
    membersCount: int = 0


class CreateTeamPayload(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    sport: str = Field(..., min_length=2, max_length=50)
    university: str = Field(..., min_length=2, max_length=100)
    color: Optional[str] = Field(default="#A60E13")
    logoUrl: Optional[str] = None


class JoinTeamPayload(BaseModel):
    code: str = Field(..., min_length=4, max_length=10)


class LeaveTeamPayload(BaseModel):
    confirm: bool = True


class TournamentApplicationPayload(BaseModel):
    teamId: str = Field(..., description="Target team UUID")
    captainCertified: bool = Field(..., description="Captain certification consent")


class TournamentApplicationResponse(BaseModel):
    applicationId: str
    tournamentId: str
    teamId: str
    status: Literal["applied", "approved", "rejected"]
    submittedAt: str
