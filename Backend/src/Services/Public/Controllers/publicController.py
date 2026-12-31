"""Business controller for Public Showcase."""

from typing import List, Optional
from fastapi import HTTPException, status
from Public.Repositories.Interfaces.publicRepositoryInterface import PublicRepositoryInterface
from Public.Schemas.publicSchemas import (
    FeaturedTournamentSchema,
    LandingShowcaseResponse,
    MailingListSubscribeRequest,
    MailingListSubscribeResponse,
    PublicMatchCenterResponse,
    PublicTournamentScheduleResponse,
)


def _resolve_hero_tournament(
    tournaments: List[FeaturedTournamentSchema],
) -> Optional[FeaturedTournamentSchema]:
    """Option A fallback priority:
    1. Explicitly featured published tournament (`isFeatured == True`)
    2. First `live` published tournament
    3. Nearest `upcoming` published tournament (earliest `startDate`, nulls last)
    4. Latest `past` published tournament (most recent `endDate`/`startDate`)
    5. `None` when zero published tournaments exist
    """
    if not tournaments:
        return None

    for t in tournaments:
        if t.isFeatured:
            return t

    live_items = [t for t in tournaments if t.statusCategory == "live"]
    if live_items:
        return live_items[0]

    upcoming_items = [t for t in tournaments if t.statusCategory == "upcoming"]
    if upcoming_items:
        upcoming_items.sort(key=lambda t: (t.startDate is None, t.startDate or ""))
        return upcoming_items[0]

    past_items = [t for t in tournaments if t.statusCategory == "past"]
    if past_items:
        past_items.sort(
            key=lambda t: (t.endDate or t.startDate or ""),
            reverse=True,
        )
        return past_items[0]

    return tournaments[0]


def get_landing_showcase(repo: PublicRepositoryInterface) -> LandingShowcaseResponse:
    raw_tournaments = repo.get_featured_tournaments()
    tournaments = [FeaturedTournamentSchema(**item) for item in raw_tournaments]
    hero = _resolve_hero_tournament(tournaments)
    return LandingShowcaseResponse(
        featuredTournament=hero,
        featuredTournaments=tournaments,
    )


def get_public_tournament_detail(
    tournament_id: str, repo: PublicRepositoryInterface
) -> FeaturedTournamentSchema:
    item = repo.get_published_tournament_by_id(tournament_id)
    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tournament not found",
        )
    return FeaturedTournamentSchema(**item)


def get_public_tournament_schedule(
    tournament_id: str, repo: PublicRepositoryInterface
) -> PublicTournamentScheduleResponse:
    data = repo.get_published_tournament_schedule(tournament_id)
    if not data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tournament schedule not found",
        )
    return PublicTournamentScheduleResponse(**data)


def get_public_match_center(
    tournament_id: Optional[str],
    status_filter: Optional[str],
    repo: PublicRepositoryInterface,
) -> PublicMatchCenterResponse:
    data = repo.get_public_match_center(
        tournament_id=tournament_id,
        status_filter=status_filter,
    )
    if data is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tournament not found",
        )
    return PublicMatchCenterResponse(**data)


def subscribe_mailing_list(
    payload: MailingListSubscribeRequest, repo: PublicRepositoryInterface
) -> MailingListSubscribeResponse:
    data = repo.subscribe_mailing_list(
        email=str(payload.email),
        source=payload.source or "operations_desk",
    )
    return MailingListSubscribeResponse(**data)
