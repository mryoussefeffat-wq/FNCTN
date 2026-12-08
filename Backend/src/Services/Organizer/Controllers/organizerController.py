"""Business controller for Tournament Organizer & Match Day."""

from typing import Optional
from fastapi import HTTPException, status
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


def get_dashboard(organizer_id: str, repo: OrganizerRepositoryInterface) -> OrganizerDashboardResponse:
    data = repo.get_dashboard(organizer_id)
    return OrganizerDashboardResponse(**data)


def create_tournament(
    organizer_id: str, payload: CreateTournamentPayload, repo: OrganizerRepositoryInterface
) -> dict:
    return repo.create_tournament(organizer_id, payload.model_dump())


def get_setup(tournament_id: str, repo: OrganizerRepositoryInterface) -> TournamentSetupData:
    data = repo.get_tournament_setup(tournament_id)
    return TournamentSetupData(**data)


def update_setup(
    tournament_id: str,
    payload: UpdateTournamentSetupPayload,
    repo: OrganizerRepositoryInterface,
) -> TournamentSetupData:
    updates = payload.model_dump(exclude_unset=True)
    data = repo.update_tournament_setup(tournament_id, updates)
    return TournamentSetupData(**data)


def get_verification_desk(
    tournament_id: str, repo: OrganizerRepositoryInterface
) -> VerificationDeskResponse:
    data = repo.get_verification_desk(tournament_id)
    return VerificationDeskResponse(**data)


def review_payment(
    payment_id: str, payload: PaymentReviewPayload, repo: OrganizerRepositoryInterface
) -> dict:
    success = repo.review_payment(payment_id, payload.status, payload.rejectionReason)
    return {"success": success}


def review_player_card(
    review_id: str, payload: PlayerCardReviewPayload, repo: OrganizerRepositoryInterface
) -> dict:
    success = repo.review_player_card(review_id, payload.status, payload.rejectionReason)
    return {"success": success}


# Match Day Controller
def get_live_match(match_id: str, repo: OrganizerRepositoryInterface) -> LiveMatchControllerState:
    data = repo.get_live_match(match_id)
    return LiveMatchControllerState(**data)


def update_roll_call(
    match_id: str, payload: RollCallUpdatePayload, repo: OrganizerRepositoryInterface
) -> dict:
    success = repo.update_roll_call(match_id, payload.playerId, payload.status)
    return {"success": success}


def log_match_event(
    match_id: str, payload: MatchScoreEventPayload, repo: OrganizerRepositoryInterface
) -> MatchScoreEventResponse:
    data = repo.log_match_event(match_id, payload.model_dump())
    return MatchScoreEventResponse(**data)


def update_match_clock(
    match_id: str, payload: MatchClockUpdatePayload, repo: OrganizerRepositoryInterface
) -> dict:
    success = repo.update_match_clock(match_id, payload.model_dump(exclude_unset=True))
    return {"success": success}


def end_match(
    match_id: str, payload: EndMatchPayload, repo: OrganizerRepositoryInterface
) -> dict:
    success = repo.end_match(match_id, payload.winnerTeamId)
    return {"success": success}
