"""Teams & Tournament Applications routes.

Thin FastAPI routes for team squads, roster creation, and tournament entry.
"""

from fastapi import APIRouter, Depends, status
from Athlete.dependencies import get_current_athlete_id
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
    summary="Preview team squad by invite code",
    description="Fetches team name, sport, university, and squad count before joining.",
)
async def preview_team(
    code: str,
    repo: TeamRepositoryInterface = Depends(get_team_repo),
):
    return preview_team_by_code(code, repo)


@router.get(
    "/teams",
    response_model=TeamsHubResponse,
    status_code=status.HTTP_200_OK,
    summary="Get teams hub and open tournaments",
    description="Returns all teams the athlete belongs to plus active tournaments accepting registration entries.",
)
async def teams_hub(
    user_id: str = Depends(get_current_athlete_id),
    repo: TeamRepositoryInterface = Depends(get_team_repo),
):
    return get_teams_hub(user_id, repo)


@router.post(
    "/teams",
    response_model=ParticipantTeamSchema,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new team squad",
    description="Creates a new team and registers the authenticated athlete as Captain with an invite code.",
)
async def create_new_team(
    payload: CreateTeamPayload,
    user_id: str = Depends(get_current_athlete_id),
    repo: TeamRepositoryInterface = Depends(get_team_repo),
):
    return create_team(user_id, payload, repo)


@router.post(
    "/teams/join",
    response_model=ParticipantTeamSchema,
    status_code=status.HTTP_200_OK,
    summary="Join team via invitation code",
    description="Enrolls an athlete into an existing team squad using its 6-character invitation code.",
)
async def join_existing_team(
    payload: JoinTeamPayload,
    user_id: str = Depends(get_current_athlete_id),
    repo: TeamRepositoryInterface = Depends(get_team_repo),
):
    return join_team(user_id, payload, repo)


@router.post(
    "/teams/{team_id}/leave",
    status_code=status.HTTP_200_OK,
    summary="Leave a team",
    description="Removes the athlete from the specified team squad.",
)
async def leave_existing_team(
    team_id: str,
    user_id: str = Depends(get_current_athlete_id),
    repo: TeamRepositoryInterface = Depends(get_team_repo),
):
    return leave_team(user_id, team_id, repo)


@router.post(
    "/tournaments/{tournament_id}/apply",
    response_model=TournamentApplicationResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Apply team to tournament",
    description="Submits a team registration application for an upcoming championship.",
)
async def apply_team_to_tournament(
    tournament_id: str,
    payload: TournamentApplicationPayload,
    user_id: str = Depends(get_current_athlete_id),
    repo: TeamRepositoryInterface = Depends(get_team_repo),
):
    return apply_tournament(user_id, tournament_id, payload, repo)
