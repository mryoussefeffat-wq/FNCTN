/**
 * Authentication & Athlete Onboarding Service
 * Endpoints:
 * - POST /api/auth/register (Step 1 credentials)
 * - POST /api/athlete/onboarding (Step 2 questionnaire)
 * - POST /api/auth/login
 * - GET  /api/auth/me (Tier B - 2 min cache)
 * - POST /api/auth/forgot-password
 * - POST /api/auth/reset-password
 * - POST /api/auth/logout
 */

import { apiClient, TOKEN_STORAGE_KEY, USER_STORAGE_KEY, ApiError } from "./apiClient"
import { cacheManager } from "./cacheManager"

export const TEMP_TOKEN_STORAGE_KEY = "fnctn_temp_token"
export const PENDING_USER_STORAGE_KEY = "fnctn_pending_user"
import type {
  AuthUser,
  LoginRequest,
  LoginResponse,
  RegisterRequest,
  RegisterResponse,
  CheckEmailResponse,
  AthleteOnboardingRequest,
  AthleteOnboardingResponse,
  ForgotPasswordRequest,
  ForgotPasswordResponse,
  ResetPasswordRequest,
  ResetPasswordResponse,
} from "../types/api"

function generateSafeId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }
  return "f47ac10b-58cc-4372-a567-" + Date.now().toString(16).padStart(12, "0")
}

export async function checkEmailAvailability(
  email: string,
): Promise<CheckEmailResponse> {
  const cleanEmail = email.trim().toLowerCase()
  return apiClient.get<CheckEmailResponse>(
    `/auth/check-email?email=${encodeURIComponent(cleanEmail)}`,
    {
      skipAuth: true,
      cacheTier: "TIER_A",
      mockFallback: () => {
        const knownEmails = [
          "omar.hassan@eng.cu.edu.eg",
          "omar.hassan@university.edu.eg",
          "omar.hassan@test.cu.edu.eg",
        ]
        const exists = knownEmails.includes(cleanEmail)
        return {
          email: cleanEmail,
          exists,
          available: !exists,
        }
      },
    },
  )
}

export async function registerUser(payload: RegisterRequest): Promise<RegisterResponse> {
  const cleanEmail = payload.email.trim().toLowerCase()
  const response = await apiClient.post<RegisterResponse>(
    "/auth/register",
    {
      email: cleanEmail,
      password: payload.password,
      fullName: payload.fullName,
      role: payload.role || "participant",
    },
    {
      skipAuth: true,
      mockFallback: () => {
        const knownEmails = [
          "omar.hassan@eng.cu.edu.eg",
          "omar.hassan@university.edu.eg",
          "omar.hassan@test.cu.edu.eg",
        ]
        if (knownEmails.includes(cleanEmail)) {
          throw new ApiError({
            status: 400,
            detail: "Email already registered. Please log in.",
          })
        }
        const tempToken = `mock-temp-${Date.now()}`
        apiClient.setStoredToken(tempToken)
        return {
          userId: generateSafeId(),
          email: cleanEmail,
          tempToken,
          nextStep: "onboarding",
        }
      },
    },
  )
  if (response.tempToken) {
    apiClient.setStoredToken(response.tempToken)
    try {
      localStorage.setItem(TEMP_TOKEN_STORAGE_KEY, response.tempToken)
      localStorage.setItem(
        PENDING_USER_STORAGE_KEY,
        JSON.stringify({ userId: response.userId, email: response.email }),
      )
    } catch {
      // ignore storage errors
    }
  }
  return response
}

export async function submitAthleteOnboarding(
  payload: AthleteOnboardingRequest,
  tokenOverride?: string,
  userIdOverride?: string,
): Promise<AthleteOnboardingResponse> {
  let pendingUser: { userId?: string; email?: string } = {}
  try {
    const raw = localStorage.getItem(PENDING_USER_STORAGE_KEY)
    if (raw) pendingUser = JSON.parse(raw)
  } catch {
    // ignore json error
  }

  const token =
    tokenOverride ||
    apiClient.getStoredToken() ||
    localStorage.getItem(TEMP_TOKEN_STORAGE_KEY) ||
    undefined
  const effectiveUserId = userIdOverride || pendingUser.userId

  if (token) {
    apiClient.setStoredToken(token)
  }

  const customHeaders: Record<string, string> = {}
  if (token) {
    customHeaders.Authorization = `Bearer ${token}`
  }
  if (effectiveUserId) {
    customHeaders["X-User-Id"] = effectiveUserId
  }

  const response = await apiClient.post<AthleteOnboardingResponse>("/auth/onboarding", payload, {
    headers: customHeaders,
    mockFallback: () => {
      const accessToken = `mock-access-${Date.now()}`
      const refreshToken = `mock-refresh-${Date.now()}`
      apiClient.setStoredToken(accessToken)

      const profile = {
        firstName: payload.firstName,
        lastName: payload.lastName,
        email: payload.phoneNumber || "athlete@fnctn.eg",
        phoneNumber: payload.phoneNumber,
        gender: payload.gender,
        age: payload.age,
        sports: payload.sports,
        university: payload.university,
        bio: payload.bio,
      }

      const user: AuthUser = {
        id: effectiveUserId && effectiveUserId.length > 20 ? effectiveUserId : generateSafeId(),
        email: profile.email,
        fullName: `${payload.firstName} ${payload.lastName}`,
        role: "participant",
        isOnboardingComplete: true,
      }

      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user))

      return {
        profileId: user.id,
        accessToken,
        refreshToken,
        profile,
      }
    },
  })

  if (response.accessToken) {
    apiClient.setStoredToken(response.accessToken)
    cacheManager.clear()
    const user: AuthUser = {
      id: response.profileId,
      email: response.profile.email,
      fullName: `${response.profile.firstName} ${response.profile.lastName}`.trim(),
      role: "participant",
      isOnboardingComplete: true,
    }
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user))
    try {
      localStorage.removeItem(TEMP_TOKEN_STORAGE_KEY)
      localStorage.removeItem(PENDING_USER_STORAGE_KEY)
    } catch {
      // ignore storage errors
    }
  }

  return response
}

export async function loginUser(payload: LoginRequest): Promise<LoginResponse> {
  const cleanEmail = payload.email.trim().toLowerCase()
  const response = await apiClient.post<LoginResponse>(
    "/auth/login",
    { email: cleanEmail, password: payload.password },
    {
      skipAuth: true,
      mockFallback: () => {
        const token = `mock-jwt-token-${Date.now()}`
        let role: AuthUser["role"] = "participant"
        if (cleanEmail.includes("organizer") || cleanEmail.includes("director")) {
          role = "organizer"
        } else if (cleanEmail.includes("dean") || cleanEmail.includes("uni")) {
          role = "university"
        } else if (cleanEmail.includes("scout")) {
          role = "scout"
        } else if (cleanEmail.includes("admin")) {
          role = "admin"
        }

        const user: AuthUser = {
          id: generateSafeId(),
          email: cleanEmail,
          fullName: cleanEmail.split("@")[0].replace(".", " ").toUpperCase(),
          role,
          isOnboardingComplete: true,
        }

        return {
          accessToken: token,
          refreshToken: `refresh-${Date.now()}`,
          user,
        }
      },
    },
  )

  if (response.accessToken) {
    apiClient.setStoredToken(response.accessToken)
    cacheManager.clear()
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(response.user))
  }

  return response
}

export async function getCurrentUser(): Promise<AuthUser> {
  return apiClient.get<AuthUser>("/auth/me", {
    cacheTier: "TIER_B",
    cacheTags: ["auth", "me"],
    mockFallback: () => {
      const stored = localStorage.getItem(USER_STORAGE_KEY)
      if (stored) {
        try {
          return JSON.parse(stored) as AuthUser
        } catch {
          // ignore
        }
      }
      throw new Error("No active session")
    },
  })
}

export async function forgotPassword(
  payload: ForgotPasswordRequest,
): Promise<ForgotPasswordResponse> {
  return apiClient.post<ForgotPasswordResponse>("/auth/forgot-password", payload, {
    skipAuth: true,
    mockFallback: {
      success: true,
      message: "If an account exists, a password reset link has been dispatched to your email.",
    },
  })
}

export async function resetPassword(
  payload: ResetPasswordRequest,
): Promise<ResetPasswordResponse> {
  return apiClient.post<ResetPasswordResponse>("/auth/reset-password", payload, {
    skipAuth: true,
    mockFallback: {
      success: true,
      message: "Password successfully updated. You may now log in with your new credentials.",
    },
  })
}

export async function logoutUser(): Promise<void> {
  try {
    await apiClient.post("/auth/logout", {}, { skipAuth: true })
  } catch {
    // Proceed with client side cleanup regardless of server response
  } finally {
    apiClient.removeStoredToken()
    cacheManager.clear()
  }
}
