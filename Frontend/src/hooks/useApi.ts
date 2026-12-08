/**
 * FNCTN Custom React Data-Fetching Hooks
 * Adheres to project development rules (pure React 19 hooks, no bloated external state library).
 * Implements performance strategies: Freshness Tiers, Tab Visibility Interval Pausing, Invalidation, and Optimistic UI.
 */

import { useState, useEffect, useCallback, useRef } from "react"
import { cacheManager, CACHE_TIERS } from "../services/cacheManager"
import type { ApiProblemDetails } from "../types/api"

export interface QueryOptions<T> {
  staleTime?: number
  refetchInterval?: number
  pauseWhenHidden?: boolean
  enabled?: boolean
  initialData?: T
  onSuccess?: (data: T) => void
  onError?: (err: ApiProblemDetails) => void
}

export interface QueryResult<T> {
  data: T | null
  loading: boolean
  error: ApiProblemDetails | null
  refetch: () => Promise<T | null>
  setData: React.Dispatch<React.SetStateAction<T | null>>
}

/**
 * useApiQuery: Declarative data fetching hook with automatic caching, interval polling, and visibility-aware pause.
 */
export function useApiQuery<T>(
  queryKey: string | unknown[],
  fetcher: () => Promise<T>,
  options: QueryOptions<T> = {},
): QueryResult<T> {
  const {
    staleTime = CACHE_TIERS.TIER_B,
    refetchInterval = 0,
    pauseWhenHidden = true,
    enabled = true,
    initialData = null,
    onSuccess,
    onError,
  } = options

  const serializedKey = cacheManager.serializeKey(queryKey as string | unknown[])
  const cachedVal = cacheManager.get<T>(serializedKey)

  const [data, setData] = useState<T | null>(cachedVal ?? initialData)
  const [loading, setLoading] = useState<boolean>(!cachedVal && enabled)
  const [error, setError] = useState<ApiProblemDetails | null>(null)

  const fetcherRef = useRef(fetcher)
  fetcherRef.current = fetcher

  const onSuccessRef = useRef(onSuccess)
  onSuccessRef.current = onSuccess

  const onErrorRef = useRef(onError)
  onErrorRef.current = onError

  const executeFetch = useCallback(
    async (isBackground = false): Promise<T | null> => {
      if (!isBackground) {
        setLoading(true)
      }
      setError(null)

      try {
        const result = await fetcherRef.current()
        setData(result)
        if (staleTime > 0) {
          cacheManager.set(serializedKey, result, staleTime)
        }
        onSuccessRef.current?.(result)
        return result
      } catch (err: unknown) {
        const problem = (err as ApiProblemDetails) || {
          detail: "An unexpected error occurred while fetching data.",
        }
        setError(problem)
        onErrorRef.current?.(problem)
        return null
      } finally {
        if (!isBackground) {
          setLoading(false)
        }
      }
    },
    [serializedKey, staleTime],
  )

  // 1. Initial / Mount Trigger
  useEffect(() => {
    if (!enabled) return

    // If cached data is present, we already initialized state with it
    const existingCache = cacheManager.get<T>(serializedKey)
    if (existingCache) {
      setData(existingCache)
      setLoading(false)
      return
    }

    executeFetch(false)
  }, [enabled, serializedKey, executeFetch])

  // 2. Interval Polling (e.g., Tier A live match controller) with tab visibility pause
  useEffect(() => {
    if (!enabled || refetchInterval <= 0) return

    const intervalId = setInterval(() => {
      if (pauseWhenHidden && typeof document !== "undefined" && document.hidden) {
        return // Skip polling while tab is backgrounded
      }
      executeFetch(true)
    }, refetchInterval)

    return () => clearInterval(intervalId)
  }, [enabled, refetchInterval, pauseWhenHidden, executeFetch])

  // 3. Document Visibility / Window Focus Resume
  useEffect(() => {
    if (!enabled || !pauseWhenHidden) return

    const handleVisibilityChange = () => {
      if (!document.hidden && refetchInterval > 0) {
        executeFetch(true)
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange)
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange)
  }, [enabled, pauseWhenHidden, refetchInterval, executeFetch])

  const refetch = useCallback(() => executeFetch(false), [executeFetch])

  return {
    data,
    loading,
    error,
    refetch,
    setData,
  }
}

export interface MutationOptions<TData, TVariables> {
  onSuccess?: (data: TData, variables: TVariables) => void
  onError?: (err: ApiProblemDetails, variables: TVariables) => void
  invalidateKeys?: (string | unknown[])[]
}

export interface MutationResult<TData, TVariables> {
  mutate: (variables: TVariables) => Promise<TData | null>
  loading: boolean
  error: ApiProblemDetails | null
  data: TData | null
  reset: () => void
}

/**
 * useApiMutation: Handles create/update/delete operations with automatic cache invalidation.
 */
export function useApiMutation<TData, TVariables = void>(
  mutationFn: (variables: TVariables) => Promise<TData>,
  options: MutationOptions<TData, TVariables> = {},
): MutationResult<TData, TVariables> {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<ApiProblemDetails | null>(null)
  const [data, setData] = useState<TData | null>(null)

  const mutationFnRef = useRef(mutationFn)
  mutationFnRef.current = mutationFn

  const optionsRef = useRef(options)
  optionsRef.current = options

  const mutate = useCallback(async (variables: TVariables): Promise<TData | null> => {
    setLoading(true)
    setError(null)

    try {
      const result = await mutationFnRef.current(variables)
      setData(result)

      // Invalidate designated cache keys
      if (optionsRef.current.invalidateKeys) {
        for (const key of optionsRef.current.invalidateKeys) {
          cacheManager.invalidate(key)
        }
      }

      optionsRef.current.onSuccess?.(result, variables)
      return result
    } catch (err: unknown) {
      const problem = (err as ApiProblemDetails) || {
        detail: "Mutation operation failed.",
      }
      setError(problem)
      optionsRef.current.onError?.(problem, variables)
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  const reset = useCallback(() => {
    setLoading(false)
    setError(null)
    setData(null)
  }, [])

  return {
    mutate,
    loading,
    error,
    data,
    reset,
  }
}

/**
 * useDebounce: Debounces search inputs by a specified delay (default 350ms per api_design_perf.md).
 */
export function useDebounce<T>(value: T, delayMs = 350): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value)

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value)
    }, delayMs)

    return () => clearTimeout(handler)
  }, [value, delayMs])

  return debouncedValue
}
