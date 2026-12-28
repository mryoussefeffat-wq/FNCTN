/**
 * Cookie-Based Authentication, Invitations & Athlete Onboarding Service
 * Zero localStorage/sessionStorage token persistence.
 */

import { apiClient } from "./apiClient"
import { cacheManager } from "./cacheManager"
import type {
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
  LoginResponse,
  RefreshResponse,
  RegisterRequest,
  RegisterResponse,
  ResetPasswordRequest,
  ResetPasswordResponse,
  VerifyEmailRequest,
  VerifyEmailResponse,
} from "../types/api"

export async function checkEmailAvailability(
  email: string,
): Promise<CheckEmailResponse> {
  const cleanEmail = email.trim().toLowerCase()
  const res = await apiClient.get<CheckEmailResponse>(
    `/auth/check-email?email=${encodeURIComponent(cleanEmail)}`,
    {
      skipAuth: true,
      skipRefreshRetry: true,
      cacheTier: "TIER_A",
    },
  )
  return {
    ...res,
    exists: !res.available,
  }
}

export async function registerUser(payload: RegisterRequest): Promise<RegisterResponse> {
  const cleanEmail = payload.email.trim().toLowerCase()
  const response = await apiClient.post<RegisterResponse>(
    "/auth/register",
    {
      email: cleanEmail,
      password: payload.password,
      firstName: payload.firstName || "",
      lastName: payload.lastName || "",
      fullName: payload.fullName,
    },
    {
      skipAuth: true,
      skipRefreshRetry: true,
    },
  )
  apiClient.setCsrfToken(response.csrfToken)
  apiClient.setActiveUserId(response.user.id)
  cacheManager.clear()
  return response
}

export async function submitAthleteOnboarding(
  payload: AthleteOnboardingRequest,
): Promise<AthleteOnboardingResponse> {
  const response = await apiClient.post<AthleteOnboardingResponse>(
    "/auth/onboarding",
    payload,
  )
  apiClient.setActiveUserId(response.user.id)
  cacheManager.invalidate(["athlete", "profile", "dashboard"])
  return response
}

export async function loginUser(payload: LoginRequest): Promise<LoginResponse> {
  const cleanEmail = payload.email.trim().toLowerCase()
  const response = await apiClient.post<LoginResponse>(
    "/auth/login",
    {
      email: cleanEmail,
      password: payload.password,
      portal: payload.portal,
    },
    {
      skipAuth: true,
      skipRefreshRetry: true,
    },
  )
  apiClient.setCsrfToken(response.csrfToken)
  apiClient.setActiveUserId(response.user.id)
  cacheManager.clear()
  return response
}

export async function fetchCurrentSession(): Promise<AuthSessionResponse> {
  const response = await apiClient.get<AuthSessionResponse>("/auth/me", {
    bypassCache: true,
  })
  if (response.csrfToken) {
    apiClient.setCsrfToken(response.csrfToken)
  }
  apiClient.setActiveUserId(response.user.id)
  return response
}

export async function refreshAuthSession(): Promise<RefreshResponse> {
  const response = await apiClient.post<RefreshResponse>(
    "/auth/refresh",
    undefined,
    {
      skipRefreshRetry: true,
    },
  )
  apiClient.setCsrfToken(response.csrfToken)
  apiClient.setActiveUserId(response.user.id)
  return response
}

export async function logoutUser(): Promise<void> {
  try {
    await apiClient.post("/auth/logout", undefined, {
      skipRefreshRetry: true,
    })
  } catch {
    // Always clear client memory state even if network call fails
  } finally {
    apiClient.clearSessionState()
  }
}

export async function logoutAllSessions(): Promise<void> {
  try {
    await apiClient.post("/auth/logout-all", undefined, {
      skipRefreshRetry: true,
    })
  } finally {
    apiClient.clearSessionState()
  }
}

export async function verifyEmail(
  payload: VerifyEmailRequest,
): Promise<VerifyEmailResponse> {
  return apiClient.post<VerifyEmailResponse>("/auth/verify-email", payload, {
    skipAuth: true,
    skipRefreshRetry: true,
  })
}

export async function forgotPassword(
  payload: ForgotPasswordRequest,
): Promise<ForgotPasswordResponse> {
  return apiClient.post<ForgotPasswordResponse>("/auth/forgot-password", payload, {
    skipAuth: true,
    skipRefreshRetry: true,
  })
}

export async function resetPassword(
  payload: ResetPasswordRequest,
): Promise<ResetPasswordResponse> {
  const res = await apiClient.post<ResetPasswordResponse>("/auth/reset-password", payload, {
    skipAuth: true,
    skipRefreshRetry: true,
  })
  apiClient.clearSessionState()
  return res
}

export async function previewInvitation(
  token: string,
): Promise<InvitationPreviewResponse> {
  return apiClient.get<InvitationPreviewResponse>(
    `/auth/invitations/preview?token=${encodeURIComponent(token)}`,
    {
      skipAuth: true,
      skipRefreshRetry: true,
      bypassCache: true,
    },
  )
}

export async function acceptInvitation(
  payload: AcceptInvitationRequest,
): Promise<AcceptInvitationResponse> {
  const response = await apiClient.post<AcceptInvitationResponse>(
    "/auth/invitations/accept",
    payload,
    {
      skipAuth: true,
      skipRefreshRetry: true,
    },
  )
  apiClient.setCsrfToken(response.csrfToken)
  apiClient.setActiveUserId(response.user.id)
  cacheManager.clear()
  return response
}

export async function createInvitation(
  payload: CreateInvitationRequest,
): Promise<InvitationResponse> {
  return apiClient.post<InvitationResponse>("/auth/invitations", payload)
}
