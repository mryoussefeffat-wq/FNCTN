"""Scouting and Talent Discovery routes.

Locked strictly to SCOUT and ADMIN roles.
Returns safe public athlete DTOs (zero KYC PII) and persists bookmarks per scout_id.
"""

from typing import Optional
from fastapi import APIRouter, Depends, Query, status
from Authentication.dependencies import AuthenticatedUser, require_scout_portal
from Scouting.Controllers.scoutController import search_athletes, toggle_bookmark
from Scouting.dependencies import get_scout_repo
from Scouting.Repositories.Interfaces.scoutRepositoryInterface import ScoutRepositoryInterface
from Scouting.Schemas.scoutSchemas import ScoutBookmarkPayload, TalentDirectoryResponse

router = APIRouter(prefix="/scout", tags=["scouting"])


@router.get(
    "/athletes",
    response_model=TalentDirectoryResponse,
    status_code=status.HTTP_200_OK,
    summary="Search talent directory with filters (SCOUT / ADMIN)",
    description="Searchable safe public athlete database filterable by sport, position, min goals, and university.",
)
async def directory(
    sport: Optional[str] = Query(default=None),
    university: Optional[str] = Query(default=None),
    position: Optional[str] = Query(default=None),
    minGoals: Optional[int] = Query(default=None),
    search: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    current_user: AuthenticatedUser = Depends(require_scout_portal),
    repo: ScoutRepositoryInterface = Depends(get_scout_repo),
):
    return search_athletes(
        scout_id=current_user.id,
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
    summary="Bookmark or unbookmark athlete (SCOUT / ADMIN)",
    description="Persists per-scout bookmark state in `scout_bookmarks` scoped to current_user.id.",
)
async def bookmark_athlete(
    payload: ScoutBookmarkPayload,
    current_user: AuthenticatedUser = Depends(require_scout_portal),
    repo: ScoutRepositoryInterface = Depends(get_scout_repo),
):
    return toggle_bookmark(current_user.id, payload, repo)
