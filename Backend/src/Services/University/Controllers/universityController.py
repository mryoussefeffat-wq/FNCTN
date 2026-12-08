"""Business controller for University Admin Service."""

from typing import Optional
from University.Repositories.Interfaces.universityRepositoryInterface import (
    UniversityRepositoryInterface,
)
from University.Schemas.universitySchemas import (
    StudentClearancePayload,
    StudentIdQueueResponse,
    TeamClearancePayload,
    UniversityTeamsResponse,
)


def get_student_queue(
    university_id: Optional[str], repo: UniversityRepositoryInterface
) -> StudentIdQueueResponse:
    data = repo.get_student_queue(university_id)
    return StudentIdQueueResponse(**data)


def submit_student_clearance(
    student_id: str, payload: StudentClearancePayload, repo: UniversityRepositoryInterface
) -> dict:
    success = repo.update_student_clearance(student_id, payload.status, payload.rejectionReason)
    return {"success": success}


def get_university_teams(
    university_id: Optional[str], repo: UniversityRepositoryInterface
) -> UniversityTeamsResponse:
    data = repo.get_university_teams(university_id)
    return UniversityTeamsResponse(**data)


def submit_team_clearance(
    team_id: str, payload: TeamClearancePayload, repo: UniversityRepositoryInterface
) -> dict:
    success = repo.update_team_clearance(
        team_id, payload.status, payload.officialPermitCode, payload.rejectionReason
    )
    return {
        "success": success,
        "officialPermitCode": payload.officialPermitCode,
    }


def get_universities_directory(repo: UniversityRepositoryInterface) -> dict:
    return repo.get_universities_list()


def submit_university_onboarding(
    user_id: str, payload: dict, repo: UniversityRepositoryInterface
) -> dict:
    return repo.submit_university_onboarding(user_id, payload)

