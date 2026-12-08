/**
 * FNCTN Custom useAuth Hook
 * Manages user session state, JWT tokens, login, registration, onboarding, and signout.
 * Adheres to React-Vite best practices and FNCTN API specifications.
 */

import { useState, useEffect, useCallback } from "react"
import {
  loginUser,
  registerUser,
  submitAthleteOnboarding,
  getCurrentUser,
  logoutUser,
} from "../services/authService"
import { apiClient, USER_STORAGE_KEY } from "../services/apiClient"
import { cacheManager } from "../services/cacheManager"
import type {
  AuthUser,
  LoginRequest,
  LoginResponse,
  RegisterRequest,
  RegisterResponse,
  AthleteOnboardingRequest,
  AthleteOnboardingResponse,
  ApiProblemDetails,
} from "../types/api"

export interface UseAuthReturn {
  user: AuthUser | null
  token: string | null
  isAuthenticated: boolean
  isLoading: boolean
  error: string | null
  login: (credentials: LoginRequest) => Promise<LoginResponse>
  register: (credentials: RegisterRequest) => Promise<RegisterResponse>
  submitOnboarding: (
    data: AthleteOnboardingRequest,
  ) => Promise<AthleteOnboardingResponse>
  logout: () => Promise<void>
  clearError: () => void
}

export function useAuth(): UseAuthReturn {
  const [token, setToken] = useState<string | null>(() => apiClient.getStoredToken())
  const [user, setUser] = useState<AuthUser | null>(() => {
    try {
      const stored = localStorage.getItem(USER_STORAGE_KEY)
      return stored ? (JSON.parse(stored) as AuthUser) : null
    } catch {
      return null
    }
  })
  const [isLoading, setIsLoading] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)

  // Verify and rehydrate session on mount if token is stored
  useEffect(() => {
    let isMounted = true
    const storedToken = apiClient.getStoredToken()

    if (storedToken) {
      getCurrentUser()
        .then((fetchedUser) => {
          if (isMounted && fetchedUser) {
            setUser(fetchedUser)
            localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(fetchedUser))
          }
        })
        .catch(() => {
          // Token expired or invalid
          if (isMounted) {
            apiClient.removeStoredToken()
            setToken(null)
            setUser(null)
          }
        })
    }

    return () => {
      isMounted = false
    }
  }, [])

  const clearError = useCallback(() => {
    setError(null)
  }, [])

  const login = useCallback(async (credentials: LoginRequest): Promise<LoginResponse> => {
    setIsLoading(true)
    setError(null)
    try {
      const response = await loginUser(credentials)
      if (response.accessToken) {
        apiClient.setStoredToken(response.accessToken)
        cacheManager.clear()
        setToken(response.accessToken)
        setUser(response.user)
      }
      return response
    } catch (err: unknown) {
      const problem = err as ApiProblemDetails
      const msg = problem?.detail || "Invalid email or password. Please try again."
      setError(msg)
      throw new Error(msg)
    } finally {
      setIsLoading(false)
    }
  }, [])

  const register = useCallback(
    async (credentials: RegisterRequest): Promise<RegisterResponse> => {
      setIsLoading(true)
      setError(null)
      try {
        const response = await registerUser(credentials)
        if (response.tempToken) {
          apiClient.setStoredToken(response.tempToken)
          setToken(response.tempToken)
        }
        return response
      } catch (err: unknown) {
        const problem = err as ApiProblemDetails
        const msg = problem?.detail || (err instanceof Error ? err.message : "Registration failed. Please try again.")
        setError(msg)
        throw new Error(msg)
      } finally {
        setIsLoading(false)
      }
    },
    [],
  )

  const submitOnboarding = useCallback(
    async (
      payload: AthleteOnboardingRequest,
    ): Promise<AthleteOnboardingResponse> => {
      setIsLoading(true)
      setError(null)
      try {
        const response = await submitAthleteOnboarding(payload)
        if (response.accessToken) {
          apiClient.setStoredToken(response.accessToken)
          cacheManager.clear()
          setToken(response.accessToken)
          const newUser: AuthUser = {
            id: response.profileId,
            email: response.profile.email,
            fullName: `${response.profile.firstName} ${response.profile.lastName}`.trim(),
            role: "participant",
            isOnboardingComplete: true,
          }
          setUser(newUser)
          localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(newUser))
        }
        return response
      } catch (err: unknown) {
        const problem = err as ApiProblemDetails
        const msg = problem?.detail || "Failed to submit onboarding profile."
        setError(msg)
        throw new Error(msg)
      } finally {
        setIsLoading(false)
      }
    },
    [],
  )

  const logout = useCallback(async () => {
    setIsLoading(true)
    try {
      await logoutUser()
    } finally {
      apiClient.removeStoredToken()
      setToken(null)
      setUser(null)
      setError(null)
      setIsLoading(false)
    }
  }, [])

  return {
    user,
    token,
    isAuthenticated: Boolean(token && user),
    isLoading,
    error,
    login,
    register,
    submitOnboarding,
    logout,
    clearError,
  }
}
