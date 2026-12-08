"""Scouting and Talent Discovery routes.

Thin FastAPI routes for talent directory search, athletic telemetry filtering, and private scouting bookmarks.
"""

from typing import Optional
from fastapi import APIRouter, Depends, Query, status
from Athlete.dependencies import get_current_athlete_id
from Scouting.Controllers.scoutController import search_athletes, toggle_bookmark
from Scouting.dependencies import get_scout_repo
from Scouting.Repositories.Interfaces.scoutRepositoryInterface import ScoutRepositoryInterface
from Scouting.Schemas.scoutSchemas import ScoutBookmarkPayload, TalentDirectoryResponse

router = APIRouter(prefix="/scout", tags=["scouting"])


@router.get(
    "/athletes",
    response_model=TalentDirectoryResponse,
    status_code=status.HTTP_200_OK,
    summary="Search talent directory with filters",
    description="Searchable athlete database filterable by sport, position, min goals, and university.",
)
async def directory(
    sport: Optional[str] = Query(default=None),
    university: Optional[str] = Query(default=None),
    position: Optional[str] = Query(default=None),
    minGoals: Optional[int] = Query(default=None),
    search: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    scout_id: str = Depends(get_current_athlete_id),
    repo: ScoutRepositoryInterface = Depends(get_scout_repo),
):
    return search_athletes(
        scout_id=scout_id,
        sport=sport,
        university=university,
        position=position,
        min_goals=minGoals,
        search=search,
        page=page,
        limit=limit,
        repo=repo,
    )


@router.post(
    "/bookmarks",
    status_code=status.HTTP_200_OK,
    summary="Bookmark or unbookmark athlete",
    description="Toggles bookmark state for an athlete and records private scouting evaluation notes.",
)
async def bookmark_athlete(
    payload: ScoutBookmarkPayload,
    scout_id: str = Depends(get_current_athlete_id),
    repo: ScoutRepositoryInterface = Depends(get_scout_repo),
):
    return toggle_bookmark(scout_id, payload, repo)
