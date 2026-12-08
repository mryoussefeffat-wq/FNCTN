"""Organizer and Match Day Controller routes.

Thin FastAPI routes for tournament directors, verification queues, and pitch-side officials.
"""

from fastapi import APIRouter, Depends, status
from Athlete.dependencies import get_current_athlete_id
from Organizer.Controllers.organizerController import (
    create_tournament,
    end_match,
    get_dashboard,
    get_live_match,
    get_setup,
    get_verification_desk,
    log_match_event,
    review_payment,
    review_player_card,
    update_match_clock,
    update_roll_call,
    update_setup,
)
from Organizer.dependencies import get_organizer_repo
from Organizer.Repositories.Interfaces.organizerRepositoryInterface import (
    OrganizerRepositoryInterface,
)
from Organizer.Schemas.organizerSchemas import (
    CreateTournamentPayload,
    EndMatchPayload,
    LiveMatchControllerState,
    MatchClockUpdatePayload,
    MatchScoreEventPayload,
    MatchScoreEventResponse,
    OrganizerDashboardResponse,
    PaymentReviewPayload,
    PlayerCardReviewPayload,
    RollCallUpdatePayload,
    TournamentSetupData,
    UpdateTournamentSetupPayload,
    VerificationDeskResponse,
)

router = APIRouter(prefix="/organizer", tags=["organizer"])


@router.get(
    "/dashboard",
    response_model=OrganizerDashboardResponse,
    status_code=status.HTTP_200_OK,
    summary="Get organizer command center dashboard",
    description="Returns all managed tournaments, fee collection telemetry, and pending reviews count.",
)
async def organizer_dashboard(
    organizer_id: str = Depends(get_current_athlete_id),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return get_dashboard(organizer_id, repo)


@router.post(
    "/tournaments",
    status_code=status.HTTP_201_CREATED,
    summary="Create new tournament",
    description="Initializes a new championship with sport rules and venue configuration.",
)
async def create_new_tournament(
    payload: CreateTournamentPayload,
    organizer_id: str = Depends(get_current_athlete_id),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return create_tournament(organizer_id, payload, repo)


@router.get(
    "/tournaments/{tournament_id}/setup",
    response_model=TournamentSetupData,
    status_code=status.HTTP_200_OK,
    summary="Get tournament setup configuration",
    description="Returns match duration, extra-time rules, brand sponsors, and fan services.",
)
async def tournament_setup(
    tournament_id: str,
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return get_setup(tournament_id, repo)


@router.put(
    "/tournaments/{tournament_id}/setup",
    response_model=TournamentSetupData,
    status_code=status.HTTP_200_OK,
    summary="Update tournament setup configuration",
    description="Modifies match rules, presenting sponsor lineup, and fan amenities.",
)
async def update_tournament_setup_endpoint(
    tournament_id: str,
    payload: UpdateTournamentSetupPayload,
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return update_setup(tournament_id, payload, repo)


@router.get(
    "/tournaments/{tournament_id}/review",
    response_model=VerificationDeskResponse,
    status_code=status.HTTP_200_OK,
    summary="Get tournament verification desk review queue",
    description="Lists pending team entry fee payments and athlete student ID cards.",
)
async def verification_desk(
    tournament_id: str,
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return get_verification_desk(tournament_id, repo)


@router.put(
    "/payments/{payment_id}/review",
    status_code=status.HTTP_200_OK,
    summary="Review team entry fee payment",
    description="Marks payment as paid or rejected with feedback reason.",
)
async def review_payment_endpoint(
    payment_id: str,
    payload: PaymentReviewPayload,
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return review_payment(payment_id, payload, repo)


@router.put(
    "/player-reviews/{review_id}/review",
    status_code=status.HTTP_200_OK,
    summary="Review athlete identity card for tournament",
    description="Approves or rejects athlete student badge for championship play.",
)
async def review_player_card_endpoint(
    review_id: str,
    payload: PlayerCardReviewPayload,
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return review_player_card(review_id, payload, repo)


# Match Day Controller Endpoints (Tier A Real-Time)
@router.get(
    "/matches/{match_id}/live",
    response_model=LiveMatchControllerState,
    status_code=status.HTTP_200_OK,
    summary="Get live match day controller state",
    description="Real-time controller: rosters, pitch roll calls, stopwatch timer, and match events.",
)
async def live_match(
    match_id: str,
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return get_live_match(match_id, repo)


@router.put(
    "/matches/{match_id}/roll-call",
    status_code=status.HTTP_200_OK,
    summary="Record pitch-side player roll call check-in",
    description="Marks student athlete as present or no-show at the check-in desk.",
)
async def roll_call(
    match_id: str,
    payload: RollCallUpdatePayload,
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return update_roll_call(match_id, payload, repo)


@router.post(
    "/matches/{match_id}/events",
    response_model=MatchScoreEventResponse,
    status_code=status.HTTP_200_OK,
    summary="Log match score event",
    description="Records goals, yellow cards, red cards, or substitutions and returns recalculated score.",
)
async def log_event(
    match_id: str,
    payload: MatchScoreEventPayload,
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return log_match_event(match_id, payload, repo)


@router.put(
    "/matches/{match_id}/clock",
    status_code=status.HTTP_200_OK,
    summary="Control stopwatch clock and period",
    description="Starts, pauses, resets the timer, or updates active period.",
)
async def control_clock(
    match_id: str,
    payload: MatchClockUpdatePayload,
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return update_match_clock(match_id, payload, repo)


@router.post(
    "/matches/{match_id}/end",
    status_code=status.HTTP_200_OK,
    summary="Conclude match",
    description="Sets match status to Full-Time (Ended) and designates the winning team.",
)
async def end_match_endpoint(
    match_id: str,
    payload: EndMatchPayload,
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return end_match(match_id, payload, repo)
