/**
 * FNCTN Cache Manager
 * Implements Freshness Tiers defined in Docs/Technical/api_design_perf.md:
 * - Tier A: Real-Time (0ms / No-cache)
 * - Tier B: Short Cache (120,000ms / 2 minutes)
 * - Tier C: Long Cache (600,000ms / 10 minutes)
 */

export const CACHE_TIERS = {
  /** Tier A: Real-Time (No cache / bypass) */
  TIER_A: 0,
  /** Tier B: Short Cache (2 minutes) */
  TIER_B: 2 * 60 * 1000,
  /** Tier C: Long Cache (10 minutes) */
  TIER_C: 10 * 60 * 1000,
} as const

export type CacheTier = keyof typeof CACHE_TIERS

interface CacheRecord<T> {
  data: T
  timestamp: number
  ttl: number
  tags: string[]
}

class CacheManager {
  private cache = new Map<string, CacheRecord<unknown>>()

  /**
   * Generates a stable key string from an array or string query key.
   */
  public serializeKey(key: string | unknown[]): string {
    if (typeof key === "string") return key
    return JSON.stringify(key)
  }

  /**
   * Retrieves data if available and fresh. Returns null if expired or missing.
   */
  public get<T>(key: string | unknown[]): T | null {
    const serialized = this.serializeKey(key)
    const record = this.cache.get(serialized)
    if (!record) return null

    const now = Date.now()
    if (record.ttl > 0 && now - record.timestamp > record.ttl) {
      this.cache.delete(serialized)
      return null
    }

    return record.data as T
  }

  /**
   * Stores data in cache with a designated TTL and optional invalidation tags.
   */
  public set<T>(
    key: string | unknown[],
    data: T,
    ttl: number = CACHE_TIERS.TIER_B,
    tags: string[] = [],
  ): void {
    if (ttl <= 0) return // Tier A (Real-time): do not store in cache

    const serialized = this.serializeKey(key)
    this.cache.set(serialized, {
      data,
      timestamp: Date.now(),
      ttl,
      tags,
    })
  }

  /**
   * Invalidate cache entries matching a specific key or tag prefix.
   * e.g., invalidate("teams") or invalidate(["athlete", "profile"])
   */
  public invalidate(target: string | unknown[]): void {
    const isArray = Array.isArray(target)
    const targetKey = typeof target === "string" ? target : this.serializeKey(target)
    // Strip trailing ']' for array prefix matching so ["organizer","teams"] matches ["organizer","teams","Cairo",...]
    const arrayPrefix = isArray && targetKey.endsWith("]") ? targetKey.slice(0, -1) : targetKey
    const targetTags = isArray ? target.map(String) : [target]

    for (const [key, record] of this.cache.entries()) {
      const matchesExactOrPrefix =
        key === targetKey ||
        key.startsWith(targetKey) ||
        (isArray && key.startsWith(`${arrayPrefix},`))

      const matchesTags = isArray
        ? targetTags.every((t) => record.tags.includes(t))
        : record.tags.includes(target)

      if (matchesExactOrPrefix || matchesTags) {
        this.cache.delete(key)
      }
    }
  }

  /**
   * Clear all cached records.
   */
  public clear(): void {
    this.cache.clear()
  }
}

export const cacheManager = new CacheManager()
