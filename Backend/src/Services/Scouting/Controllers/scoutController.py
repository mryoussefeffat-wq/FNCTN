"""Business controller for Scouting Service."""

from typing import Optional
from Scouting.Repositories.Interfaces.scoutRepositoryInterface import ScoutRepositoryInterface
from Scouting.Schemas.scoutSchemas import ScoutBookmarkPayload, TalentDirectoryResponse


def search_athletes(
    scout_id: str,
    sport: Optional[str],
    university: Optional[str],
    position: Optional[str],
    min_goals: Optional[int],
    search: Optional[str],
    page: int,
    limit: int,
    repo: ScoutRepositoryInterface,
) -> TalentDirectoryResponse:
    data = repo.search_athletes(
        scout_id=scout_id,
        sport=sport,
        university=university,
        position=position,
        min_goals=min_goals,
        search=search,
        page=page,
        limit=limit,
    )
    return TalentDirectoryResponse(**data)


def toggle_bookmark(
    scout_id: str, payload: ScoutBookmarkPayload, repo: ScoutRepositoryInterface
) -> dict:
    return repo.toggle_bookmark(scout_id, payload.athleteId, payload.notes)
