/**
 * Authentication service for FNCTN Frontend.
 * Delegates to centralized authService and apiClient with backward compatibility.
 */

import { registerUser, checkEmailAvailability } from "./authService"
import { apiClient } from "./apiClient"

export { checkEmailAvailability }

export interface AthleteSignUpPayload {
  email: string
  password: string
  firstName?: string
  familyName?: string
}

export interface SignUpResponse {
  id: string
  email: string
  full_name: string
  role: string
  created_at: string
  tempToken?: string
}

export async function registerAthlete(
  data: AthleteSignUpPayload,
): Promise<SignUpResponse> {
  const result = await registerUser({
    email: data.email,
    password: data.password,
  })

  if (result.tempToken) {
    apiClient.setStoredToken(result.tempToken)
  }

  const fullName = data.firstName && data.familyName
    ? `${data.firstName.trim()} ${data.familyName.trim()}`
    : result.email.split("@")[0]

  return {
    id: result.userId,
    email: result.email,
    full_name: fullName,
    role: "participant",
    created_at: new Date().toISOString(),
    tempToken: result.tempToken,
  }
}
