"""University Admin and Registrar routes.

Locked strictly to UNI_ADMIN (scoped to `current_user.university_id`) and ADMIN.
Logs KYC PII reads to `audit_logs`.
"""

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from Authentication.Repositories.Interfaces.authInterface import AuthRepositoryInterface
from Authentication.dependencies import (
    AuthenticatedUser,
    get_auth_repo,
    require_university_portal,
    resolve_scoped_university_id,
)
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
    summary="Get list of Egyptian universities (public)",
)
async def directory(
    repo: UniversityRepositoryInterface = Depends(get_university_repo),
):
    return get_universities_directory(repo)


@router.post(
    "/onboarding",
    response_model=UniversityOnboardingResponse,
    status_code=status.HTTP_200_OK,
    summary="Submit university admin onboarding (UNI_ADMIN or ADMIN)",
)
async def university_onboarding(
    payload: UniversityOnboardingPayload,
    current_user: AuthenticatedUser = Depends(require_university_portal),
    repo: UniversityRepositoryInterface = Depends(get_university_repo),
):
    # Prevent a UNI_ADMIN already bound to one university from reassigning themselves to another
    is_staff_admin = current_user.active_portal == "staff" and current_user.has_role("ADMIN")
    if current_user.has_role("UNI_ADMIN") and not is_staff_admin:
        if current_user.university_id and payload.universityId != current_user.university_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cannot reassign university_id to a different institution.",
            )
    return submit_university_onboarding(current_user.id, payload.model_dump(), repo)


@router.get(
    "/students",
    response_model=StudentIdQueueResponse,
    status_code=status.HTTP_200_OK,
    summary="Get student ID accreditation queue (UNI_ADMIN scoped / ADMIN)",
)
async def student_queue(
    university_id: Optional[str] = Query(default=None),
    current_user: AuthenticatedUser = Depends(require_university_portal),
    repo: UniversityRepositoryInterface = Depends(get_university_repo),
    auth_repo: AuthRepositoryInterface = Depends(get_auth_repo),
):
    scoped_uni_id = resolve_scoped_university_id(current_user, university_id)
    auth_repo.record_audit_log(
        event_type="KYC_PII_ACCESSED",
        description="University registrar accessed student KYC accreditation queue.",
        actor_user_id=current_user.id,
        actor_email=current_user.email,
        entity_type="university",
        entity_id=scoped_uni_id,
        metadata={"endpoint": "/api/university/students", "university_id": scoped_uni_id},
    )
    return get_student_queue(scoped_uni_id, repo)


@router.put(
    "/students/{student_id}/clearance",
    status_code=status.HTTP_200_OK,
    summary="Submit student ID verification decision (UNI_ADMIN scoped / ADMIN)",
)
async def student_clearance(
    student_id: str,
    payload: StudentClearancePayload,
    current_user: AuthenticatedUser = Depends(require_university_portal),
    repo: UniversityRepositoryInterface = Depends(get_university_repo),
    auth_repo: AuthRepositoryInterface = Depends(get_auth_repo),
):
    is_staff_admin = current_user.active_portal == "staff" and current_user.has_role("ADMIN")
    if not is_staff_admin:
        scoped_uni_id = resolve_scoped_university_id(current_user)
        student = auth_repo.get_user_by_id(student_id)
        if not student:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found")
        if str(student.get("university_id") or "") != str(scoped_uni_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: student belongs to another university.",
            )

    result = submit_student_clearance(student_id, payload, repo)
    auth_repo.record_audit_log(
        event_type="STUDENT_CLEARANCE_UPDATED",
        description=f"Student {student_id} clearance updated to {payload.status}.",
        actor_user_id=current_user.id,
        actor_email=current_user.email,
        entity_type="user",
        entity_id=student_id,
        metadata={"status": payload.status},
    )
    return result


@router.get(
    "/teams",
    response_model=UniversityTeamsResponse,
    status_code=status.HTTP_200_OK,
    summary="Get campus team endorsement requests (UNI_ADMIN scoped / ADMIN)",
)
async def university_teams(
    university_id: Optional[str] = Query(default=None),
    current_user: AuthenticatedUser = Depends(require_university_portal),
    repo: UniversityRepositoryInterface = Depends(get_university_repo),
):
    scoped_uni_id = resolve_scoped_university_id(current_user, university_id)
    return get_university_teams(scoped_uni_id, repo)


@router.put(
    "/teams/{team_id}/clearance",
    status_code=status.HTTP_200_OK,
    summary="Issue team delegation endorsement permit (UNI_ADMIN scoped / ADMIN)",
)
async def team_clearance(
    team_id: str,
    payload: TeamClearancePayload,
    current_user: AuthenticatedUser = Depends(require_university_portal),
    repo: UniversityRepositoryInterface = Depends(get_university_repo),
    auth_repo: AuthRepositoryInterface = Depends(get_auth_repo),
):
    is_staff_admin = current_user.active_portal == "staff" and current_user.has_role("ADMIN")
    if not is_staff_admin:
        scoped_uni_id = resolve_scoped_university_id(current_user)
        team_uni_id = repo.get_team_university_id(team_id) if hasattr(repo, "get_team_university_id") else None
        if not team_uni_id:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Team not found")
        if str(team_uni_id) != str(scoped_uni_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: team belongs to another university.",
            )

    result = submit_team_clearance(team_id, payload, repo)
    auth_repo.record_audit_log(
        event_type="TEAM_CLEARANCE_UPDATED",
        description=f"Team {team_id} clearance updated to {payload.status}.",
        actor_user_id=current_user.id,
        actor_email=current_user.email,
        entity_type="team",
        entity_id=team_id,
        metadata={"status": payload.status},
    )
    return result
