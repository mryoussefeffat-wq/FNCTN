"""University Admin and Registrar routes.

Thin FastAPI routes for student ID card accreditation and university athletic team delegation endorsements.
"""

from typing import Optional
from fastapi import APIRouter, Depends, Query, status
from Authentication.dependencies import get_current_user_id
from University.Controllers.universityController import (
    get_student_queue,
    get_universities_directory,
    get_university_teams,
    submit_student_clearance,
    submit_team_clearance,
    submit_university_onboarding,
)
from University.dependencies import get_university_repo
from University.Repositories.Interfaces.universityRepositoryInterface import (
    UniversityRepositoryInterface,
)
from University.Schemas.universitySchemas import (
    StudentClearancePayload,
    StudentIdQueueResponse,
    TeamClearancePayload,
    UniversityDirectoryResponse,
    UniversityOnboardingPayload,
    UniversityOnboardingResponse,
    UniversityTeamsResponse,
)

router = APIRouter(prefix="/university", tags=["university"])


@router.get(
    "/directory",
    response_model=UniversityDirectoryResponse,
    status_code=status.HTTP_200_OK,
    summary="Get list of Egyptian universities",
    description="Returns all accredited universities in Egypt for institutional selection.",
)
async def directory(
    repo: UniversityRepositoryInterface = Depends(get_university_repo),
):
    return get_universities_directory(repo)


@router.post(
    "/onboarding",
    response_model=UniversityOnboardingResponse,
    status_code=status.HTTP_200_OK,
    summary="Submit university admin onboarding",
    description="Completes institutional administrator profile and scopes university context.",
)
async def university_onboarding(
    payload: UniversityOnboardingPayload,
    user_id: str = Depends(get_current_user_id),
    repo: UniversityRepositoryInterface = Depends(get_university_repo),
):
    return submit_university_onboarding(user_id, payload.model_dump(), repo)



@router.get(
    "/students",
    response_model=StudentIdQueueResponse,
    status_code=status.HTTP_200_OK,
    summary="Get student ID accreditation queue",
    description="Returns pending student ID documents awaiting campus registrar verification.",
)
async def student_queue(
    university_id: Optional[str] = Query(default=None),
    repo: UniversityRepositoryInterface = Depends(get_university_repo),
):
    return get_student_queue(university_id, repo)


@router.put(
    "/students/{student_id}/clearance",
    status_code=status.HTTP_200_OK,
    summary="Submit student ID verification decision",
    description="Approves student eligibility or rejects document with specific registrar reason.",
)
async def student_clearance(
    student_id: str,
    payload: StudentClearancePayload,
    repo: UniversityRepositoryInterface = Depends(get_university_repo),
):
    return submit_student_clearance(student_id, payload, repo)


@router.get(
    "/teams",
    response_model=UniversityTeamsResponse,
    status_code=status.HTTP_200_OK,
    summary="Get campus team endorsement requests",
    description="Lists campus athletic squads requesting official university delegation permit codes.",
)
async def university_teams(
    university_id: Optional[str] = Query(default=None),
    repo: UniversityRepositoryInterface = Depends(get_university_repo),
):
    return get_university_teams(university_id, repo)


@router.put(
    "/teams/{team_id}/clearance",
    status_code=status.HTTP_200_OK,
    summary="Issue team delegation endorsement permit",
    description="Approves campus team delegation with generated permit code or rejects entry.",
)
async def team_clearance(
    team_id: str,
    payload: TeamClearancePayload,
    repo: UniversityRepositoryInterface = Depends(get_university_repo),
):
    return submit_team_clearance(team_id, payload, repo)
