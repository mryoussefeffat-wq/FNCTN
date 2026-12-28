"""Pydantic schemas and tiered DTOs for Authentication, Invitations, and Athlete Onboarding."""

from typing import Dict, List, Literal, Optional, Set
from pydantic import BaseModel, ConfigDict, EmailStr, Field, model_validator

# Canonical PostgreSQL `user_role` enum values
CanonicalRole = Literal["ATHLETE", "ORGANIZER", "UNI_ADMIN", "SCOUT", "ADMIN"]
InvitableRole = Literal["ORGANIZER", "UNI_ADMIN", "SCOUT", "ADMIN"]

# Legacy frontend string aliases kept only for read-only primaryRole compatibility
LegacyRoleAlias = Literal["participant", "organizer", "university", "scout", "admin"]

# Multi-portal login targets
PortalType = Literal["athlete", "staff", "university", "scout"]

PORTAL_ALLOWED_ROLES: Dict[str, Set[str]] = {
    "athlete": {"ATHLETE"},
    "staff": {"ORGANIZER", "ADMIN"},
    "university": {"UNI_ADMIN", "ADMIN"},
    "scout": {"SCOUT", "ADMIN"},
}


def map_primary_legacy_role(roles: List[str]) -> LegacyRoleAlias:
    """Derive a deterministic single role alias for backward-compatible UI helpers."""
    upper = {str(r).upper() for r in roles}
    if "ADMIN" in upper:
        return "admin"
    if "ORGANIZER" in upper:
        return "organizer"
    if "UNI_ADMIN" in upper:
        return "university"
    if "SCOUT" in upper:
        return "scout"
    return "participant"


# ============================================================================
# Tier 1: Lightweight Auth Identity DTO (NEVER includes KYC PII or password_hash)
# ============================================================================

class AuthIdentityDTO(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str
    email: str
    firstName: str
    lastName: str
    fullName: str
    roles: List[CanonicalRole]
    role: LegacyRoleAlias
    activePortal: PortalType = "athlete"
    universityId: Optional[str] = None
    isActive: bool = True
    isOnboardingComplete: bool = False
    emailVerified: bool = False
    verificationStatus: Optional[str] = None


class AuthSessionResponse(BaseModel):
    user: AuthIdentityDTO
    csrfToken: str
    portal: Optional[PortalType] = None


# ============================================================================
# Athlete Self-Registration & Onboarding
# ============================================================================

class RegisterRequest(BaseModel):
    """Public self-registration is strictly ATHLETE-only; client cannot specify roles."""

    model_config = ConfigDict(extra="forbid")

    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    firstName: Optional[str] = Field(default="", max_length=100)
    lastName: Optional[str] = Field(default="", max_length=100)
    fullName: Optional[str] = Field(default=None, max_length=200)


class RegisterResponse(BaseModel):
    user: AuthIdentityDTO
    csrfToken: str
    nextStep: Literal["onboarding"] = "onboarding"


class CheckEmailResponse(BaseModel):
    email: str
    available: bool


class AthleteOnboardingRequest(BaseModel):
    firstName: str = Field(..., min_length=1, max_length=100)
    lastName: str = Field(..., min_length=1, max_length=100)
    phoneNumber: str = Field(..., min_length=5, max_length=50)
    gender: Literal["Male", "Female"]
    age: int = Field(..., ge=15, le=45)
    sports: List[str] = Field(default_factory=lambda: ["Football"])
    university: str = Field(..., min_length=2, max_length=150)
    bio: Optional[str] = Field(default="", max_length=500)


class AthleteOnboardingProfile(BaseModel):
    firstName: str
    lastName: str
    email: str
    phoneNumber: str
    gender: Literal["Male", "Female"]
    age: int
    sports: List[str]
    university: str
    bio: Optional[str] = None


class AthleteOnboardingResponse(BaseModel):
    profileId: str
    user: AuthIdentityDTO
    profile: AthleteOnboardingProfile


# ============================================================================
# Portal-Aware Login, Refresh & Logout
# ============================================================================

class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)
    portal: PortalType = "athlete"


class RefreshResponse(BaseModel):
    user: AuthIdentityDTO
    csrfToken: str


class LogoutResponse(BaseModel):
    message: str = "Successfully logged out"


# ============================================================================
# Email Verification & Password Reset
# ============================================================================

class VerifyEmailRequest(BaseModel):
    token: str = Field(..., min_length=16, max_length=256)


class VerifyEmailResponse(BaseModel):
    message: str = "Email address verified successfully."


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ForgotPasswordResponse(BaseModel):
    message: str = "If an account with that email exists, password reset instructions have been sent."


class ResetPasswordRequest(BaseModel):
    token: str = Field(..., min_length=16, max_length=256)
    newPassword: str = Field(..., min_length=8, max_length=128)


class ResetPasswordResponse(BaseModel):
    message: str = "Password has been successfully reset. Please log in with your new password."


# ============================================================================
# Invite-Only Provisioning (ORGANIZER, UNI_ADMIN, SCOUT, ADMIN)
# ============================================================================

class CreateInvitationRequest(BaseModel):
    email: EmailStr
    role: InvitableRole
    universityId: Optional[str] = None
    expiresInHours: Optional[int] = Field(default=None, ge=1, le=720)

    @model_validator(mode="after")
    def validate_uni_admin_university(self):
        if self.role == "UNI_ADMIN" and not self.universityId:
            raise ValueError("universityId is required when inviting a UNI_ADMIN")
        return self


class InvitationResponse(BaseModel):
    id: str
    email: str
    role: InvitableRole
    universityId: Optional[str] = None
    expiresAt: str
    message: str = "Invitation created."


class InvitationPreviewResponse(BaseModel):
    email: str
    role: InvitableRole
    universityId: Optional[str] = None
    existingAccount: bool
    expiresAt: str


class AcceptInvitationRequest(BaseModel):
    token: str = Field(..., min_length=16, max_length=256)
    password: Optional[str] = Field(default=None, min_length=8, max_length=128)
    currentPassword: Optional[str] = Field(default=None, min_length=1, max_length=128)
    firstName: Optional[str] = Field(default=None, max_length=100)
    lastName: Optional[str] = Field(default=None, max_length=100)


class AcceptInvitationResponse(BaseModel):
    user: AuthIdentityDTO
    csrfToken: str
    mode: Literal["user_created", "role_appended"]
    passwordUnchanged: bool
