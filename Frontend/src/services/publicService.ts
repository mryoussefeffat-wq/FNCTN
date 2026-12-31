/**
 * Public & Showcase API Service
 * Endpoints:
 * - GET /api/public/landing (Tier C - 10 min cache)
 * - GET /api/public/tournaments/:id (Tier C - 10 min cache)
 * - GET /api/public/tournaments/:id/schedule (Tier A - live schedule & scores)
 * - POST /api/public/mailing-list/subscribe (Public idempotent mailing list signup)
 * No mock fallbacks: live backend responses and errors surface cleanly to the UI.
 */

import { apiClient } from "./apiClient"
import type {
  FeaturedTournamentItem,
  LandingShowcaseResponse,
  MailingListSubscribeResponse,
  PublicMatchCenterResponse,
  PublicMatchStatusBucket,
  PublicTournamentScheduleResponse,
} from "../types/api"

export async function fetchLandingShowcase(
  bypassCache = false,
): Promise<LandingShowcaseResponse> {
  return apiClient.get<LandingShowcaseResponse>("/public/landing", {
    cacheTier: "TIER_C",
    cacheTags: ["public", "landing"],
    skipAuth: true,
    bypassCache,
  })
}

export async function fetchPublicTournamentById(
  tournamentId: string,
  bypassCache = false,
): Promise<FeaturedTournamentItem> {
  return apiClient.get<FeaturedTournamentItem>(`/public/tournaments/${tournamentId}`, {
    cacheTier: "TIER_C",
    cacheTags: ["public", "tournament", tournamentId],
    skipAuth: true,
    bypassCache,
  })
}

export async function fetchPublicTournamentSchedule(
  tournamentId: string,
): Promise<PublicTournamentScheduleResponse> {
  return apiClient.get<PublicTournamentScheduleResponse>(
    `/public/tournaments/${tournamentId}/schedule`,
    {
      cacheTier: "TIER_A",
      skipAuth: true,
      bypassCache: true,
    },
  )
}

export async function fetchPublicMatchCenter(
  params?: {
    tournamentId?: string | null
    status?: PublicMatchStatusBucket | null
  },
  bypassCache = false,
): Promise<PublicMatchCenterResponse> {
  const qs = new URLSearchParams()
  if (params?.tournamentId) {
    qs.set("tournament_id", params.tournamentId)
  }
  if (params?.status) {
    qs.set("status", params.status)
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : ""
  const cacheTags = ["public", "scores"]
  if (params?.tournamentId) {
    cacheTags.push(params.tournamentId)
  }
  return apiClient.get<PublicMatchCenterResponse>(`/public/scores${suffix}`, {
    cacheTier: "TIER_A",
    cacheTags,
    skipAuth: true,
    bypassCache,
  })
}

export async function subscribeToMailingList(
  email: string,
  source = "operations_desk",
): Promise<MailingListSubscribeResponse> {
  return apiClient.post<MailingListSubscribeResponse>(
    "/public/mailing-list/subscribe",
    { email: email.trim(), source },
    { skipAuth: true },
  )
}
