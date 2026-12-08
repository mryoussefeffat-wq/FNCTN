"""Pydantic schemas for Athlete (Participant) Service."""

from typing import List, Optional, Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator


VerificationStatusEnum = Literal["verified", "under_review", "action_required", "not_uploaded"]


class AthleteDocumentSchema(BaseModel):
    type: Literal["student_id", "national_id"] = Field(..., description="Document category")
    status: VerificationStatusEnum = Field(..., description="Clearance review status")
    fileName: Optional[str] = None
    fileUrl: Optional[str] = None
    uploadedAt: Optional[str] = None
    rejectionReason: Optional[str] = None


class AthleteStatsSchema(BaseModel):
    goals: int = 0
    assists: int = 0
    matchesPlayed: int = 0
    mvpAwards: int = 0
    topSpeedKmH: float = 0.0


class AthleteProfileResponse(BaseModel):
    id: str
    firstName: str
    lastName: str
    email: str
    phone: str
    university: str
    faculty: Optional[str] = ""
    academicYear: Optional[str] = "None"
    studentIdNumber: Optional[str] = ""
    nationalIdNumber: Optional[str] = ""
    sports: List[str] = Field(default_factory=list)
    primaryPosition: Optional[str] = ""
    jerseyNumber: Optional[int] = None
    dominantFoot: Optional[Literal["Right", "Left", "Both", "None"]] = "None"
    heightCm: Optional[int] = None
    weightKg: Optional[int] = None
    bio: Optional[str] = ""
    photoUrl: Optional[str] = ""
    studentIdDoc: AthleteDocumentSchema
    nationalIdDoc: AthleteDocumentSchema
    overallVerificationStatus: VerificationStatusEnum
    scoutViews: int = 0
    stats: AthleteStatsSchema = Field(default_factory=AthleteStatsSchema)

    model_config = ConfigDict(populate_by_name=True)

    @field_validator("dominantFoot", mode="before")
    @classmethod
    def parse_resp_dominant_foot(cls, v):
        if not v or str(v).upper() in ["NONE", "NULL", ""]:
            return "None"
        cap = str(v).capitalize()
        if cap in ["Right", "Left", "Both"]:
            return cap
        return "None"


class UpdateAthleteProfilePayload(BaseModel):
    university: Optional[str] = None
    phone: Optional[str] = None
    faculty: Optional[str] = None
    academicYear: Optional[str] = None
    studentIdNumber: Optional[str] = None
    nationalIdNumber: Optional[str] = None
    sports: Optional[List[str]] = None
    primaryPosition: Optional[str] = None
    jerseyNumber: Optional[int] = None
    dominantFoot: Optional[Literal["Right", "Left", "Both", "None"]] = None
    heightCm: Optional[int] = None
    weightKg: Optional[int] = None
    bio: Optional[str] = None
    photoUrl: Optional[str] = None
    studentIdCardUrl: Optional[str] = None
    nationalIdFrontUrl: Optional[str] = None

    @field_validator("jerseyNumber", "heightCm", "weightKg", mode="before")
    @classmethod
    def parse_optional_int(cls, v):
        if v is None or v == "" or (isinstance(v, str) and not v.strip()):
            return None
        try:
            return int(v)
        except (ValueError, TypeError):
            return None

    @field_validator("dominantFoot", mode="before")
    @classmethod
    def parse_dominant_foot(cls, v):
        if not v or str(v).upper() in ["NONE", "NULL", ""]:
            return "None"
        cap = str(v).capitalize()
        if cap in ["Right", "Left", "Both"]:
            return cap
        return "None"


class DocumentUploadResponse(BaseModel):
    documentType: str
    fileUrl: str
    verificationStatus: VerificationStatusEnum
    storagePath: Optional[str] = None


class UpcomingMatchItem(BaseModel):
    id: str
    tournamentTitle: str
    round: str
    dateTime: str
    dateFormatted: str
    timeFormatted: str
    countdownText: str
    venue: str
    pitch: str
    rollCallTime: str
    opponentTeam: str
    opponentUniversity: str
    opponentLogo: str
    jerseyColor: str
    referee: str


class ActiveTeamSummary(BaseModel):
    id: str
    name: str
    code: str
    membersCount: int
    verifiedCount: int
    role: Optional[str] = "Player"
    isCaptain: Optional[bool] = False


class ParticipantAlertItem(BaseModel):
    id: str
    type: Literal["id_verification", "match_roll_call", "tournament_update", "scout_interest"]
    title: str
    message: str
    severity: Literal["urgent", "info", "success"]
    actionText: Optional[str] = None
    actionTarget: Optional[Literal["profile", "teams", "match_pass"]] = None
    timestamp: str


class AthleteSummary(BaseModel):
    id: str
    fullName: str
    university: str
    verificationStatus: VerificationStatusEnum


class AthleteDashboardResponse(BaseModel):
    athlete: AthleteSummary
    upcomingMatches: List[UpcomingMatchItem] = Field(default_factory=list)
    activeTeamSummary: Optional[ActiveTeamSummary] = None
    alerts: List[ParticipantAlertItem] = Field(default_factory=list)
