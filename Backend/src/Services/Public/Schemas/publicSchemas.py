"""Pydantic schemas for Public Showcase endpoints."""

from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field


class SponsorSchema(BaseModel):
    name: str = Field(..., description="Brand sponsor name")
    badge: str = Field(..., description="Short logo badge code (e.g. REDBULL)")
    tier: Optional[str] = Field(default=None, description="Sponsor tier (e.g. Title Sponsor)")
    tagline: Optional[str] = Field(default=None, description="Sponsor tagline")
    logoUrl: Optional[str] = Field(default=None, description="Brand icon URL")


class FanServiceSchema(BaseModel):
    icon: str = Field(..., description="Icon emoji or indicator")
    label: str = Field(..., description="Fan amenity description")


class FeaturedTournamentSchema(BaseModel):
    id: str = Field(..., description="Tournament UUID")
    title: str = Field(..., description="Tournament title")
    sport: str = Field(..., description="Sport category")
    statusCategory: str = Field(..., description="Status category (live | upcoming | past)")
    startDate: str = Field(..., description="Commencement ISO timestamp")
    endDate: str = Field(..., description="Conclusion ISO timestamp")
    venue: str = Field(..., description="Host stadium / facility")
    city: str = Field(..., description="Host city / governorate")
    coverImageUrl: str = Field(..., description="Banner image URL")
    teamsCount: int = Field(default=0, description="Participating teams count")
    sponsor: SponsorSchema = Field(..., description="Presenting brand sponsor")
    sponsors: List[SponsorSchema] = Field(default_factory=list, description="All tournament sponsors")
    participatingUniversities: List[str] = Field(
        default_factory=list, description="Distinct participating university names"
    )
    fanServices: List[FanServiceSchema] = Field(default_factory=list, description="On-site amenities")

    model_config = ConfigDict(
        populate_by_name=True,
        json_schema_extra={
            "example": {
                "id": "e4b2d184-7c98-4c01-a1b7-d1a293849102",
                "title": "Egyptian Collegiate Football Cup 2026",
                "sport": "Football",
                "statusCategory": "live",
                "startDate": "2026-10-15T09:00:00Z",
                "endDate": "2026-10-28T21:00:00Z",
                "venue": "Cairo University Stadium",
                "city": "Giza",
                "coverImageUrl": "https://images.unsplash.com/photo-1508098682722-e99c43a406b2",
                "teamsCount": 16,
                "sponsor": {
                    "name": "Red Bull Egypt",
                    "badge": "REDBULL",
                    "logoUrl": "https://cdn.fnctn.eg/sponsors/redbull.png",
                },
                "fanServices": [
                    {"icon": "🍔", "label": "Food Trucks"},
                    {"icon": "🎧", "label": "Live DJ Sets"},
                ],
            }
        },
    )


class LandingShowcaseResponse(BaseModel):
    featuredTournaments: List[FeaturedTournamentSchema] = Field(
        ..., description="Featured showcase tournaments for landing page"
    )
