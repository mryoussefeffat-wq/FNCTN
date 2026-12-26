/**
 * FNCTN Centralized API Client
 * Handles authenticated requests, error formatting, caching integration, and mock fallbacks.
 */

import { CACHE_TIERS, cacheManager } from "./cacheManager"
import type { ApiProblemDetails } from "../types/api"

export const TOKEN_STORAGE_KEY = "fnctn_auth_token"
export const USER_STORAGE_KEY = "fnctn_auth_user"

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
    this.errors = problem.errors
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
  mockFallback?: unknown
}

class ApiClient {
  private baseUrl: string

  constructor() {
    this.baseUrl = (import.meta.env.VITE_API_URL || "http://localhost:8000/api").replace(/\/$/, "")
  }

  public getStoredToken(): string | null {
    try {
      return localStorage.getItem(TOKEN_STORAGE_KEY)
    } catch {
      return null
    }
  }

  public setStoredToken(token: string): void {
    try {
      localStorage.setItem(TOKEN_STORAGE_KEY, token)
      cacheManager.clear()
    } catch {
      // storage restricted
    }
  }

  public removeStoredToken(): void {
    try {
      localStorage.removeItem(TOKEN_STORAGE_KEY)
      localStorage.removeItem(USER_STORAGE_KEY)
      cacheManager.clear()
    } catch {
      // storage restricted
    }
  }

  /**
   * Main request runner.
   */
  public async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const {
      cacheTier = "TIER_A",
      cacheTags = [],
      bypassCache = false,
      timeoutMs = 10000,
      skipAuth = false,
      mockFallback,
      headers: customHeaders = {},
      ...fetchOptions
    } = options

    const cleanPath = path.startsWith("/") ? path : `/${path}`
    const fullUrl = `${this.baseUrl}${cleanPath}`
    const isGet = (fetchOptions.method || "GET").toUpperCase() === "GET"
    const token = !skipAuth ? this.getStoredToken() : null
    const cacheKey = token ? `${fullUrl}#t:${token.slice(-16)}` : fullUrl

    // 1. Check Cache for GET requests
    const cacheTtl = CACHE_TIERS[cacheTier]
    if (isGet && cacheTtl > 0 && !bypassCache) {
      const cached = cacheManager.get<T>(cacheKey)
      if (cached !== null) {
        return cached
      }
    }

    // 2. Prepare Headers
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...(customHeaders as Record<string, string>),
    }

    // JSON body check
    const isFormData = fetchOptions.body instanceof FormData
    if (!isFormData && fetchOptions.body && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json"
    }

    // Auth Token Injection
    if (!skipAuth && !headers.Authorization && token) {
      headers.Authorization = `Bearer ${token}`
    }

    try {
      const timeoutController = new AbortController()
      const timeoutId = setTimeout(() => timeoutController.abort(), timeoutMs)

      const response = await fetch(fullUrl, {
        ...fetchOptions,
        headers,
        signal: fetchOptions.signal || timeoutController.signal,
      }).finally(() => clearTimeout(timeoutId))

      // Handle 401 Unauthorized
      if (response.status === 401 && !skipAuth) {
        this.removeStoredToken()
        window.dispatchEvent(new CustomEvent("fnctn:unauthorized"))
      }

      if (!response.ok) {
        let problem: ApiProblemDetails
        try {
          const jsonError = await response.json()
          problem = {
            detail: jsonError.detail || jsonError.message || `Request failed with status ${response.status}`,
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

      // 204 No Content
      if (response.status === 204) {
        return {} as T
      }

      const result = (await response.json()) as T

      // Cache successful GET results
      if (isGet && cacheTtl > 0) {
        cacheManager.set(cacheKey, result, cacheTtl, cacheTags)
      }

      return result
    } catch (err: unknown) {
      // If error is an HTTP response error from the server (e.g. 400, 401, 403, 409, 500),
      // DO NOT swallow with mockFallback! It is a real server rejection, not an offline connection failure.
      if (err instanceof ApiError || (err && typeof err === "object" && "status" in err)) {
        throw err
      }

      // Connection failure / offline graceful fallback if mock data provided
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
      body: isFormData ? body : JSON.stringify(body),
    })
  }

  public put<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    const isFormData = body instanceof FormData
    return this.request<T>(path, {
      ...options,
      method: "PUT",
      body: isFormData ? body : JSON.stringify(body),
    })
  }

  public delete<T>(path: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, { ...options, method: "DELETE" })
  }
}

export const apiClient = new ApiClient()
