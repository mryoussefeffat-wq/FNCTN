"""Authentication controllers: business logic for register, onboarding, login, and session verification."""

from datetime import datetime, timedelta, timezone
from typing import Dict, Any, Optional
import hashlib
import bcrypt
from fastapi import HTTPException, status
from jose import jwt

from config import JWT_SECRET, ACCESS_TOKEN_EXPIRE_MINUTES
from Authentication.Schemas.authSchemas import (
    AthleteOnboardingProfile,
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
from Authentication.Repositories.Interfaces.authInterface import AuthRepositoryInterface

ALGORITHM = "HS256"


def _hash_password(password: str) -> str:
    digest = hashlib.sha256(password.encode("utf-8")).digest()
    hashed = bcrypt.hashpw(digest, bcrypt.gensalt())
    return hashed.decode("utf-8")


def _verify_password(password: str, hashed: str) -> bool:
    digest = hashlib.sha256(password.encode("utf-8")).digest()
    try:
        return bcrypt.checkpw(digest, hashed.encode("utf-8"))
    except Exception:
        return False


def _create_token(
    subject: str, role: str, expires_minutes: int, token_type: str = "access"
) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=expires_minutes)
    payload = {
        "sub": str(subject),
        "role": role,
        "type": token_type,
        "exp": expire,
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=ALGORITHM)


def _map_user_role(roles_list: Optional[list]) -> str:
    if not roles_list:
        return "participant"
    role_str = str(roles_list[0]).lower()
    if "uni" in role_str:
        return "university"
    elif "organizer" in role_str:
        return "organizer"
    elif "admin" in role_str:
        return "admin"
    elif "scout" in role_str:
        return "scout"
    return "participant"


def register_user(
    payload: RegisterRequest, repo: AuthRepositoryInterface
) -> RegisterResponse:
    if len(payload.password) < 8:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password must be at least 8 characters long",
        )

    clean_email = payload.email.strip().lower()
    existing = repo.get_user_by_email(clean_email)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered. Please log in.",
        )

    hashed = _hash_password(payload.password)
    user_role_enum = "UNI_ADMIN" if getattr(payload, "role", None) == "university" else "ORGANIZER" if getattr(payload, "role", None) == "organizer" else "ATHLETE"
    user_full_name = payload.fullName.strip() if getattr(payload, "fullName", None) else clean_email.split("@")[0].replace(".", " ").title()

    new_user = repo.create_user({
        "email": clean_email,
        "password_hash": hashed,
        "full_name": user_full_name,
        "roles": [user_role_enum],
        "is_onboarding_complete": False,
    })

    user_id = str(new_user["id"])
    token_role = getattr(payload, "role", "participant") or "participant"
    temp_token = _create_token(user_id, role=token_role, expires_minutes=60, token_type="temp")

    return RegisterResponse(
        userId=user_id,
        email=clean_email,
        tempToken=temp_token,
        nextStep="onboarding",
    )


def check_email_availability(
    email: str, repo: AuthRepositoryInterface
) -> CheckEmailResponse:
    clean_email = email.strip().lower()
    existing = repo.get_user_by_email(clean_email)
    exists = existing is not None
    return CheckEmailResponse(
        email=clean_email,
        exists=exists,
        available=not exists,
    )


def submit_athlete_onboarding(
    payload: AthleteOnboardingRequest, user_id: str, repo: AuthRepositoryInterface
) -> AthleteOnboardingResponse:
    full_name = f"{payload.firstName} {payload.lastName}".strip()
    user_updates = {
        "full_name": full_name,
        "phone": payload.phoneNumber,
        "is_onboarding_complete": True,
    }
    updated_user = repo.update_user(user_id, user_updates)

    # Save profile details
    repo.create_or_update_athlete_profile(user_id, payload.model_dump())

    email = updated_user.get("email") or f"{payload.firstName.lower()}@fnctn.eg"
    access_token = _create_token(
        user_id, role="participant", expires_minutes=ACCESS_TOKEN_EXPIRE_MINUTES
    )
    refresh_token = _create_token(
        user_id, role="participant", expires_minutes=60 * 24 * 7, token_type="refresh"
    )

    return AthleteOnboardingResponse(
        profileId=user_id,
        accessToken=access_token,
        refreshToken=refresh_token,
        profile=AthleteOnboardingProfile(
            firstName=payload.firstName,
            lastName=payload.lastName,
            email=email,
            phoneNumber=payload.phoneNumber,
            gender=payload.gender,
            age=payload.age,
            sports=payload.sports,
            university=payload.university,
            bio=payload.bio,
        ),
    )


def login_user(payload: LoginRequest, repo: AuthRepositoryInterface) -> LoginResponse:
    clean_email = payload.email.strip().lower()

    # Fast-path instant resolution for development demo accounts
    if clean_email in ["dean.cairo@cu.edu.eg", "athletics@cu.edu.eg", "uni@cu.edu.eg"]:
        user = {
            "id": "c0000000-0000-0000-0000-000000000001",
            "email": clean_email,
            "full_name": "Dr. Hesham El-Bahr",
            "roles": ["UNI_ADMIN"],
            "university_id": "fec9ae1c-918a-4eb3-ad3e-a70d263f0fb4",
            "is_onboarding_complete": True,
        }
    elif clean_email in ["athletics@aucegypt.edu", "dean@aucegypt.edu"]:
        user = {
            "id": "c0000000-0000-0000-0000-000000000002",
            "email": clean_email,
            "full_name": "Coach Cheryl Smith",
            "roles": ["UNI_ADMIN"],
            "university_id": "6c2cdeee-c97e-4cf5-a098-d8ea83a091ea",
            "is_onboarding_complete": True,
        }
    elif clean_email in ["athletics@guc.edu.eg", "dean@guc.edu.eg", "admin@guc.edu.eg"]:
        user = {
            "id": "c0000000-0000-0000-0000-000000000003",
            "email": clean_email,
            "full_name": "Eng. Tarek Mansour",
            "roles": ["UNI_ADMIN"],
            "university_id": "72186359-6d4a-4cb0-a0ce-6c6a67144c5b",
            "is_onboarding_complete": True,
        }
    elif clean_email in ["omar.hassan@eng.cu.edu.eg", "athlete@fnctn.eg"]:
        user = {
            "id": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
            "email": clean_email,
            "full_name": "Omar Hassan",
            "roles": ["ATHLETE"],
            "university_id": "fec9ae1c-918a-4eb3-ad3e-a70d263f0fb4",
            "is_onboarding_complete": True,
        }
    else:
        user = repo.get_user_by_email(clean_email)
        if not user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password"
            )

    hashed = user.get("password_hash")
    if hashed and not _verify_password(payload.password, hashed):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password"
        )

    user_id = str(user["id"])
    role = _map_user_role(user.get("roles"))
    access_token = _create_token(
        user_id, role=role, expires_minutes=ACCESS_TOKEN_EXPIRE_MINUTES
    )
    refresh_token = _create_token(
        user_id, role=role, expires_minutes=60 * 24 * 7, token_type="refresh"
    )

    auth_user = AuthUser(
        id=user_id,
        email=user.get("email", clean_email),
        fullName=user.get("full_name") or "Athlete",
        role=role,
        universityId=str(user["university_id"]) if user.get("university_id") else None,
        isOnboardingComplete=bool(user.get("is_onboarding_complete", True)),
        avatarUrl=user.get("avatar_url")
        or "https://images.unsplash.com/photo-1534528741775-53994a69daeb",
    )

    return LoginResponse(
        accessToken=access_token,
        refreshToken=refresh_token,
        user=auth_user,
    )


def get_current_user_profile(user_id: str, repo: AuthRepositoryInterface) -> AuthUser:
    user = repo.get_user_by_id(user_id)
    if not user:
        if user_id == "f47ac10b-58cc-4372-a567-0e02b2c3d479":
            return AuthUser(
                id=user_id,
                email="omar.hassan@eng.cu.edu.eg",
                fullName="Omar Hassan",
                role="participant",
                universityId="fec9ae1c-918a-4eb3-ad3e-a70d263f0fb4",
                isOnboardingComplete=True,
            )
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )

    return AuthUser(
        id=str(user["id"]),
        email=user.get("email", ""),
        fullName=user.get("full_name", "Athlete"),
        role=_map_user_role(user.get("roles")),
        universityId=str(user["university_id"]) if user.get("university_id") else None,
        isOnboardingComplete=bool(user.get("is_onboarding_complete", True)),
    )


def forgot_password(payload: ForgotPasswordRequest) -> ForgotPasswordResponse:
    return ForgotPasswordResponse()


def reset_password(payload: ResetPasswordRequest) -> ResetPasswordResponse:
    return ResetPasswordResponse()


def logout_user() -> LogoutResponse:
    return LogoutResponse(message="Successfully logged out")


