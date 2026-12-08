"""Business controller for Athlete Service."""

from fastapi import HTTPException, status
from Athlete.Repositories.Interfaces.athleteRepositoryInterface import AthleteRepositoryInterface
from Athlete.Schemas.athleteSchemas import (
    AthleteDashboardResponse,
    AthleteProfileResponse,
    UpdateAthleteProfilePayload,
    DocumentUploadResponse,
)


def get_dashboard(user_id: str, repo: AthleteRepositoryInterface) -> AthleteDashboardResponse:
    data = repo.get_dashboard_data(user_id)
    return AthleteDashboardResponse(**data)


def get_profile(user_id: str, repo: AthleteRepositoryInterface) -> AthleteProfileResponse:
    data = repo.get_profile_data(user_id)
    if not data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Athlete profile not found",
        )
    return AthleteProfileResponse(**data)


def update_profile(
    user_id: str,
    payload: UpdateAthleteProfilePayload,
    repo: AthleteRepositoryInterface,
) -> AthleteProfileResponse:
    updates = payload.model_dump(exclude_unset=True)
    data = repo.update_profile_data(user_id, updates)
    return AthleteProfileResponse(**data)


def upload_document(
    user_id: str,
    document_type: str,
    file_url: str,
    repo: AthleteRepositoryInterface,
) -> DocumentUploadResponse:
    if document_type not in ["student_id", "national_id_front", "national_id_back"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid document type: {document_type}",
        )

    data = repo.record_document_upload(user_id, document_type, file_url)
    return DocumentUploadResponse(**data)


def upload_document_to_storage(
    user_id: str,
    document_type: str,
    file_bytes: bytes,
    filename: str,
    content_type: str,
    repo: AthleteRepositoryInterface,
) -> DocumentUploadResponse:
    if document_type not in ["student_id", "national_id_front", "national_id_back"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid document type: {document_type}",
        )

    try:
        data = repo.upload_document_to_storage(
            user_id=user_id,
            document_type=document_type,
            file_bytes=file_bytes,
            filename=filename,
            content_type=content_type,
        )
        return DocumentUploadResponse(**data)
    except Exception as ex:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to upload document to storage: {str(ex)}",
        )
