"""Business controller for Teams & Tournament Applications."""

from fastapi import HTTPException, status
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


def preview_team_by_code(code: str, repo: TeamRepositoryInterface) -> TeamPreviewSchema:
    data = repo.get_team_preview_by_code(code)
    if not data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Team with code '{code}' not found.",
        )
    return TeamPreviewSchema(**data)


def get_teams_hub(user_id: str, repo: TeamRepositoryInterface) -> TeamsHubResponse:
    data = repo.get_teams_hub(user_id)
    return TeamsHubResponse(**data)


def create_team(
    user_id: str, payload: CreateTeamPayload, repo: TeamRepositoryInterface
) -> ParticipantTeamSchema:
    clean_name = payload.name.strip()
    existing = repo.get_team_by_name(clean_name)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"A team named '{clean_name}' already exists. Please choose a different name.",
        )
    data = repo.create_team(user_id, payload.model_dump())
    return ParticipantTeamSchema(**data)


def join_team(
    user_id: str, payload: JoinTeamPayload, repo: TeamRepositoryInterface
) -> ParticipantTeamSchema:
    try:
        data = repo.join_team_by_code(user_id, payload.code)
    except ValueError as ve:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(ve),
        )
    if not data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Team with code '{payload.code}' not found.",
        )
    return ParticipantTeamSchema(**data)


def leave_team(user_id: str, team_id: str, repo: TeamRepositoryInterface) -> dict:
    success = repo.leave_team(user_id, team_id)
    return {"success": success}


def apply_tournament(
    user_id: str,
    tournament_id: str,
    payload: TournamentApplicationPayload,
    repo: TeamRepositoryInterface,
    is_admin: bool = False,
) -> TournamentApplicationResponse:
    if not payload.captainCertified:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Captain must accept official tournament legal certification before submitting entry.",
        )
    if not is_admin:
        if not hasattr(repo, "is_team_captain") or not repo.is_team_captain(user_id, payload.teamId):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only the active team captain can submit a tournament application for this team.",
            )
    data = repo.apply_to_tournament(tournament_id, payload.teamId, payload.captainCertified)
    return TournamentApplicationResponse(**data)
