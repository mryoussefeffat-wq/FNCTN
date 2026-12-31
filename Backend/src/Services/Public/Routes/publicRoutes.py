"""Public routes.

Thin FastAPI routes for landing page showcase and published tournament details.
All endpoints strictly filter `is_published = TRUE AND deleted_at IS NULL`.
"""

from typing import Optional
from fastapi import APIRouter, Depends, Query, Request, status
from Authentication.Security.rate_limit import extract_client_ip, rate_limiter
from Public.Schemas.publicSchemas import (
    FeaturedTournamentSchema,
    LandingShowcaseResponse,
    MailingListSubscribeRequest,
    MailingListSubscribeResponse,
    PublicMatchCenterResponse,
    PublicMatchStatusFilter,
    PublicTournamentScheduleResponse,
)
from Public.Controllers.publicController import (
    get_landing_showcase,
    get_public_match_center,
    get_public_tournament_detail,
    get_public_tournament_schedule,
    subscribe_mailing_list,
)
from Public.dependencies import get_public_repo
from Public.Repositories.Interfaces.publicRepositoryInterface import PublicRepositoryInterface

router = APIRouter(prefix="/public", tags=["public"])


@router.get(
    "/landing",
    response_model=LandingShowcaseResponse,
    status_code=status.HTTP_200_OK,
    summary="Get published tournaments and resolved hero showcase for the landing page",
    description="Returns all published non-deleted tournaments plus the resolved hero tournament.",
)
async def landing(repo: PublicRepositoryInterface = Depends(get_public_repo)):
    return get_landing_showcase(repo)


@router.get(
    "/tournaments/{tournament_id}",
    response_model=FeaturedTournamentSchema,
    status_code=status.HTTP_200_OK,
    summary="Get a single published tournament's public details",
    description="Returns tournament details only if `is_published = TRUE AND deleted_at IS NULL` (404 otherwise).",
)
async def public_tournament_detail(
    tournament_id: str,
    repo: PublicRepositoryInterface = Depends(get_public_repo),
):
    return get_public_tournament_detail(tournament_id, repo)


@router.get(
    "/tournaments/{tournament_id}/schedule",
    response_model=PublicTournamentScheduleResponse,
    status_code=status.HTTP_200_OK,
    summary="Get public schedule and live/final scores for a published tournament",
    description="Returns bracket rounds, match dates, venues, and scores for published tournaments only (404 otherwise).",
)
async def public_tournament_schedule(
    tournament_id: str,
    repo: PublicRepositoryInterface = Depends(get_public_repo),
):
    return get_public_tournament_schedule(tournament_id, repo)


@router.get(
    "/scores",
    response_model=PublicMatchCenterResponse,
    status_code=status.HTTP_200_OK,
    summary="Get Public Match Center scores, standings, and knockout bracket",
    description=(
        "Returns matches across all published tournaments (or matches, standings, and knockout "
        "bracket for a specific published `tournament_id`). Excludes cancelled matches and drafts."
    ),
)
async def public_scores(
    tournament_id: Optional[str] = Query(default=None),
    match_status: Optional[PublicMatchStatusFilter] = Query(default=None, alias="status"),
    repo: PublicRepositoryInterface = Depends(get_public_repo),
):
    return get_public_match_center(tournament_id, match_status, repo)


@router.post(
    "/mailing-list/subscribe",
    response_model=MailingListSubscribeResponse,
    status_code=status.HTTP_200_OK,
    summary="Subscribe an email address to the FNCTN mailing list",
    description="Public rate-limited idempotent mailing list signup (also reactivates unsubscribed emails).",
)
async def public_mailing_list_subscribe(
    payload: MailingListSubscribeRequest,
    request: Request,
    repo: PublicRepositoryInterface = Depends(get_public_repo),
):
    rate_limiter.check(
        bucket="mailing_list_subscribe",
        key=extract_client_ip(request),
        max_requests=5,
        window_seconds=60,
    )
    return subscribe_mailing_list(payload, repo)
