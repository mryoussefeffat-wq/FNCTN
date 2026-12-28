"""Teams & Tournament Applications routes.

Enforces ATHLETE/ADMIN cookie authentication, rate-limited team code preview,
and active team CAPTAIN authorization for tournament applications.
"""

from fastapi import APIRouter, Depends, Request, status
from Authentication.Security.rate_limit import extract_client_ip, rate_limiter
from Authentication.dependencies import AuthenticatedUser, require_athlete_portal
from Teams.Controllers.teamController import (
    apply_tournament,
    create_team,
    get_teams_hub,
    join_team,
    leave_team,
    preview_team_by_code,
)
from Teams.dependencies import get_team_repo
from Teams.Repositories.Interfaces.teamRepositoryInterface import TeamRepositoryInterface
from Teams.Schemas.teamSchemas import (
    CreateTeamPayload,
    JoinTeamPayload,
    ParticipantTeamSchema,
    TeamPreviewSchema,
    TeamsHubResponse,
    TournamentApplicationPayload,
    TournamentApplicationResponse,
)

router = APIRouter(tags=["teams"])


@router.get(
    "/teams/preview",
    response_model=TeamPreviewSchema,
    status_code=status.HTTP_200_OK,
    summary="Preview team squad by invite code (rate-limited)",
)
async def preview_team(
    code: str,
    request: Request,
    repo: TeamRepositoryInterface = Depends(get_team_repo),
):
    rate_limiter.check("team_preview", extract_client_ip(request), max_requests=30, window_seconds=300)
    return preview_team_by_code(code, repo)


@router.get(
    "/teams",
    response_model=TeamsHubResponse,
    status_code=status.HTTP_200_OK,
    summary="Get teams hub and open tournaments",
)
async def teams_hub(
    current_user: AuthenticatedUser = Depends(require_athlete_portal),
    repo: TeamRepositoryInterface = Depends(get_team_repo),
):
    return get_teams_hub(current_user.id, repo)


@router.post(
    "/teams",
    response_model=ParticipantTeamSchema,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new team squad",
)
async def create_new_team(
    payload: CreateTeamPayload,
    current_user: AuthenticatedUser = Depends(require_athlete_portal),
    repo: TeamRepositoryInterface = Depends(get_team_repo),
):
    return create_team(current_user.id, payload, repo)


@router.post(
    "/teams/join",
    response_model=ParticipantTeamSchema,
    status_code=status.HTTP_200_OK,
    summary="Join team via invitation code",
)
async def join_existing_team(
    payload: JoinTeamPayload,
    current_user: AuthenticatedUser = Depends(require_athlete_portal),
    repo: TeamRepositoryInterface = Depends(get_team_repo),
):
    return join_team(current_user.id, payload, repo)


@router.post(
    "/teams/{team_id}/leave",
    status_code=status.HTTP_200_OK,
    summary="Leave a team",
)
async def leave_existing_team(
    team_id: str,
    current_user: AuthenticatedUser = Depends(require_athlete_portal),
    repo: TeamRepositoryInterface = Depends(get_team_repo),
):
    return leave_team(current_user.id, team_id, repo)


@router.post(
    "/tournaments/{tournament_id}/apply",
    response_model=TournamentApplicationResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Apply team to tournament (Team CAPTAIN or ADMIN only)",
)
async def apply_team_to_tournament(
    tournament_id: str,
    payload: TournamentApplicationPayload,
    current_user: AuthenticatedUser = Depends(require_athlete_portal),
    repo: TeamRepositoryInterface = Depends(get_team_repo),
):
    return apply_tournament(
        current_user.id,
        tournament_id,
        payload,
        repo,
        is_admin=current_user.has_role("ADMIN"),
    )
