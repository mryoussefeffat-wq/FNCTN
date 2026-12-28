"""Authentication & Invitation routes (/api/auth)."""

from fastapi import APIRouter, BackgroundTasks, Depends, Query, Request, Response, status

from Email import EmailService, get_email_service

from Authentication.Controllers.authControllers import (
    accept_invitation,
    check_email_availability,
    create_invitation,
    forgot_password,
    get_current_session,
    login_user,
    logout_all_sessions,
    logout_current_session,
    preview_invitation,
    refresh_session,
    register_athlete,
    reset_password,
    submit_athlete_onboarding,
    verify_email,
)
from Authentication.Repositories.Interfaces.authInterface import AuthRepositoryInterface
from Authentication.Schemas.authSchemas import (
    AcceptInvitationRequest,
    AcceptInvitationResponse,
    AthleteOnboardingRequest,
    AthleteOnboardingResponse,
    AuthSessionResponse,
    CheckEmailResponse,
    CreateInvitationRequest,
    ForgotPasswordRequest,
    ForgotPasswordResponse,
    InvitationPreviewResponse,
    InvitationResponse,
    LoginRequest,
    LogoutResponse,
    RefreshResponse,
    RegisterRequest,
    RegisterResponse,
    ResetPasswordRequest,
    ResetPasswordResponse,
    VerifyEmailRequest,
    VerifyEmailResponse,
)
from Authentication.dependencies import (
    AuthenticatedUser,
    get_auth_repo,
    get_current_user,
    require_admin_portal,
    require_athlete_portal,
)

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post(
    "/register",
    response_model=RegisterResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Athlete self-registration",
    description="Creates an ATHLETE account atomically with athlete_profiles, issues HttpOnly session cookies, and creates an email verification token.",
)
async def register(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    background_tasks: BackgroundTasks,
    repo: AuthRepositoryInterface = Depends(get_auth_repo),
    email_service: EmailService = Depends(get_email_service),
):
    return register_athlete(payload, request, response, repo, background_tasks, email_service)


@router.get(
    "/check-email",
    response_model=CheckEmailResponse,
    status_code=status.HTTP_200_OK,
    summary="Check email availability (rate-limited)",
)
async def check_email(
    request: Request,
    email: str = Query(..., min_length=3, max_length=255),
    repo: AuthRepositoryInterface = Depends(get_auth_repo),
):
    return check_email_availability(email, request, repo)


@router.post(
    "/onboarding",
    response_model=AthleteOnboardingResponse,
    status_code=status.HTTP_200_OK,
    summary="Complete athlete onboarding questionnaire",
)
async def onboarding(
    payload: AthleteOnboardingRequest,
    current_user: AuthenticatedUser = Depends(require_athlete_portal),
    repo: AuthRepositoryInterface = Depends(get_auth_repo),
):
    return submit_athlete_onboarding(payload, current_user=current_user, repo=repo)


@router.post(
    "/login",
    response_model=AuthSessionResponse,
    status_code=status.HTTP_200_OK,
    summary="Unified portal-aware login",
    description="Authenticates credentials against target portal ('athlete', 'staff', 'university', 'scout') and sets HttpOnly session cookies.",
)
async def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    repo: AuthRepositoryInterface = Depends(get_auth_repo),
):
    return login_user(payload, request, response, repo)


@router.post(
    "/refresh",
    response_model=RefreshResponse,
    status_code=status.HTTP_200_OK,
    summary="Rotate refresh session and issue fresh access cookie",
)
async def refresh(
    request: Request,
    response: Response,
    repo: AuthRepositoryInterface = Depends(get_auth_repo),
):
    return refresh_session(request, response, repo)


@router.get(
    "/me",
    response_model=AuthSessionResponse,
    status_code=status.HTTP_200_OK,
    summary="Get authenticated identity and CSRF token",
)
async def me(
    request: Request,
    response: Response,
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    return get_current_session(current_user, request, response)


@router.post(
    "/logout",
    response_model=LogoutResponse,
    status_code=status.HTTP_200_OK,
    summary="Revoke current refresh session and clear auth cookies",
)
async def logout(
    request: Request,
    response: Response,
    repo: AuthRepositoryInterface = Depends(get_auth_repo),
):
    return logout_current_session(request, response, repo)


@router.post(
    "/logout-all",
    response_model=LogoutResponse,
    status_code=status.HTTP_200_OK,
    summary="Revoke all sessions and invalidate all active JWTs via token_version bump",
)
async def logout_all(
    response: Response,
    current_user: AuthenticatedUser = Depends(get_current_user),
    repo: AuthRepositoryInterface = Depends(get_auth_repo),
):
    return logout_all_sessions(current_user, response, repo)


@router.post(
    "/verify-email",
    response_model=VerifyEmailResponse,
    status_code=status.HTTP_200_OK,
    summary="Verify email address with one-time action token",
)
async def verify_email_endpoint(
    payload: VerifyEmailRequest,
    request: Request,
    repo: AuthRepositoryInterface = Depends(get_auth_repo),
):
    return verify_email(payload, request, repo)


@router.post(
    "/forgot-password",
    response_model=ForgotPasswordResponse,
    status_code=status.HTTP_200_OK,
    summary="Request one-time password reset token",
)
async def forgot_pwd(
    payload: ForgotPasswordRequest,
    request: Request,
    background_tasks: BackgroundTasks,
    repo: AuthRepositoryInterface = Depends(get_auth_repo),
    email_service: EmailService = Depends(get_email_service),
):
    return forgot_password(payload, request, repo, background_tasks, email_service)


@router.post(
    "/reset-password",
    response_model=ResetPasswordResponse,
    status_code=status.HTTP_200_OK,
    summary="Reset password atomically, bump token_version, and revoke all sessions",
)
async def reset_pwd(
    payload: ResetPasswordRequest,
    request: Request,
    response: Response,
    background_tasks: BackgroundTasks,
    repo: AuthRepositoryInterface = Depends(get_auth_repo),
    email_service: EmailService = Depends(get_email_service),
):
    return reset_password(payload, request, response, repo, background_tasks, email_service)


@router.post(
    "/invitations",
    response_model=InvitationResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create invite-only onboarding link for non-athlete roles (ADMIN only)",
)
async def create_invite(
    payload: CreateInvitationRequest,
    background_tasks: BackgroundTasks,
    current_user: AuthenticatedUser = Depends(require_admin_portal),
    repo: AuthRepositoryInterface = Depends(get_auth_repo),
    email_service: EmailService = Depends(get_email_service),
):
    return create_invitation(payload, current_user, repo, background_tasks, email_service)


@router.get(
    "/invitations/preview",
    response_model=InvitationPreviewResponse,
    status_code=status.HTTP_200_OK,
    summary="Inspect an invitation token before accepting",
)
async def preview_invite(
    request: Request,
    token: str = Query(..., min_length=16, max_length=256),
    repo: AuthRepositoryInterface = Depends(get_auth_repo),
):
    return preview_invitation(token, request, repo)


@router.post(
    "/invitations/accept",
    response_model=AcceptInvitationResponse,
    status_code=status.HTTP_200_OK,
    summary="Redeem non-athlete invitation (creates account or appends role to existing active account)",
)
async def accept_invite(
    payload: AcceptInvitationRequest,
    request: Request,
    response: Response,
    repo: AuthRepositoryInterface = Depends(get_auth_repo),
):
    return accept_invitation(payload, request, response, repo)
