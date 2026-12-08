"""Pydantic schemas for Scouting & Talent Directory."""

from typing import List, Optional
from pydantic import BaseModel, Field


class ScoutAthleteStats(BaseModel):
    matchesPlayed: int = 0
    goalsOrPoints: int = 0
    assists: Optional[int] = 0
    mvpAwards: int = 0


class ScoutAthleteItemSchema(BaseModel):
    id: str
    fullName: str
    university: str
    sport: str
    primaryPosition: str
    age: int
    heightCm: Optional[int] = None
    dominantFoot: Optional[str] = "Right"
    avatarUrl: str
    stats: ScoutAthleteStats
    isBookmarked: bool = False


class TalentDirectoryResponse(BaseModel):
    totalAthletesCount: int
    page: int
    limit: int
    athletes: List[ScoutAthleteItemSchema] = Field(default_factory=list)


class ScoutBookmarkPayload(BaseModel):
    athleteId: str = Field(..., description="Target athlete UUID")
    notes: Optional[str] = Field(default=None, description="Private scout evaluation note")
