/**
 * Unified FNCTN Authentication Context (Single Auth Engine)
 *
 * - Hydrates once on mount via `GET /api/auth/me` (HttpOnly cookies; no client JWT parsing).
 * - Automatically stays in sync when `apiClient` performs a single-flight background refresh
 *   or when a session expires (`fnctn:session-expired`).
 * - Zero localStorage/sessionStorage token storage.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import { apiClient } from "../services/apiClient"
import {
  acceptInvitation,
  fetchCurrentSession,
  loginUser,
  logoutAllSessions,
  logoutUser,
  registerUser,
  submitAthleteOnboarding,
} from "../services/authService"
import { canUserAccessPortal, userHasAnyRole } from "../config/portals"
import type {
  AcceptInvitationRequest,
  AcceptInvitationResponse,
  AthleteOnboardingRequest,
  AthleteOnboardingResponse,
  AuthUser,
  CanonicalRole,
  LoginRequest,
  LoginResponse,
  PortalType,
  RegisterRequest,
  RegisterResponse,
} from "../types/api"

export type AuthStatus = "loading" | "authenticated" | "unauthenticated"

export interface AuthContextValue {
  user: AuthUser | null
  status: AuthStatus
  isAuthenticated: boolean
  isLoading: boolean
  login: (credentials: LoginRequest) => Promise<LoginResponse>
  register: (payload: RegisterRequest) => Promise<RegisterResponse>
  completeOnboarding: (payload: AthleteOnboardingRequest) => Promise<AthleteOnboardingResponse>
  acceptInvite: (payload: AcceptInvitationRequest) => Promise<AcceptInvitationResponse>
  logout: () => Promise<void>
  logoutAll: () => Promise<void>
  refreshUser: () => Promise<AuthUser | null>
  hasRole: (role: CanonicalRole) => boolean
  hasAnyRole: (roles: readonly CanonicalRole[]) => boolean
  canAccessPortal: (portalId: PortalType) => boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [status, setStatus] = useState<AuthStatus>("loading")

  const refreshUser = useCallback(async (): Promise<AuthUser | null> => {
    try {
      const session = await fetchCurrentSession()
      setUser(session.user)
      setStatus("authenticated")
      return session.user
    } catch {
      apiClient.clearSessionState()
      setUser(null)
      setStatus("unauthenticated")
      return null
    }
  }, [])

  // Hydrate once on app boot via GET /api/auth/me (cold-load expired access automatically
  // triggers single-flight POST /api/auth/refresh inside apiClient)
  useEffect(() => {
    let active = true
    fetchCurrentSession()
      .then((session) => {
        if (!active) return
        setUser(session.user)
        setStatus("authenticated")
      })
      .catch(() => {
        if (!active) return
        apiClient.clearSessionState()
        setUser(null)
        setStatus("unauthenticated")
      })

    return () => {
      active = false
    }
  }, [])

  // Keep AuthContext synchronized with apiClient background refreshes & session expirations
  useEffect(() => {
    apiClient.onSessionRefreshed((refreshedUser) => {
      setUser(refreshedUser)
      setStatus("authenticated")
    })

    function handleSessionExpired() {
      setUser(null)
      setStatus("unauthenticated")
    }

    window.addEventListener("fnctn:session-expired", handleSessionExpired)
    return () => {
      apiClient.onSessionRefreshed(null)
      window.removeEventListener("fnctn:session-expired", handleSessionExpired)
    }
  }, [])

  const login = useCallback(async (credentials: LoginRequest): Promise<LoginResponse> => {
    const res = await loginUser(credentials)
    setUser(res.user)
    setStatus("authenticated")
    return res
  }, [])

  const register = useCallback(async (payload: RegisterRequest): Promise<RegisterResponse> => {
    const res = await registerUser(payload)
    setUser(res.user)
    setStatus("authenticated")
    return res
  }, [])

  const completeOnboarding = useCallback(
    async (payload: AthleteOnboardingRequest): Promise<AthleteOnboardingResponse> => {
      const res = await submitAthleteOnboarding(payload)
      setUser(res.user)
      setStatus("authenticated")
      return res
    },
    [],
  )

  const acceptInvite = useCallback(
    async (payload: AcceptInvitationRequest): Promise<AcceptInvitationResponse> => {
      const res = await acceptInvitation(payload)
      setUser(res.user)
      setStatus("authenticated")
      return res
    },
    [],
  )

  const logout = useCallback(async () => {
    try {
      await logoutUser()
    } finally {
      setUser(null)
      setStatus("unauthenticated")
    }
  }, [])

  const logoutAll = useCallback(async () => {
    try {
      await logoutAllSessions()
    } finally {
      setUser(null)
      setStatus("unauthenticated")
    }
  }, [])

  const hasRole = useCallback(
    (role: CanonicalRole) => userHasAnyRole(user, [role]),
    [user],
  )

  const hasAnyRole = useCallback(
    (roles: readonly CanonicalRole[]) => userHasAnyRole(user, roles),
    [user],
  )

  const canAccessPortal = useCallback(
    (portalId: PortalType) => canUserAccessPortal(user, portalId),
    [user],
  )

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      status,
      isAuthenticated: status === "authenticated" && user !== null,
      isLoading: status === "loading",
      login,
      register,
      completeOnboarding,
      acceptInvite,
      logout,
      logoutAll,
      refreshUser,
      hasRole,
      hasAnyRole,
      canAccessPortal,
    }),
    [
      user,
      status,
      login,
      register,
      completeOnboarding,
      acceptInvite,
      logout,
      logoutAll,
      refreshUser,
      hasRole,
      hasAnyRole,
      canAccessPortal,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error("useAuth must be used inside an <AuthProvider>")
  }
  return ctx
}
