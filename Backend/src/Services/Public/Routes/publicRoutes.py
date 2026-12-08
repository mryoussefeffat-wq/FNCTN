"""Public routes.

Thin FastAPI routes for landing page showcase and promotional data.
"""

from fastapi import APIRouter, Depends, status
from Public.Schemas.publicSchemas import LandingShowcaseResponse
from Public.Controllers.publicController import get_landing_showcase
from Public.dependencies import get_public_repo
from Public.Repositories.Interfaces.publicRepositoryInterface import PublicRepositoryInterface

router = APIRouter(prefix="/public", tags=["public"])


@router.get(
    "/landing",
    response_model=LandingShowcaseResponse,
    status_code=status.HTTP_200_OK,
    summary="Get featured tournaments for landing page",
    description="Returns featured collegiate championship fixtures, sponsor partners, and fan amenities.",
)
async def landing(repo: PublicRepositoryInterface = Depends(get_public_repo)):
    return get_landing_showcase(repo)
