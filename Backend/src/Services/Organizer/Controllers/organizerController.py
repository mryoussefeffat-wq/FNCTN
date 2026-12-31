"""Business controller for Tournament Organizer Portal (Staff / Committee Pitch Tools)."""

from typing import List, Optional
from Organizer.Repositories.Interfaces.organizerRepositoryInterface import (
    OrganizerRepositoryInterface,
)
from Organizer.Schemas.organizerSchemas import (
    AddTeamPlayersPayload,
    CreateOrganizerTeamPayload,
    CreateTournamentGroupPayload,
    CreateTournamentMatchPayload,
    CreateTournamentPayload,
    EndMatchPayload,
    EnrollTeamPayload,
    FixtureMatchSchema,
    LiveMatchControllerState,
    MatchClockUpdatePayload,
    MatchScoreEventPayload,
    MatchScoreEventResponse,
    OrganizerDashboardResponse,
    OrganizerManagedTeamSchema,
    PaymentReviewPayload,
    PlayerCardReviewPayload,
    RollCallUpdatePayload,
    SaveTournamentBracketPayload,
    SaveTournamentSchedulePayload,
    SetTeamCaptainPayload,
    TeamRosterResponse,
    TournamentBracketResponse,
    TournamentDropdownItem,
    TournamentEnrollmentsResponse,
    TournamentFeaturedResponse,
    TournamentFixturesResponse,
    TournamentGroupsResponse,
    TournamentMatchesListResponse,
    TournamentScheduleResponse,
    TournamentSetupData,
    TournamentVisibilityPayload,
    TournamentVisibilityResponse,
    UniversityPlayersResponse,
    UpdateFixtureMatchPayload,
    UpdateTournamentGroupPayload,
    UpdateTournamentSetupPayload,
    VerificationDeskResponse,
)


# ------------------------------------------
# DASHBOARD & TOURNAMENT INFO
# ------------------------------------------
def get_dashboard(organizer_id: str, repo: OrganizerRepositoryInterface) -> OrganizerDashboardResponse:
    data = repo.get_dashboard(organizer_id)
    return OrganizerDashboardResponse(**data)


def list_tournaments(repo: OrganizerRepositoryInterface) -> List[TournamentDropdownItem]:
    rows = repo.list_tournaments()
    return [TournamentDropdownItem(**r) for r in rows]


def create_tournament(
    organizer_id: str, payload: CreateTournamentPayload, repo: OrganizerRepositoryInterface
) -> TournamentSetupData:
    data = repo.create_tournament(organizer_id, payload.model_dump())
    return TournamentSetupData(**data)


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


def delete_tournament(tournament_id: str, repo: OrganizerRepositoryInterface) -> dict:
    success = repo.delete_tournament(tournament_id)
    return {"success": success}


def set_tournament_visibility(
    tournament_id: str,
    payload: TournamentVisibilityPayload,
    repo: OrganizerRepositoryInterface,
) -> TournamentVisibilityResponse:
    data = repo.set_tournament_visibility(tournament_id, payload.isPublished)
    return TournamentVisibilityResponse(**data)


def set_featured_tournament(
    tournament_id: str,
    repo: OrganizerRepositoryInterface,
) -> TournamentFeaturedResponse:
    data = repo.set_featured_tournament(tournament_id)
    return TournamentFeaturedResponse(**data)


def clear_featured_tournament(
    repo: OrganizerRepositoryInterface,
) -> TournamentFeaturedResponse:
    data = repo.set_featured_tournament(None)
    return TournamentFeaturedResponse(**data)


# ------------------------------------------
# TOURNAMENTS STUDIO: BRACKET & SCHEDULE
# ------------------------------------------
def get_bracket(tournament_id: str, repo: OrganizerRepositoryInterface) -> TournamentBracketResponse:
    data = repo.get_tournament_bracket(tournament_id)
    return TournamentBracketResponse(**data)


def save_bracket(
    tournament_id: str,
    payload: SaveTournamentBracketPayload,
    repo: OrganizerRepositoryInterface,
) -> TournamentBracketResponse:
    data = repo.save_tournament_bracket(
        tournament_id,
        payload.bracketSize,
        [m.model_dump() for m in payload.bracketMatches],
        include_third_place=payload.includeThirdPlace,
    )
    return TournamentBracketResponse(**data)


def get_schedule(tournament_id: str, repo: OrganizerRepositoryInterface) -> TournamentScheduleResponse:
    data = repo.get_tournament_schedule(tournament_id)
    return TournamentScheduleResponse(**data)


def save_schedule(
    tournament_id: str,
    payload: SaveTournamentSchedulePayload,
    repo: OrganizerRepositoryInterface,
) -> TournamentScheduleResponse:
    data = repo.save_tournament_schedule(
        tournament_id,
        [s.model_dump() for s in payload.schedules],
    )
    return TournamentScheduleResponse(**data)


# ------------------------------------------
# MANAGE TEAMS & UNIVERSITY ROSTERS
# ------------------------------------------
def list_teams(
    university: Optional[str],
    search: Optional[str],
    sport: Optional[str],
    repo: OrganizerRepositoryInterface,
) -> List[OrganizerManagedTeamSchema]:
    rows = repo.list_organizer_teams(university=university, search=search, sport=sport)
    return [OrganizerManagedTeamSchema(**r) for r in rows]


def create_team(
    payload: CreateOrganizerTeamPayload, repo: OrganizerRepositoryInterface
) -> OrganizerManagedTeamSchema:
    data = repo.create_organizer_team(payload.model_dump())
    return OrganizerManagedTeamSchema(**data)


def delete_team(team_id: str, repo: OrganizerRepositoryInterface) -> dict:
    success = repo.delete_organizer_team(team_id)
    return {"success": success}


def get_team_roster(team_id: str, repo: OrganizerRepositoryInterface) -> TeamRosterResponse:
    data = repo.get_team_roster(team_id)
    return TeamRosterResponse(**data)


def list_university_players(
    university: str,
    search: Optional[str],
    page: int,
    limit: int,
    repo: OrganizerRepositoryInterface,
) -> UniversityPlayersResponse:
    data = repo.list_university_players(university=university, search=search, page=page, limit=limit)
    return UniversityPlayersResponse(**data)


def add_team_players(
    team_id: str, payload: AddTeamPlayersPayload, repo: OrganizerRepositoryInterface
) -> TeamRosterResponse:
    data = repo.add_team_players(team_id, payload.playerIds)
    return TeamRosterResponse(**data)


def remove_team_player(team_id: str, player_id: str, repo: OrganizerRepositoryInterface) -> dict:
    success = repo.remove_team_player(team_id, player_id)
    return {"success": success}


def set_team_captain(
    team_id: str, payload: SetTeamCaptainPayload, repo: OrganizerRepositoryInterface
) -> dict:
    success = repo.set_team_captain(team_id, payload.playerId)
    return {"success": success}


# ------------------------------------------
# TOURNAMENT ENROLLMENTS
# ------------------------------------------
def get_enrollments(
    tournament_id: str, repo: OrganizerRepositoryInterface
) -> TournamentEnrollmentsResponse:
    data = repo.get_tournament_enrollments(tournament_id)
    return TournamentEnrollmentsResponse(**data)


def enroll_team(
    tournament_id: str, payload: EnrollTeamPayload, repo: OrganizerRepositoryInterface
) -> TournamentEnrollmentsResponse:
    data = repo.enroll_team_in_tournament(tournament_id, payload.teamId)
    return TournamentEnrollmentsResponse(**data)


def unenroll_team(
    tournament_id: str, team_id: str, repo: OrganizerRepositoryInterface
) -> dict:
    success = repo.unenroll_team_from_tournament(tournament_id, team_id)
    return {"success": success}


# ------------------------------------------
# GROUPS & AUTO-CALCULATED STANDINGS
# ------------------------------------------
def get_groups(
    tournament_id: str, repo: OrganizerRepositoryInterface
) -> TournamentGroupsResponse:
    data = repo.get_tournament_groups(tournament_id)
    return TournamentGroupsResponse(**data)


def create_group(
    tournament_id: str,
    payload: CreateTournamentGroupPayload,
    repo: OrganizerRepositoryInterface,
) -> TournamentGroupsResponse:
    data = repo.create_tournament_group(tournament_id, payload.model_dump())
    return TournamentGroupsResponse(**data)


def update_group(
    tournament_id: str,
    group_id: str,
    payload: UpdateTournamentGroupPayload,
    repo: OrganizerRepositoryInterface,
) -> TournamentGroupsResponse:
    data = repo.update_tournament_group(
        tournament_id, group_id, payload.model_dump(exclude_unset=True)
    )
    return TournamentGroupsResponse(**data)


def delete_group(
    tournament_id: str, group_id: str, repo: OrganizerRepositoryInterface
) -> dict:
    success = repo.delete_tournament_group(tournament_id, group_id)
    return {"success": success}


# ------------------------------------------
# FIXTURES CONTROL & MATCHES CRUD
# ------------------------------------------
def list_matches(
    tournament_id: str,
    match_type: Optional[str],
    group_id: Optional[str],
    repo: OrganizerRepositoryInterface,
) -> TournamentMatchesListResponse:
    data = repo.list_tournament_matches(
        tournament_id, match_type=match_type, group_id=group_id
    )
    return TournamentMatchesListResponse(**data)


def create_match(
    tournament_id: str,
    payload: CreateTournamentMatchPayload,
    repo: OrganizerRepositoryInterface,
) -> FixtureMatchSchema:
    data = repo.create_tournament_match(tournament_id, payload.model_dump())
    return FixtureMatchSchema(**data)


def delete_match(match_id: str, repo: OrganizerRepositoryInterface) -> dict:
    success = repo.delete_tournament_match(match_id)
    return {"success": success}


def get_fixtures(
    tournament_id: str, repo: OrganizerRepositoryInterface
) -> TournamentFixturesResponse:
    data = repo.get_tournament_fixtures(tournament_id)
    return TournamentFixturesResponse(**data)


def update_fixture_match(
    match_id: str, payload: UpdateFixtureMatchPayload, repo: OrganizerRepositoryInterface
) -> TournamentFixturesResponse:
    data = repo.update_fixture_match(match_id, payload.model_dump(exclude_unset=True))
    return TournamentFixturesResponse(**data)


# ------------------------------------------
# REVIEW DESK
# ------------------------------------------
def get_verification_desk(
    tournament_id: Optional[str], repo: OrganizerRepositoryInterface
) -> VerificationDeskResponse:
    data = repo.get_verification_desk(tournament_id)
    return VerificationDeskResponse(**data)


def review_payment(
    payment_id: str,
    payload: PaymentReviewPayload,
    reviewer_id: str,
    repo: OrganizerRepositoryInterface,
) -> dict:
    success = repo.review_payment(payment_id, payload.status, payload.rejectionReason, reviewer_id)
    return {"success": success}


def review_player_card(
    review_id: str,
    payload: PlayerCardReviewPayload,
    reviewer_id: str,
    repo: OrganizerRepositoryInterface,
) -> dict:
    success = repo.review_player_card(review_id, payload.status, payload.rejectionReason, reviewer_id)
    return {"success": success}


# ------------------------------------------
# LEGACY MATCH DAY CONTROLLER
# ------------------------------------------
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
