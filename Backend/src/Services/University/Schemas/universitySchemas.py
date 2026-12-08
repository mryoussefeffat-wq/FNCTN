"""Pydantic schemas for University Admin & Delegation Clearances."""

from typing import List, Optional, Literal
from pydantic import BaseModel, ConfigDict, Field


class StudentReviewQueueItemSchema(BaseModel):
    id: str
    studentName: str
    studentAcademicId: Optional[str] = None
    nationalIdNumber: Optional[str] = None
    faculty: Optional[str] = None
    academicYear: Optional[str] = None
    primarySport: Optional[str] = None
    avatarUrl: Optional[str] = None
    studentIdCardUrl: Optional[str] = None
    nationalIdFrontUrl: Optional[str] = None
    nationalIdBackUrl: Optional[str] = None
    submittedAt: Optional[str] = None
    status: Literal["pending", "approved", "rejected"] = "pending"
    rejectionReason: Optional[str] = None


class StudentIdQueueResponse(BaseModel):
    universityId: str
    universityName: str
    pendingCount: int
    students: List[StudentReviewQueueItemSchema] = Field(default_factory=list)


class StudentClearancePayload(BaseModel):
    status: Literal["approved", "rejected"]
    rejectionReason: Optional[str] = None


class UniversityTeamMemberSchema(BaseModel):
    studentId: str
    name: str
    jerseyNumber: int
    position: str
    faculty: str
    isEnrolledVerified: bool = False


class UniversityTeamApprovalItemSchema(BaseModel):
    id: str
    teamName: str
    teamLogoUrl: str
    sport: str
    targetTournamentTitle: str
    captainName: str
    captainEmail: str
    status: Literal["pending", "approved", "rejected"] = "pending"
    officialPermitCode: Optional[str] = None
    rejectionReason: Optional[str] = None
    teamMembers: List[UniversityTeamMemberSchema] = Field(default_factory=list)

    model_config = ConfigDict(populate_by_name=True)


class UniversityTeamsResponse(BaseModel):
    universityId: str
    universityName: Optional[str] = None
    teams: List[UniversityTeamApprovalItemSchema] = Field(default_factory=list)


class TeamClearancePayload(BaseModel):
    status: Literal["approved", "rejected"]
    officialPermitCode: Optional[str] = None
    rejectionReason: Optional[str] = None


class UniversityDirectoryItemSchema(BaseModel):
    id: str
    name: str
    city: Optional[str] = None
    logoUrl: Optional[str] = None


class UniversityDirectoryResponse(BaseModel):
    universities: List[UniversityDirectoryItemSchema] = Field(default_factory=list)


class UniversityOnboardingPayload(BaseModel):
    universityId: str
    universityName: str
    officialTitle: str
    department: str
    officePhone: str
    officeLocation: str


class UniversityOnboardingResponse(BaseModel):
    success: bool
    universityId: str
    universityName: str
    officialTitle: str
    department: str
    officePhone: str
    officeLocation: str
    isOnboardingComplete: bool = True

