/**
 * FNCTN Centralized Cookie-Based API Client
 *
 * - Zero web-storage token handling (relies strictly on HttpOnly session cookies).
 * - Sends `credentials: "include"` on every request.
 * - Attaches `X-Requested-With: XMLHttpRequest` + latest `X-CSRF-Token` on mutations.
 * - Coordinates concurrent `401` responses via a single-flight refresh promise lock so
 *   expired-token bursts trigger exactly ONE `POST /api/auth/refresh` call and never
 *   trip backend refresh-token reuse detection.
 * - Rebuilds request headers on retry so replayed mutations always use the freshly
 *   rotated CSRF token rather than stale headers from the initial failed attempt.
 */

import { CACHE_TIERS, cacheManager } from "./cacheManager"
import type { ApiProblemDetails, AuthUser } from "../types/api"

const CSRF_COOKIE_NAME = "fnctn_csrf"
const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"])

const NO_REFRESH_RETRY_PATHS = new Set([
  "/auth/login",
  "/auth/register",
  "/auth/refresh",
  "/auth/logout",
  "/auth/invitations/accept",
  "/auth/reset-password",
  "/auth/verify-email",
])

export class ApiError extends Error {
  public status: number
  public code?: string
  public errors?: Record<string, string[]>
  public detail: string

  constructor(problem: ApiProblemDetails) {
    super(problem.detail)
    this.name = "ApiError"
    this.status = problem.status || 500
    this.code = problem.code
    this.errors = problem.errors as unknown as Record<string, string[]> | undefined
    this.detail = problem.detail
    Object.setPrototypeOf(this, ApiError.prototype)
  }
}

export interface RequestOptions extends RequestInit {
  cacheTier?: keyof typeof CACHE_TIERS
  cacheTags?: string[]
  bypassCache?: boolean
  timeoutMs?: number
  skipAuth?: boolean
  skipRefreshRetry?: boolean
  mockFallback?: unknown
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined" || !document.cookie) return null
  const prefix = `${encodeURIComponent(name)}=`
  for (const part of document.cookie.split(";")) {
    const trimmed = part.trim()
    if (trimmed.startsWith(prefix)) {
      try {
        return decodeURIComponent(trimmed.slice(prefix.length))
      } catch {
        return trimmed.slice(prefix.length)
      }
    }
  }
  return null
}

class ApiClient {
  private baseUrl: string
  private csrfToken: string | null = null
  private activeUserId: string | null = null
  private refreshPromise: Promise<boolean> | null = null
  private sessionRefreshedListener: ((user: AuthUser) => void) | null = null

  constructor() {
    this.baseUrl = (import.meta.env.VITE_API_URL || "http://localhost:8000/api").replace(/\/$/, "")
  }

  public getBaseUrl(): string {
    return this.baseUrl
  }

  public setCsrfToken(token: string | null): void {
    this.csrfToken = token && token.trim() ? token.trim() : null
  }

  public getCsrfToken(): string | null {
    // Prefer latest in-memory CSRF token (required for cross-origin setups where
    // document.cookie cannot read the API domain cookie), falling back to cookie.
    return this.csrfToken || readCookie(CSRF_COOKIE_NAME)
  }

  public setActiveUserId(userId: string | null): void {
    if (this.activeUserId !== userId) {
      this.activeUserId = userId
      cacheManager.clear()
    }
  }

  public clearSessionState(): void {
    this.csrfToken = null
    this.activeUserId = null
    cacheManager.clear()
  }

  public onSessionRefreshed(listener: ((user: AuthUser) => void) | null): void {
    this.sessionRefreshedListener = listener
  }

  /**
   * Single-flight refresh lock: concurrent 401 responses share one POST /api/auth/refresh call.
   * Uses `X-Requested-With: XMLHttpRequest` + latest CSRF token (when available) so cold-load
   * expired-access refreshes never deadlock on CSRF even across origins.
   */
  public triggerSingleFlightRefresh(): Promise<boolean> {
    if (this.refreshPromise) {
      return this.refreshPromise
    }

    const runRefresh = async (): Promise<boolean> => {
      try {
        const headers: Record<string, string> = {
          Accept: "application/json",
          "X-Requested-With": "XMLHttpRequest",
        }
        const csrf = this.getCsrfToken()
        if (csrf) {
          headers["X-CSRF-Token"] = csrf
        }

        const res = await fetch(`${this.baseUrl}/auth/refresh`, {
          method: "POST",
          credentials: "include",
          headers,
        })

        if (!res.ok) {
          this.clearSessionState()
          window.dispatchEvent(new CustomEvent("fnctn:session-expired"))
          return false
        }

        const data = (await res.json()) as { user?: AuthUser; csrfToken?: string }
        if (data?.csrfToken) {
          this.setCsrfToken(data.csrfToken)
        }
        if (data?.user?.id) {
          this.activeUserId = data.user.id
          this.sessionRefreshedListener?.(data.user)
        }
        return true
      } catch {
        return false
      } finally {
        this.refreshPromise = null
      }
    }

    this.refreshPromise = runRefresh()
    return this.refreshPromise
  }

  private buildHeaders(
    method: string,
    body: BodyInit | null | undefined,
    customHeaders: HeadersInit | undefined,
  ): Record<string, string> {
    const normalizedCustom: Record<string, string> = {}
    if (customHeaders) {
      if (customHeaders instanceof Headers) {
        customHeaders.forEach((value, key) => {
          normalizedCustom[key] = value
        })
      } else if (Array.isArray(customHeaders)) {
        for (const [key, value] of customHeaders) {
          normalizedCustom[key] = value
        }
      } else {
        Object.assign(normalizedCustom, customHeaders)
      }
    }

    const headers: Record<string, string> = {
      Accept: "application/json",
      ...normalizedCustom,
    }

    const isFormData = body instanceof FormData
    if (!isFormData && body && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json"
    }

    // Always rebuild CSRF & X-Requested-With headers dynamically from latest state
    if (STATE_CHANGING_METHODS.has(method)) {
      headers["X-Requested-With"] = "XMLHttpRequest"
      const latestCsrf = this.getCsrfToken()
      if (latestCsrf) {
        headers["X-CSRF-Token"] = latestCsrf
      } else {
        delete headers["X-CSRF-Token"]
      }
    }

    return headers
  }

  public async request<T>(
    path: string,
    options: RequestOptions = {},
    _hasRetried = false,
  ): Promise<T> {
    const {
      cacheTier = "TIER_A",
      cacheTags = [],
      bypassCache = false,
      timeoutMs = 10000,
      skipAuth = false,
      skipRefreshRetry = false,
      mockFallback,
      headers: customHeaders,
      ...fetchOptions
    } = options

    const cleanPath = path.startsWith("/") ? path : `/${path}`
    const fullUrl = `${this.baseUrl}${cleanPath}`
    const method = (fetchOptions.method || "GET").toUpperCase()
    const isGet = method === "GET"
    const cacheKey = this.activeUserId ? `${fullUrl}#u:${this.activeUserId}` : fullUrl

    // 1. Check in-memory cache for GET requests
    const cacheTtl = CACHE_TIERS[cacheTier]
    if (isGet && cacheTtl > 0 && !bypassCache) {
      const cached = cacheManager.get<T>(cacheKey)
      if (cached !== null) {
        return cached
      }
    }

    // 2. Build fresh headers for this attempt (ensures retries attach rotated CSRF token)
    const headers = this.buildHeaders(method, fetchOptions.body, customHeaders)

    try {
      const timeoutController = new AbortController()
      const timeoutId = setTimeout(() => timeoutController.abort(), timeoutMs)

      const response = await fetch(fullUrl, {
        ...fetchOptions,
        method,
        credentials: "include",
        headers,
        signal: fetchOptions.signal || timeoutController.signal,
      }).finally(() => clearTimeout(timeoutId))

      // 3. Single-flight refresh + replay on 401
      const pathWithoutQuery = cleanPath.split("?")[0].replace(/\/$/, "")
      const canAttemptRefresh =
        response.status === 401 &&
        !skipAuth &&
        !skipRefreshRetry &&
        !_hasRetried &&
        !NO_REFRESH_RETRY_PATHS.has(pathWithoutQuery)

      if (canAttemptRefresh) {
        const refreshed = await this.triggerSingleFlightRefresh()
        if (refreshed) {
          return this.request<T>(path, options, true)
        }
      }

      if (!response.ok) {
        let problem: ApiProblemDetails
        try {
          const jsonError = await response.json()
          problem = {
            detail:
              jsonError.detail ||
              jsonError.message ||
              `Request failed with status ${response.status}`,
            code: jsonError.code,
            errors: jsonError.errors,
            status: response.status,
          }
        } catch {
          problem = {
            detail: `Request failed with status ${response.status}: ${response.statusText}`,
            status: response.status,
          }
        }
        throw new ApiError(problem)
      }

      if (response.status === 204) {
        return {} as T
      }

      const result = (await response.json()) as T

      if (isGet && cacheTtl > 0) {
        cacheManager.set(cacheKey, result, cacheTtl, cacheTags)
      }

      return result
    } catch (err: unknown) {
      // Never swallow real HTTP server rejections with mockFallback
      if (err instanceof ApiError || (err && typeof err === "object" && "status" in err)) {
        throw err
      }

      if (mockFallback !== undefined) {
        console.warn(`[FNCTN API] Connection to ${fullUrl} unavailable. Using mock fallback.`, err)
        return (typeof mockFallback === "function" ? mockFallback() : mockFallback) as T
      }
      throw err
    }
  }

  public get<T>(path: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, { ...options, method: "GET" })
  }

  public post<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    const isFormData = body instanceof FormData
    return this.request<T>(path, {
      ...options,
      method: "POST",
      body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    })
  }

  public put<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    const isFormData = body instanceof FormData
    return this.request<T>(path, {
      ...options,
      method: "PUT",
      body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    })
  }

  public patch<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    const isFormData = body instanceof FormData
    return this.request<T>(path, {
      ...options,
      method: "PATCH",
      body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    })
  }

  public delete<T>(path: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, { ...options, method: "DELETE" })
  }
}

export const apiClient = new ApiClient()
