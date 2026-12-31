"""Organizer Portal (Staff / Committee Pitch Tools) FastAPI routes.

All endpoints are protected by `require_staff_role` (ORGANIZER or ADMIN).
"""

from typing import List, Optional
from fastapi import APIRouter, Depends, Query, status
from Organizer.Controllers.organizerController import (
    add_team_players,
    clear_featured_tournament,
    create_group,
    create_match,
    create_team,
    create_tournament,
    delete_group,
    delete_match,
    delete_team,
    delete_tournament,
    end_match,
    enroll_team,
    get_bracket,
    get_dashboard,
    get_enrollments,
    get_fixtures,
    get_groups,
    get_live_match,
    get_schedule,
    get_setup,
    get_team_roster,
    get_verification_desk,
    list_matches,
    list_teams,
    list_tournaments,
    list_university_players,
    log_match_event,
    remove_team_player,
    review_payment,
    review_player_card,
    save_bracket,
    save_schedule,
    set_featured_tournament,
    set_team_captain,
    set_tournament_visibility,
    unenroll_team,
    update_fixture_match,
    update_group,
    update_match_clock,
    update_roll_call,
    update_setup,
)
from Authentication.Repositories.Interfaces.authInterface import AuthRepositoryInterface
from Authentication.dependencies import AuthenticatedUser, get_auth_repo
from Organizer.dependencies import (
    get_organizer_repo,
    require_admin_role,
    require_staff_role,
    require_staff_user,
)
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
    MatchTypeEnum,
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

router = APIRouter(prefix="/organizer", tags=["organizer"])


# ==========================================
# 1. DASHBOARD & TOURNAMENT INFO CRUD
# ==========================================
@router.get(
    "/dashboard",
    response_model=OrganizerDashboardResponse,
    status_code=status.HTTP_200_OK,
    summary="Get organizer command center dashboard",
)
async def organizer_dashboard(
    organizer_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return get_dashboard(organizer_id, repo)


@router.get(
    "/tournaments",
    response_model=List[TournamentDropdownItem],
    status_code=status.HTTP_200_OK,
    summary="List tournaments for selector dropdowns",
)
async def organizer_tournaments_list(
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return list_tournaments(repo)


@router.post(
    "/tournaments",
    response_model=TournamentSetupData,
    status_code=status.HTTP_201_CREATED,
    summary="Create new tournament with full Tournament Info",
)
async def create_new_tournament(
    payload: CreateTournamentPayload,
    organizer_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return create_tournament(organizer_id, payload, repo)


@router.get(
    "/tournaments/{tournament_id}/setup",
    response_model=TournamentSetupData,
    status_code=status.HTTP_200_OK,
    summary="Get full Tournament Info",
)
@router.get(
    "/tournaments/{tournament_id}/info",
    response_model=TournamentSetupData,
    status_code=status.HTTP_200_OK,
    summary="Get full Tournament Info (alias)",
)
async def tournament_setup(
    tournament_id: str,
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return get_setup(tournament_id, repo)


@router.put(
    "/tournaments/{tournament_id}/setup",
    response_model=TournamentSetupData,
    status_code=status.HTTP_200_OK,
    summary="Update full Tournament Info",
)
@router.put(
    "/tournaments/{tournament_id}/info",
    response_model=TournamentSetupData,
    status_code=status.HTTP_200_OK,
    summary="Update full Tournament Info (alias)",
)
async def update_tournament_setup_endpoint(
    tournament_id: str,
    payload: UpdateTournamentSetupPayload,
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return update_setup(tournament_id, payload, repo)


@router.patch(
    "/tournaments/{tournament_id}/visibility",
    response_model=TournamentVisibilityResponse,
    status_code=status.HTTP_200_OK,
    summary="Publish or unpublish a tournament on the public website",
)
async def set_tournament_visibility_endpoint(
    tournament_id: str,
    payload: TournamentVisibilityPayload,
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return set_tournament_visibility(tournament_id, payload, repo)


@router.put(
    "/tournaments/{tournament_id}/featured",
    response_model=TournamentFeaturedResponse,
    status_code=status.HTTP_200_OK,
    summary="Set a published tournament as the main featured showcase on the public website",
)
async def set_featured_tournament_endpoint(
    tournament_id: str,
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return set_featured_tournament(tournament_id, repo)


@router.delete(
    "/tournaments/featured",
    response_model=TournamentFeaturedResponse,
    status_code=status.HTTP_200_OK,
    summary="Clear the currently featured website tournament",
)
async def clear_featured_tournament_endpoint(
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return clear_featured_tournament(repo)


@router.delete(
    "/tournaments/{tournament_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete (soft-delete) tournament (ADMIN only)",
)
async def delete_tournament_endpoint(
    tournament_id: str,
    _admin_id: str = Depends(require_admin_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return delete_tournament(tournament_id, repo)


# ==========================================
# 2. TOURNAMENTS STUDIO: BRACKET SETUP & SCHEDULE
# ==========================================
@router.get(
    "/tournaments/{tournament_id}/bracket",
    response_model=TournamentBracketResponse,
    status_code=status.HTTP_200_OK,
    summary="Get tournament bracket format, enrolled teams, and Round 1 placements",
)
async def get_tournament_bracket_endpoint(
    tournament_id: str,
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return get_bracket(tournament_id, repo)


@router.put(
    "/tournaments/{tournament_id}/bracket",
    response_model=TournamentBracketResponse,
    status_code=status.HTTP_200_OK,
    summary="Save tournament bracket format and Round 1 team placements",
)
async def save_tournament_bracket_endpoint(
    tournament_id: str,
    payload: SaveTournamentBracketPayload,
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return save_bracket(tournament_id, payload, repo)


@router.get(
    "/tournaments/{tournament_id}/schedule",
    response_model=TournamentScheduleResponse,
    status_code=status.HTTP_200_OK,
    summary="Get Tournament Organization match schedule and venues",
)
async def get_tournament_schedule_endpoint(
    tournament_id: str,
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return get_schedule(tournament_id, repo)


@router.put(
    "/tournaments/{tournament_id}/schedule",
    response_model=TournamentScheduleResponse,
    status_code=status.HTTP_200_OK,
    summary="Batch-save match dates, start/finish times, and venues",
)
async def save_tournament_schedule_endpoint(
    tournament_id: str,
    payload: SaveTournamentSchedulePayload,
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return save_schedule(tournament_id, payload, repo)


# ==========================================
# 3. MANAGE TEAMS & SAME-UNIVERSITY ROSTERS
# ==========================================
@router.get(
    "/teams",
    response_model=List[OrganizerManagedTeamSchema],
    status_code=status.HTTP_200_OK,
    summary="List university teams (filterable by university, sport, search)",
)
async def list_organizer_teams_endpoint(
    university: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    sport: Optional[str] = Query(default=None),
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return list_teams(university, search, sport, repo)


@router.post(
    "/teams",
    response_model=OrganizerManagedTeamSchema,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new team scoped to a university",
)
async def create_organizer_team_endpoint(
    payload: CreateOrganizerTeamPayload,
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return create_team(payload, repo)


@router.delete(
    "/teams/{team_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete (soft-delete) a university team (ADMIN only)",
)
async def delete_organizer_team_endpoint(
    team_id: str,
    _admin_id: str = Depends(require_admin_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return delete_team(team_id, repo)


@router.get(
    "/teams/{team_id}/roster",
    response_model=TeamRosterResponse,
    status_code=status.HTTP_200_OK,
    summary="Get active player roster for a team",
)
async def get_team_roster_endpoint(
    team_id: str,
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return get_team_roster(team_id, repo)


@router.get(
    "/players",
    response_model=UniversityPlayersResponse,
    status_code=status.HTTP_200_OK,
    summary="List eligible athletes belonging strictly to a specific university",
)
async def list_university_players_endpoint(
    university: str = Query(..., description="University name or UUID"),
    search: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=30, ge=1, le=100),
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return list_university_players(university, search, page, limit, repo)


@router.post(
    "/teams/{team_id}/players",
    response_model=TeamRosterResponse,
    status_code=status.HTTP_200_OK,
    summary="Add one or more same-university players to a team",
)
async def add_team_players_endpoint(
    team_id: str,
    payload: AddTeamPlayersPayload,
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return add_team_players(team_id, payload, repo)


@router.delete(
    "/teams/{team_id}/players/{player_id}",
    status_code=status.HTTP_200_OK,
    summary="Remove a player from a team's active roster",
)
async def remove_team_player_endpoint(
    team_id: str,
    player_id: str,
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return remove_team_player(team_id, player_id, repo)


@router.put(
    "/teams/{team_id}/captain",
    status_code=status.HTTP_200_OK,
    summary="Designate an active roster member as Team Captain",
)
async def set_team_captain_endpoint(
    team_id: str,
    payload: SetTeamCaptainPayload,
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return set_team_captain(team_id, payload, repo)


# ==========================================
# 4. TOURNAMENT ENROLLMENTS
# ==========================================
@router.get(
    "/tournaments/{tournament_id}/enrollments",
    response_model=TournamentEnrollmentsResponse,
    status_code=status.HTTP_200_OK,
    summary="Get teams enrolled in a specific tournament",
)
async def get_tournament_enrollments_endpoint(
    tournament_id: str,
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return get_enrollments(tournament_id, repo)


@router.post(
    "/tournaments/{tournament_id}/enrollments",
    response_model=TournamentEnrollmentsResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Enroll a university team into a tournament",
)
async def enroll_team_endpoint(
    tournament_id: str,
    payload: EnrollTeamPayload,
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return enroll_team(tournament_id, payload, repo)


@router.delete(
    "/tournaments/{tournament_id}/enrollments/{team_id}",
    status_code=status.HTTP_200_OK,
    summary="Unenroll a team from a tournament and clear its bracket slots",
)
async def unenroll_team_endpoint(
    tournament_id: str,
    team_id: str,
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return unenroll_team(tournament_id, team_id, repo)


# ==========================================
# 4B. GROUPS & AUTO-CALCULATED STANDINGS
# ==========================================
@router.get(
    "/tournaments/{tournament_id}/groups",
    response_model=TournamentGroupsResponse,
    status_code=status.HTTP_200_OK,
    summary="Get tournament groups, approved enrolled teams, and auto-calculated standings",
)
async def get_tournament_groups_endpoint(
    tournament_id: str,
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return get_groups(tournament_id, repo)


@router.post(
    "/tournaments/{tournament_id}/groups",
    response_model=TournamentGroupsResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a group and assign approved enrolled teams",
)
async def create_tournament_group_endpoint(
    tournament_id: str,
    payload: CreateTournamentGroupPayload,
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return create_group(tournament_id, payload, repo)


@router.put(
    "/tournaments/{tournament_id}/groups/{group_id}",
    response_model=TournamentGroupsResponse,
    status_code=status.HTTP_200_OK,
    summary="Update group metadata and approved team membership",
)
async def update_tournament_group_endpoint(
    tournament_id: str,
    group_id: str,
    payload: UpdateTournamentGroupPayload,
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return update_group(tournament_id, group_id, payload, repo)


@router.delete(
    "/tournaments/{tournament_id}/groups/{group_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete a tournament group (cascades its group matches and standings)",
)
async def delete_tournament_group_endpoint(
    tournament_id: str,
    group_id: str,
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return delete_group(tournament_id, group_id, repo)


# ==========================================
# 5. FIXTURES CONTROL & MATCHES CRUD
# ==========================================
@router.get(
    "/tournaments/{tournament_id}/matches",
    response_model=TournamentMatchesListResponse,
    status_code=status.HTTP_200_OK,
    summary="List group and/or knockout matches for a tournament",
)
async def list_tournament_matches_endpoint(
    tournament_id: str,
    match_type: Optional[MatchTypeEnum] = Query(default=None),
    group_id: Optional[str] = Query(default=None),
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return list_matches(tournament_id, match_type, group_id, repo)


@router.post(
    "/tournaments/{tournament_id}/matches",
    response_model=FixtureMatchSchema,
    status_code=status.HTTP_201_CREATED,
    summary="Create a group or knockout match using approved enrolled teams only",
)
async def create_tournament_match_endpoint(
    tournament_id: str,
    payload: CreateTournamentMatchPayload,
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return create_match(tournament_id, payload, repo)


@router.delete(
    "/matches/{match_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete a match and recalculate group standings / clear downstream slots",
)
async def delete_tournament_match_endpoint(
    match_id: str,
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return delete_match(match_id, repo)


@router.get(
    "/tournaments/{tournament_id}/fixtures",
    response_model=TournamentFixturesResponse,
    status_code=status.HTTP_200_OK,
    summary="Get full knockout bracket fixtures with scores, statuses, winners, and champion",
)
async def get_tournament_fixtures_endpoint(
    tournament_id: str,
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return get_fixtures(tournament_id, repo)


@router.put(
    "/matches/{match_id}",
    response_model=TournamentFixturesResponse,
    status_code=status.HTTP_200_OK,
    summary="Update match score, status, winner (auto-advances knockout or recalculates standings)",
)
async def update_fixture_match_endpoint(
    match_id: str,
    payload: UpdateFixtureMatchPayload,
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return update_fixture_match(match_id, payload, repo)


# ==========================================
# 6. REVIEW DESK
# ==========================================
@router.get(
    "/review",
    response_model=VerificationDeskResponse,
    status_code=status.HTTP_200_OK,
    summary="Get verification desk queue (optionally filtered by tournament_id; logs KYC PII access)",
)
async def global_verification_desk(
    tournament_id: Optional[str] = Query(default=None),
    staff_user: AuthenticatedUser = Depends(require_staff_user),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
    auth_repo: AuthRepositoryInterface = Depends(get_auth_repo),
):
    auth_repo.record_audit_log(
        event_type="KYC_PII_ACCESSED",
        description="Staff accessed verification desk KYC review queue.",
        actor_user_id=staff_user.id,
        actor_email=staff_user.email,
        entity_type="tournament" if tournament_id else "verification_desk",
        entity_id=tournament_id,
        metadata={"endpoint": "/api/organizer/review", "tournament_id": tournament_id},
    )
    return get_verification_desk(tournament_id, repo)


@router.get(
    "/tournaments/{tournament_id}/review",
    response_model=VerificationDeskResponse,
    status_code=status.HTTP_200_OK,
    summary="Get tournament-scoped verification desk review queue (logs KYC PII access)",
)
async def verification_desk(
    tournament_id: str,
    staff_user: AuthenticatedUser = Depends(require_staff_user),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
    auth_repo: AuthRepositoryInterface = Depends(get_auth_repo),
):
    auth_repo.record_audit_log(
        event_type="KYC_PII_ACCESSED",
        description=f"Staff accessed tournament {tournament_id} KYC review queue.",
        actor_user_id=staff_user.id,
        actor_email=staff_user.email,
        entity_type="tournament",
        entity_id=tournament_id,
        metadata={"endpoint": "/api/organizer/tournaments/{id}/review", "tournament_id": tournament_id},
    )
    return get_verification_desk(tournament_id, repo)


@router.put(
    "/payments/{payment_id}/review",
    status_code=status.HTTP_200_OK,
    summary="Review team entry fee payment",
)
async def review_payment_endpoint(
    payment_id: str,
    payload: PaymentReviewPayload,
    staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return review_payment(payment_id, payload, staff_id, repo)


@router.put(
    "/player-reviews/{review_id}/review",
    status_code=status.HTTP_200_OK,
    summary="Review athlete accreditation",
)
async def review_player_card_endpoint(
    review_id: str,
    payload: PlayerCardReviewPayload,
    staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return review_player_card(review_id, payload, staff_id, repo)


# ==========================================
# 7. LEGACY MATCH DAY ENDPOINTS (BACKWARD COMPATIBLE)
# ==========================================
@router.get(
    "/matches/{match_id}/live",
    response_model=LiveMatchControllerState,
    status_code=status.HTTP_200_OK,
    summary="[Legacy] Get live match controller state",
)
async def live_match(
    match_id: str,
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return get_live_match(match_id, repo)


@router.put(
    "/matches/{match_id}/roll-call",
    status_code=status.HTTP_200_OK,
    summary="[Legacy] Record pitch-side player roll call check-in",
)
async def roll_call(
    match_id: str,
    payload: RollCallUpdatePayload,
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return update_roll_call(match_id, payload, repo)


@router.post(
    "/matches/{match_id}/events",
    response_model=MatchScoreEventResponse,
    status_code=status.HTTP_200_OK,
    summary="[Legacy] Log match score event",
)
async def log_event(
    match_id: str,
    payload: MatchScoreEventPayload,
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return log_match_event(match_id, payload, repo)


@router.put(
    "/matches/{match_id}/clock",
    status_code=status.HTTP_200_OK,
    summary="[Legacy] Control stopwatch clock and period",
)
async def control_clock(
    match_id: str,
    payload: MatchClockUpdatePayload,
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return update_match_clock(match_id, payload, repo)


@router.post(
    "/matches/{match_id}/end",
    status_code=status.HTTP_200_OK,
    summary="[Legacy] Conclude match",
)
async def end_match_endpoint(
    match_id: str,
    payload: EndMatchPayload,
    _staff_id: str = Depends(require_staff_role),
    repo: OrganizerRepositoryInterface = Depends(get_organizer_repo),
):
    return end_match(match_id, payload, repo)
