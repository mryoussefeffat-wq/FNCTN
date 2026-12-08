"""Authentication routes.

FastAPI routes for Step 1 registration, Step 2 athlete onboarding, credential login,
session inspection, password recovery, and signout.
"""

from fastapi import APIRouter, Depends, status

from Authentication.Schemas.authSchemas import (
    AthleteOnboardingRequest,
    AthleteOnboardingResponse,
    AuthUser,
    ForgotPasswordRequest,
    ForgotPasswordResponse,
    LoginRequest,
    LoginResponse,
    LogoutResponse,
    RegisterRequest,
    RegisterResponse,
    CheckEmailResponse,
    ResetPasswordRequest,
    ResetPasswordResponse,
)
from Authentication.Controllers.authControllers import (
    check_email_availability,
    forgot_password,
    get_current_user_profile,
    login_user,
    logout_user,
    register_user,
    reset_password,
    submit_athlete_onboarding,
)
from Authentication.dependencies import get_auth_repo, get_current_user
from Authentication.Repositories.Interfaces.authInterface import AuthRepositoryInterface

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post(
    "/register",
    response_model=RegisterResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Step 1: Register account credentials",
    description="Creates account credentials and returns a temporary token for the athlete onboarding questionnaire.",
)
async def register(
    payload: RegisterRequest, repo: AuthRepositoryInterface = Depends(get_auth_repo)
):
    return register_user(payload, repo)


@router.get(
    "/check-email",
    response_model=CheckEmailResponse,
    status_code=status.HTTP_200_OK,
    summary="Check email availability",
    description="Checks whether an email address is already registered.",
)
async def check_email(
    email: str, repo: AuthRepositoryInterface = Depends(get_auth_repo)
):
    return check_email_availability(email, repo)


@router.post(
    "/onboarding",
    response_model=AthleteOnboardingResponse,
    status_code=status.HTTP_200_OK,
    summary="Step 2: Submit athlete onboarding details",
    description="Fills athlete profile biometrics, sport disciplines, and university association.",
)
async def onboarding(
    payload: AthleteOnboardingRequest,
    current_user_id: str = Depends(get_current_user),
    repo: AuthRepositoryInterface = Depends(get_auth_repo),
):
    return submit_athlete_onboarding(payload, user_id=current_user_id, repo=repo)


@router.post(
    "/login",
    response_model=LoginResponse,
    status_code=status.HTTP_200_OK,
    summary="User login",
    description="Authenticate with email and password to receive JWT access and refresh tokens.",
)
async def login(
    payload: LoginRequest, repo: AuthRepositoryInterface = Depends(get_auth_repo)
):
    return login_user(payload, repo)


@router.get(
    "/me",
    response_model=AuthUser,
    status_code=status.HTTP_200_OK,
    summary="Get current user session",
    description="Returns the profile information of the currently authenticated user.",
)
async def me(
    current_user_id: str = Depends(get_current_user),
    repo: AuthRepositoryInterface = Depends(get_auth_repo),
):
    return get_current_user_profile(current_user_id, repo)


@router.post(
    "/forgot-password",
    response_model=ForgotPasswordResponse,
    status_code=status.HTTP_200_OK,
    summary="Request password reset",
    description="Sends password reset instructions to the given email address.",
)
async def forgot_pwd(payload: ForgotPasswordRequest):
    return forgot_password(payload)


@router.post(
    "/reset-password",
    response_model=ResetPasswordResponse,
    status_code=status.HTTP_200_OK,
    summary="Reset account password",
    description="Updates account password using a validated recovery token.",
)
async def reset_pwd(payload: ResetPasswordRequest):
    return reset_password(payload)


@router.post(
    "/logout",
    response_model=LogoutResponse,
    status_code=status.HTTP_200_OK,
    summary="Logout user",
    description="Terminates active session token context.",
)
async def logout():
    return logout_user()


