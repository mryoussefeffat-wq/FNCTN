"""Athlete routes.

Thin FastAPI routes for athlete dashboard, profile management, and document uploads.
"""

from fastapi import APIRouter, Depends, File, Form, UploadFile, status
from Athlete.Schemas.athleteSchemas import (
    AthleteDashboardResponse,
    AthleteProfileResponse,
    UpdateAthleteProfilePayload,
    DocumentUploadResponse,
)
from Athlete.Controllers.athleteController import (
    get_dashboard,
    get_profile,
    update_profile,
    upload_document,
    upload_document_to_storage,
)
from Athlete.dependencies import get_athlete_repo, get_current_athlete_id
from Athlete.Repositories.Interfaces.athleteRepositoryInterface import AthleteRepositoryInterface
from Authentication.Schemas.authSchemas import (
    AthleteOnboardingRequest,
    AthleteOnboardingResponse,
)
from Authentication.Controllers.authControllers import submit_athlete_onboarding
from Authentication.dependencies import get_auth_repo

router = APIRouter(prefix="/athlete", tags=["athlete"])


@router.post(
    "/onboarding",
    response_model=AthleteOnboardingResponse,
    status_code=status.HTTP_200_OK,
    summary="Submit athlete onboarding details (alias)",
)
async def athlete_onboarding(
    payload: AthleteOnboardingRequest,
    user_id: str = Depends(get_current_athlete_id),
    repo=Depends(get_auth_repo),
):
    return submit_athlete_onboarding(payload, user_id=user_id, repo=repo)


@router.get(
    "/dashboard",
    response_model=AthleteDashboardResponse,
    status_code=status.HTTP_200_OK,
    summary="Get athlete dashboard command center",
    description="Returns upcoming fixtures, active team snapshot, and priority accreditation alerts.",
)
async def dashboard(
    user_id: str = Depends(get_current_athlete_id),
    repo: AthleteRepositoryInterface = Depends(get_athlete_repo),
):
    return get_dashboard(user_id, repo)


@router.get(
    "/profile",
    response_model=AthleteProfileResponse,
    status_code=status.HTTP_200_OK,
    summary="Get athlete profile details",
    description="Returns athletic parameters, academic credentials, and accreditation document review states.",
)
async def profile(
    user_id: str = Depends(get_current_athlete_id),
    repo: AthleteRepositoryInterface = Depends(get_athlete_repo),
):
    return get_profile(user_id, repo)


@router.put(
    "/profile",
    response_model=AthleteProfileResponse,
    status_code=status.HTTP_200_OK,
    summary="Update athlete profile details",
    description="Modifies editable biometric parameters, academic department, and field positions.",
)
async def update_athlete_profile_endpoint(
    payload: UpdateAthleteProfilePayload,
    user_id: str = Depends(get_current_athlete_id),
    repo: AthleteRepositoryInterface = Depends(get_athlete_repo),
):
    return update_profile(user_id, payload, repo)


@router.post(
    "/documents",
    response_model=DocumentUploadResponse,
    status_code=status.HTTP_200_OK,
    summary="Upload accreditation ID card",
    description="Uploads official student card or national ID image directly to Supabase Storage athlete-documents bucket, transitioning verification state to under_review.",
)
async def upload_document_endpoint(
    documentType: str = Form(...),
    file: UploadFile = File(...),
    user_id: str = Depends(get_current_athlete_id),
    repo: AthleteRepositoryInterface = Depends(get_athlete_repo),
):
    contents = await file.read()
    return upload_document_to_storage(
        user_id=user_id,
        document_type=documentType,
        file_bytes=contents,
        filename=file.filename or "doc.jpg",
        content_type=file.content_type or "image/jpeg",
        repo=repo,
    )


from Authentication.Schemas.authSchemas import (
    AthleteOnboardingRequest,
    AthleteOnboardingResponse,
)
from Authentication.Controllers.authControllers import submit_athlete_onboarding
from Authentication.dependencies import get_auth_repo
from Authentication.Repositories.Interfaces.authInterface import AuthRepositoryInterface


@router.post(
    "/onboarding",
    response_model=AthleteOnboardingResponse,
    status_code=status.HTTP_200_OK,
    summary="Submit athlete onboarding questionnaire",
    description="Associates university, sport disciplines, and athletic biometrics upon initial signup.",
)
async def athlete_onboarding_endpoint(
    payload: AthleteOnboardingRequest,
    user_id: str = Depends(get_current_athlete_id),
    auth_repo: AuthRepositoryInterface = Depends(get_auth_repo),
):
    return submit_athlete_onboarding(payload, user_id=user_id, repo=auth_repo)

