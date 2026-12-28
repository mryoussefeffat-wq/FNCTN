"""Authentication controllers: unified portal-aware login, athlete registration,
HttpOnly session rotation with reuse detection, invite-only onboarding, and action tokens.
"""

from datetime import datetime, timedelta, timezone
import logging
from typing import Any, Dict, Optional

from fastapi import BackgroundTasks, HTTPException, Request, Response, status

from config import (
    ACTION_TOKEN_EXPIRE_MINUTES,
    INVITATION_EXPIRE_HOURS,
    REFRESH_TOKEN_EXPIRE_DAYS,
)
from Email import (
    EmailService,
    build_frontend_url,
    dispatch_email_safely,
    get_email_service,
)
from Authentication.Repositories.Interfaces.authInterface import AuthRepositoryInterface
from Authentication.Schemas.authSchemas import (
    AcceptInvitationRequest,
    AcceptInvitationResponse,
    AthleteOnboardingProfile,
    AthleteOnboardingRequest,
    AthleteOnboardingResponse,
    AuthIdentityDTO,
    AuthSessionResponse,
    CheckEmailResponse,
    CreateInvitationRequest,
    ForgotPasswordRequest,
    ForgotPasswordResponse,
    InvitationPreviewResponse,
    InvitationResponse,
    LoginRequest,
    LogoutResponse,
    PORTAL_ALLOWED_ROLES,
    RefreshResponse,
    RegisterRequest,
    RegisterResponse,
    ResetPasswordRequest,
    ResetPasswordResponse,
    VerifyEmailRequest,
    VerifyEmailResponse,
    map_primary_legacy_role,
)
from Authentication.Security.cookies import (
    CSRF_COOKIE_NAME,
    REFRESH_COOKIE_NAME,
    clear_auth_cookies,
    set_auth_cookies,
)
from Authentication.Security.passwords import (
    hash_password,
    perform_dummy_password_check,
    verify_password,
)
from Authentication.Security.rate_limit import extract_client_ip, rate_limiter
from Authentication.Security.tokens import (
    create_access_token,
    generate_csrf_token,
    generate_opaque_token,
    hash_opaque_token,
)
from Authentication.dependencies import AuthenticatedUser

logger = logging.getLogger("fnctn.auth")

ALLOWED_CANONICAL_ROLES = {"ATHLETE", "ORGANIZER", "UNI_ADMIN", "SCOUT", "ADMIN"}


def build_identity_dto(
    user_row: Dict[str, Any],
    active_portal: str = "athlete",
) -> AuthIdentityDTO:
    """Construct Tier-1 AuthIdentityDTO strictly omitting password_hash and all KYC PII."""
    raw_roles = user_row.get("roles") or []
    roles = [str(r).upper() for r in raw_roles if str(r).upper() in ALLOWED_CANONICAL_ROLES]
    if not roles:
        roles = ["ATHLETE"]
    first_name = str(user_row.get("first_name") or "")
    last_name = str(user_row.get("last_name") or "")
    full_name = str(
        user_row.get("full_name")
        or f"{first_name} {last_name}".strip()
        or user_row.get("email", "")
    )
    clean_portal = str(active_portal or "athlete").strip().lower()
    if clean_portal not in ("athlete", "staff", "university", "scout"):
        clean_portal = "athlete"
    return AuthIdentityDTO(
        id=str(user_row["id"]),
        email=str(user_row.get("email") or ""),
        firstName=first_name,
        lastName=last_name,
        fullName=full_name,
        roles=roles,  # type: ignore[arg-type]
        role=map_primary_legacy_role(roles),
        activePortal=clean_portal,  # type: ignore[arg-type]
        universityId=str(user_row["university_id"]) if user_row.get("university_id") else None,
        isActive=bool(user_row.get("is_active", True)),
        isOnboardingComplete=bool(user_row.get("is_onboarding_complete", False)),
        emailVerified=bool(user_row.get("email_verified_at")),
        verificationStatus=(
            str(user_row["verification_status"]).lower()
            if user_row.get("verification_status")
            else None
        ),
    )


def build_identity_dto_from_current_user(current_user: AuthenticatedUser) -> AuthIdentityDTO:
    roles = [r for r in current_user.roles if r in ALLOWED_CANONICAL_ROLES] or ["ATHLETE"]
    return AuthIdentityDTO(
        id=current_user.id,
        email=current_user.email,
        firstName=current_user.first_name,
        lastName=current_user.last_name,
        fullName=current_user.full_name,
        roles=roles,  # type: ignore[arg-type]
        role=map_primary_legacy_role(roles),
        activePortal=current_user.active_portal,  # type: ignore[arg-type]
        universityId=current_user.university_id,
        isActive=current_user.is_active,
        isOnboardingComplete=current_user.is_onboarding_complete,
        emailVerified=bool(current_user.email_verified_at),
        verificationStatus=(
            current_user.verification_status.lower()
            if current_user.verification_status
            else None
        ),
    )


def _issue_session_and_cookies(
    user_row: Dict[str, Any],
    request: Request,
    response: Response,
    repo: AuthRepositoryInterface,
    active_portal: str = "athlete",
) -> str:
    """Revoke any existing refresh session cookie, create a portal-scoped refresh session,
    mint a short-lived portal-scoped access JWT + CSRF token, and set HttpOnly cookies.
    """
    prior_refresh = request.cookies.get(REFRESH_COOKIE_NAME)
    if prior_refresh:
        try:
            repo.revoke_session_by_token_hash(hash_opaque_token(prior_refresh))
        except Exception:
            # Proceed issuing the fresh session even if prior cookie was already invalid/expired
            pass

    clean_portal = str(active_portal or "athlete").strip().lower()
    if clean_portal not in ("athlete", "staff", "university", "scout"):
        clean_portal = "athlete"

    user_id = str(user_row["id"])
    roles = [str(r).upper() for r in (user_row.get("roles") or ["ATHLETE"])]
    token_version = int(user_row.get("token_version") or 1)

    raw_refresh = generate_opaque_token()
    refresh_hash = hash_opaque_token(raw_refresh)
    refresh_expires_at = datetime.now(timezone.utc) + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS)

    repo.create_session(
        user_id=user_id,
        token_hash=refresh_hash,
        expires_at=refresh_expires_at,
        user_agent=request.headers.get("user-agent"),
        ip_address=extract_client_ip(request),
        active_portal=clean_portal,
    )

    access_token = create_access_token(
        user_id=user_id,
        roles=roles,
        token_version=token_version,
        portal=clean_portal,
    )
    csrf_token = generate_csrf_token()
    set_auth_cookies(
        response=response,
        access_token=access_token,
        refresh_token=raw_refresh,
        csrf_token=csrf_token,
    )
    return csrf_token


def _resolve_login_path_for_roles(raw_roles: Any) -> str:
    """Resolve the appropriate portal login path based on a user's canonical roles."""
    roles = {str(r).upper() for r in (raw_roles or []) if r}
    if "ADMIN" in roles or "ORGANIZER" in roles:
        return "/login/staff"
    if "UNI_ADMIN" in roles:
        return "/login/university"
    if "SCOUT" in roles:
        return "/login/scout"
    return "/login/athlete"


def _schedule_email(
    background_tasks: Optional[BackgroundTasks],
    fn,
    *args: Any,
    **kwargs: Any,
) -> None:
    """Queue email delivery in FastAPI BackgroundTasks (or execute safely if called directly)."""
    if background_tasks is not None:
        background_tasks.add_task(dispatch_email_safely, fn, *args, **kwargs)
    else:
        dispatch_email_safely(fn, *args, **kwargs)


def register_athlete(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    repo: AuthRepositoryInterface,
    background_tasks: Optional[BackgroundTasks] = None,
    email_service: Optional[EmailService] = None,
) -> RegisterResponse:
    client_ip = extract_client_ip(request)
    clean_email = payload.email.strip().lower()
    rate_limiter.check("register_ip", client_ip, max_requests=10, window_seconds=900)
    rate_limiter.check("register_email", clean_email, max_requests=5, window_seconds=900)

    first_name = (payload.firstName or "").strip()
    last_name = (payload.lastName or "").strip()
    if not first_name and payload.fullName:
        parts = payload.fullName.strip().split(" ", 1)
        first_name = parts[0]
        last_name = parts[1] if len(parts) > 1 else ""

    password_hash = hash_password(payload.password)
    raw_verify_token = generate_opaque_token()
    verify_hash = hash_opaque_token(raw_verify_token)
    verify_expires_at = datetime.now(timezone.utc) + timedelta(minutes=ACTION_TOKEN_EXPIRE_MINUTES)

    rpc_result = repo.rpc_register_athlete(
        email=clean_email,
        password_hash=password_hash,
        first_name=first_name,
        last_name=last_name,
        verify_token_hash=verify_hash,
        verify_expires_at=verify_expires_at,
    )
    rpc_status = str(rpc_result.get("status") or "").lower()
    if rpc_status == "email_exists":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists. Please sign in.",
        )
    if rpc_status != "created" or not rpc_result.get("user"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unable to register account.",
        )

    user_row = rpc_result["user"]
    mailer = email_service or get_email_service()
    verify_url = build_frontend_url("/verify-email", {"token": raw_verify_token})
    _schedule_email(
        background_tasks,
        mailer.send_email_verification,
        clean_email,
        verify_url,
        first_name=user_row.get("first_name"),
        expires_in_minutes=ACTION_TOKEN_EXPIRE_MINUTES,
    )

    csrf_token = _issue_session_and_cookies(
        user_row, request, response, repo, active_portal="athlete"
    )
    return RegisterResponse(
        user=build_identity_dto(user_row, active_portal="athlete"),
        csrfToken=csrf_token,
        nextStep="onboarding",
    )


def check_email_availability(
    email: str,
    request: Request,
    repo: AuthRepositoryInterface,
) -> CheckEmailResponse:
    client_ip = extract_client_ip(request)
    rate_limiter.check("check_email", client_ip, max_requests=30, window_seconds=300)
    clean_email = email.strip().lower()
    existing = repo.get_user_by_email(clean_email)
    return CheckEmailResponse(email=clean_email, available=existing is None)


def submit_athlete_onboarding(
    payload: AthleteOnboardingRequest,
    current_user: AuthenticatedUser,
    repo: AuthRepositoryInterface,
) -> AthleteOnboardingResponse:
    updated_user = repo.complete_athlete_onboarding(current_user.id, payload.model_dump())
    identity = build_identity_dto(updated_user, active_portal=current_user.active_portal)
    return AthleteOnboardingResponse(
        profileId=identity.id,
        user=identity,
        profile=AthleteOnboardingProfile(
            firstName=payload.firstName.strip(),
            lastName=payload.lastName.strip(),
            email=identity.email,
            phoneNumber=payload.phoneNumber.strip(),
            gender=payload.gender,
            age=payload.age,
            sports=payload.sports,
            university=payload.university.strip(),
            bio=payload.bio,
        ),
    )


def login_user(
    payload: LoginRequest,
    request: Request,
    response: Response,
    repo: AuthRepositoryInterface,
) -> AuthSessionResponse:
    client_ip = extract_client_ip(request)
    clean_email = payload.email.strip().lower()
    rate_limiter.check("login_ip", client_ip, max_requests=25, window_seconds=300)
    rate_limiter.check("login_email", clean_email, max_requests=10, window_seconds=300)

    user_row = repo.get_user_by_email(clean_email, include_password=True)
    if not user_row:
        perform_dummy_password_check(payload.password)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    if not verify_password(payload.password, user_row.get("password_hash")):
        repo.record_audit_log(
            event_type="AUTH_LOGIN_FAILED",
            description=f"Failed login attempt for portal={payload.portal}.",
            actor_user_id=str(user_row["id"]),
            actor_email=clean_email,
            entity_type="user",
            entity_id=str(user_row["id"]),
            metadata={"portal": payload.portal, "ip_address": client_ip},
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    if user_row.get("deleted_at") is not None or not bool(user_row.get("is_active", True)):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account is currently suspended or inactive. Contact FNCTN support.",
        )

    user_roles = {str(r).upper() for r in (user_row.get("roles") or [])}
    allowed_roles = PORTAL_ALLOWED_ROLES.get(payload.portal, set())

    if not user_roles.intersection(allowed_roles):
        # Never leak the existence of privileged staff/admin/university/scout accounts
        # when someone attempts to sign into the public athlete portal.
        if payload.portal == "athlete":
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid email or password",
            )
        # Caller already proved valid password for an athlete/other account on a restricted portal
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"This account does not have permission to access the {payload.portal} portal.",
        )

    csrf_token = _issue_session_and_cookies(
        user_row, request, response, repo, active_portal=payload.portal
    )
    return AuthSessionResponse(
        user=build_identity_dto(user_row, active_portal=payload.portal),
        csrfToken=csrf_token,
        portal=payload.portal,
    )


def refresh_session(
    request: Request,
    response: Response,
    repo: AuthRepositoryInterface,
) -> RefreshResponse:
    client_ip = extract_client_ip(request)
    rate_limiter.check("refresh_ip", client_ip, max_requests=60, window_seconds=300)

    raw_refresh = request.cookies.get(REFRESH_COOKIE_NAME)
    if not raw_refresh:
        clear_auth_cookies(response)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh session missing. Please sign in again.",
        )

    old_hash = hash_opaque_token(raw_refresh)
    new_raw_refresh = generate_opaque_token()
    new_hash = hash_opaque_token(new_raw_refresh)
    new_expires_at = datetime.now(timezone.utc) + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS)

    rpc_result = repo.rpc_rotate_refresh_session(
        token_hash=old_hash,
        new_token_hash=new_hash,
        new_expires_at=new_expires_at,
        user_agent=request.headers.get("user-agent"),
        ip_address=client_ip,
    )
    rpc_status = str(rpc_result.get("status") or "").upper()

    if rpc_status != "OK" or not rpc_result.get("user"):
        clear_auth_cookies(response)
        detail = (
            "Security alert: session token reuse detected. All sessions in this family were revoked."
            if rpc_status == "REUSE_DETECTED"
            else "Session expired or invalid. Please sign in again."
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=detail,
        )

    user_row = rpc_result["user"]
    roles = [str(r).upper() for r in (user_row.get("roles") or ["ATHLETE"])]
    token_version = int(user_row.get("token_version") or 1)
    active_portal = str(rpc_result.get("active_portal") or "athlete").strip().lower()
    if active_portal not in ("athlete", "staff", "university", "scout"):
        active_portal = "athlete"

    new_access_token = create_access_token(
        user_id=str(user_row["id"]),
        roles=roles,
        token_version=token_version,
        portal=active_portal,
    )
    csrf_token = request.cookies.get(CSRF_COOKIE_NAME) or generate_csrf_token()
    set_auth_cookies(
        response=response,
        access_token=new_access_token,
        refresh_token=new_raw_refresh,
        csrf_token=csrf_token,
    )
    return RefreshResponse(
        user=build_identity_dto(user_row, active_portal=active_portal),
        csrfToken=csrf_token,
    )


def get_current_session(
    current_user: AuthenticatedUser,
    request: Request,
    response: Response,
) -> AuthSessionResponse:
    csrf_token = request.cookies.get(CSRF_COOKIE_NAME)
    if not csrf_token:
        csrf_token = generate_csrf_token()
        from config import COOKIE_DOMAIN, COOKIE_SAMESITE, COOKIE_SECURE, REFRESH_TOKEN_EXPIRE_DAYS

        kwargs: Dict[str, Any] = {
            "secure": COOKIE_SECURE,
            "samesite": COOKIE_SAMESITE,
        }
        if COOKIE_DOMAIN:
            kwargs["domain"] = COOKIE_DOMAIN
        response.set_cookie(
            key=CSRF_COOKIE_NAME,
            value=csrf_token,
            httponly=False,
            path="/",
            max_age=REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60,
            **kwargs,
        )

    return AuthSessionResponse(
        user=build_identity_dto_from_current_user(current_user),
        csrfToken=csrf_token,
        portal=current_user.active_portal,  # type: ignore[arg-type]
    )


def logout_current_session(
    request: Request,
    response: Response,
    repo: AuthRepositoryInterface,
) -> LogoutResponse:
    raw_refresh = request.cookies.get(REFRESH_COOKIE_NAME)
    if raw_refresh:
        try:
            repo.revoke_session_by_token_hash(hash_opaque_token(raw_refresh))
        except Exception:
            # Always clear cookies even if DB revocation fails
            pass
    clear_auth_cookies(response)
    return LogoutResponse(message="Successfully logged out")


def logout_all_sessions(
    current_user: AuthenticatedUser,
    response: Response,
    repo: AuthRepositoryInterface,
) -> LogoutResponse:
    repo.revoke_all_sessions_and_bump_token_version(current_user.id)
    repo.record_audit_log(
        event_type="AUTH_LOGOUT_ALL",
        description="User revoked all active sessions and rotated token_version.",
        actor_user_id=current_user.id,
        actor_email=current_user.email,
        entity_type="user",
        entity_id=current_user.id,
    )
    clear_auth_cookies(response)
    return LogoutResponse(message="All sessions have been logged out.")


def verify_email(
    payload: VerifyEmailRequest,
    request: Request,
    repo: AuthRepositoryInterface,
) -> VerifyEmailResponse:
    rate_limiter.check("verify_email", extract_client_ip(request), max_requests=20, window_seconds=300)
    rpc_result = repo.rpc_consume_action_token(
        token_hash=hash_opaque_token(payload.token.strip()),
        purpose="EMAIL_VERIFY",
    )
    if str(rpc_result.get("status") or "").upper() != "OK":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Verification link is invalid or has expired.",
        )
    return VerifyEmailResponse()


def forgot_password(
    payload: ForgotPasswordRequest,
    request: Request,
    repo: AuthRepositoryInterface,
    background_tasks: Optional[BackgroundTasks] = None,
    email_service: Optional[EmailService] = None,
) -> ForgotPasswordResponse:
    client_ip = extract_client_ip(request)
    clean_email = payload.email.strip().lower()
    rate_limiter.check("forgot_pwd_ip", client_ip, max_requests=10, window_seconds=900)
    rate_limiter.check("forgot_pwd_email", clean_email, max_requests=5, window_seconds=900)

    user_row = repo.get_user_by_email(clean_email)
    if user_row and user_row.get("deleted_at") is None and bool(user_row.get("is_active", True)):
        user_id = str(user_row["id"])
        # Invalidate any prior unused PASSWORD_RESET tokens so only the latest link works
        repo.invalidate_unused_action_tokens(user_id, "PASSWORD_RESET")

        raw_token = generate_opaque_token()
        expires_at = datetime.now(timezone.utc) + timedelta(minutes=ACTION_TOKEN_EXPIRE_MINUTES)
        repo.create_action_token(
            user_id=user_id,
            purpose="PASSWORD_RESET",
            token_hash=hash_opaque_token(raw_token),
            expires_at=expires_at,
        )

        mailer = email_service or get_email_service()
        reset_url = build_frontend_url("/reset-password", {"token": raw_token})
        _schedule_email(
            background_tasks,
            mailer.send_password_reset,
            clean_email,
            reset_url,
            first_name=user_row.get("first_name"),
            expires_in_minutes=ACTION_TOKEN_EXPIRE_MINUTES,
        )

    return ForgotPasswordResponse()


def reset_password(
    payload: ResetPasswordRequest,
    request: Request,
    response: Response,
    repo: AuthRepositoryInterface,
    background_tasks: Optional[BackgroundTasks] = None,
    email_service: Optional[EmailService] = None,
) -> ResetPasswordResponse:
    rate_limiter.check("reset_pwd", extract_client_ip(request), max_requests=10, window_seconds=900)
    new_hash = hash_password(payload.newPassword)
    rpc_result = repo.rpc_consume_action_token(
        token_hash=hash_opaque_token(payload.token.strip()),
        purpose="PASSWORD_RESET",
        new_password_hash=new_hash,
    )
    if str(rpc_result.get("status") or "").upper() != "OK":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password reset token is invalid or has expired.",
        )
    clear_auth_cookies(response)

    target_email = str(rpc_result.get("email") or "").strip()
    if target_email:
        first_name: Optional[str] = None
        user_roles: Any = None
        user_id = rpc_result.get("user_id")
        if user_id:
            try:
                user_row = repo.get_user_by_id(str(user_id))
                if user_row:
                    first_name = user_row.get("first_name")
                    user_roles = user_row.get("roles")
            except Exception:
                pass
        mailer = email_service or get_email_service()
        login_url = build_frontend_url(_resolve_login_path_for_roles(user_roles))
        _schedule_email(
            background_tasks,
            mailer.send_password_changed_notice,
            target_email,
            first_name=first_name,
            login_url=login_url,
        )

    return ResetPasswordResponse()


def create_invitation(
    payload: CreateInvitationRequest,
    current_user: AuthenticatedUser,
    repo: AuthRepositoryInterface,
    background_tasks: Optional[BackgroundTasks] = None,
    email_service: Optional[EmailService] = None,
) -> InvitationResponse:
    clean_email = payload.email.strip().lower()
    ttl_hours = payload.expiresInHours or INVITATION_EXPIRE_HOURS
    expires_at = datetime.now(timezone.utc) + timedelta(hours=ttl_hours)

    raw_token = generate_opaque_token()
    token_hash = hash_opaque_token(raw_token)

    invite_row = repo.create_invitation(
        email=clean_email,
        role=payload.role,
        university_id=payload.universityId,
        token_hash=token_hash,
        invited_by=current_user.id,
        expires_at=expires_at,
    )
    repo.record_audit_log(
        event_type="INVITATION_CREATED",
        description=f"Admin invited {clean_email} with role {payload.role}.",
        actor_user_id=current_user.id,
        actor_email=current_user.email,
        entity_type="user_invitation",
        entity_id=str(invite_row["id"]),
        metadata={"role": payload.role, "university_id": payload.universityId},
    )

    mailer = email_service or get_email_service()
    invite_url = build_frontend_url("/accept-invite", {"token": raw_token})
    _schedule_email(
        background_tasks,
        mailer.send_invitation,
        clean_email,
        invite_url,
        role=payload.role,
        invited_by_email=current_user.email,
        expires_in_hours=ttl_hours,
    )

    return InvitationResponse(
        id=str(invite_row["id"]),
        email=clean_email,
        role=payload.role,
        universityId=payload.universityId,
        expiresAt=str(invite_row.get("expires_at") or expires_at.isoformat()),
    )


def preview_invitation(
    token: str,
    request: Request,
    repo: AuthRepositoryInterface,
) -> InvitationPreviewResponse:
    rate_limiter.check("invite_preview", extract_client_ip(request), max_requests=25, window_seconds=300)
    invite = repo.get_invitation_by_token_hash(hash_opaque_token(token.strip()))
    if not invite or invite.get("revoked_at") or invite.get("accepted_at"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invitation link is invalid, revoked, or already used.",
        )

    expires_raw = str(invite.get("expires_at") or "")
    try:
        expires_dt = datetime.fromisoformat(expires_raw.replace("Z", "+00:00"))
        if expires_dt <= datetime.now(timezone.utc):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invitation link has expired.",
            )
    except ValueError:
        pass

    existing = repo.get_user_by_email(str(invite["email"]))
    return InvitationPreviewResponse(
        email=str(invite["email"]),
        role=str(invite["role"]).upper(),  # type: ignore[arg-type]
        universityId=str(invite["university_id"]) if invite.get("university_id") else None,
        existingAccount=existing is not None,
        expiresAt=expires_raw,
    )


def accept_invitation(
    payload: AcceptInvitationRequest,
    request: Request,
    response: Response,
    repo: AuthRepositoryInterface,
) -> AcceptInvitationResponse:
    rate_limiter.check("invite_accept", extract_client_ip(request), max_requests=15, window_seconds=300)
    token_hash = hash_opaque_token(payload.token.strip())
    invite = repo.get_invitation_by_token_hash(token_hash)
    if not invite or invite.get("revoked_at") or invite.get("accepted_at"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invitation link is invalid, revoked, or already used.",
        )

    existing = repo.get_user_by_email(str(invite["email"]), include_password=True)
    new_password_hash: Optional[str] = None

    if existing:
        if existing.get("deleted_at") is not None or not bool(existing.get("is_active", True)):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This account is suspended and cannot accept invitations.",
            )
        # Explicit consent & password verification for existing-account role upgrades:
        # never silently overwrite or ignore password fields.
        if not payload.currentPassword:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="An account already exists for this email. Provide currentPassword to confirm adding this role.",
            )
        if not verify_password(payload.currentPassword, existing.get("password_hash")):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Incorrect current password.",
            )
    else:
        if not payload.password or len(payload.password) < 8:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="A password of at least 8 characters is required to activate this invitation.",
            )
        new_password_hash = hash_password(payload.password)

    rpc_result = repo.rpc_accept_invitation(
        token_hash=token_hash,
        password_hash=new_password_hash,
        first_name=payload.firstName,
        last_name=payload.lastName,
    )
    rpc_status = str(rpc_result.get("status") or "").lower()
    if rpc_status != "accepted" or not rpc_result.get("user"):
        error_map = {
            "expired": "Invitation link has expired.",
            "revoked": "Invitation link has been revoked.",
            "already_accepted": "Invitation has already been accepted.",
            "user_suspended": "Account is suspended and cannot accept invitations.",
            "password_required": "A password of at least 8 characters is required.",
        }
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=error_map.get(rpc_status, "Invitation link is invalid."),
        )

    user_row = rpc_result["user"]
    invite_role = str(invite.get("role") or "").upper()
    invite_portal = (
        "staff"
        if invite_role in ("ORGANIZER", "ADMIN")
        else "university"
        if invite_role == "UNI_ADMIN"
        else "scout"
        if invite_role == "SCOUT"
        else "athlete"
    )
    csrf_token = _issue_session_and_cookies(
        user_row, request, response, repo, active_portal=invite_portal
    )
    mode = rpc_result.get("mode") or ("role_appended" if existing else "user_created")
    return AcceptInvitationResponse(
        user=build_identity_dto(user_row, active_portal=invite_portal),
        csrfToken=csrf_token,
        mode=mode,
        passwordUnchanged=bool(rpc_result.get("password_unchanged", mode == "role_appended")),
    )
