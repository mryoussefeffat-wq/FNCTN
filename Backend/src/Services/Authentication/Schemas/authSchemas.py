"""Pydantic schemas for Authentication and Athlete Onboarding."""

from typing import List, Optional, Literal
from pydantic import BaseModel, EmailStr, Field


UserRole = Literal["participant", "organizer", "university", "scout", "admin"]


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8, description="Password (minimum 8 characters)")
    fullName: Optional[str] = None
    role: Optional[UserRole] = "participant"


class RegisterResponse(BaseModel):
    userId: str
    email: str
    tempToken: str
    nextStep: Literal["onboarding"] = "onboarding"


class CheckEmailResponse(BaseModel):
    email: str
    exists: bool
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
    accessToken: str
    refreshToken: str
    profile: AthleteOnboardingProfile


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=6)


class AuthUser(BaseModel):
    id: str
    email: str
    fullName: str
    role: UserRole = "participant"
    universityId: Optional[str] = None
    isOnboardingComplete: bool = True
    avatarUrl: Optional[str] = None


class LoginResponse(BaseModel):
    accessToken: str
    refreshToken: str
    user: AuthUser


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ForgotPasswordResponse(BaseModel):
    message: str = "If an account with that email exists, reset instructions have been sent."


class ResetPasswordRequest(BaseModel):
    token: str
    newPassword: str = Field(..., min_length=8)


class ResetPasswordResponse(BaseModel):
    message: str = "Password has been successfully reset."


class LogoutResponse(BaseModel):
    message: str = "Successfully logged out"


# Backward compatibility aliases
class SignUpRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8)
    full_name: Optional[str] = "Athlete"
    role: Optional[str] = "participant"
    university_id: Optional[str] = None


class SignUpResponse(BaseModel):
    id: str
    email: str
    full_name: str
    role: str
    university_id: Optional[str] = None
