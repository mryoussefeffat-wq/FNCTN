/**
 * Official Match Day Controller API Service
 * Follows Tier A Real-Time Rules:
 * - 0s cache (always fresh)
 * - Automatic visibility-aware sync
 * - Optimistic score and roll call updates
 */

import { apiClient } from "./apiClient"
import { STANDARD_ATHLETE_AVATAR, STANDARD_TEAM_LOGO } from "../utils/constants"
import type {
  EndMatchPayload,
  MatchClockUpdatePayload,
  MatchScoreEventPayload,
  MatchScoreEventResponse,
  RollCallUpdatePayload,
} from "../types/api"
import type { LiveMatchControllerState } from "../types/organizer"

const MOCK_LIVE_MATCH: LiveMatchControllerState = {
  id: "match-semis-01",
  tournamentId: "e4b2d184-7c98-4c01-a1b7-d1a293849102",
  tournamentTitle: "Egyptian Collegiate Football Cup 2026",
  stage: "Semi-Final",
  pitch: "Main Stadium Pitch 1",
  scheduledTime: "16:00",
  teamA: {
    id: "tm-cairo-wolves",
    name: "Cairo Wolves",
    university: "Cairo University",
    logoUrl: STANDARD_TEAM_LOGO,
    score: 2,
    roster: [
      {
        id: "p1",
        name: "Omar Hassan",
        jerseyNumber: 9,
        position: "ST",
        photoUrl: STANDARD_ATHLETE_AVATAR,
        isCaptain: true,
        verificationStatus: "verified",
        rollCallStatus: "present",
        checkInTime: "15:15",
      },
      {
        id: "p2",
        name: "Tarek Shehata",
        jerseyNumber: 10,
        position: "CAM",
        photoUrl: STANDARD_ATHLETE_AVATAR,
        isCaptain: false,
        verificationStatus: "verified",
        rollCallStatus: "present",
        checkInTime: "15:20",
      },
    ],
  },
  teamB: {
    id: "tm-auc-titans",
    name: "AUC Titans",
    university: "American University in Cairo",
    logoUrl: STANDARD_TEAM_LOGO,
    score: 1,
    roster: [
      {
        id: "p3",
        name: "Ziad Farouk",
        jerseyNumber: 10,
        position: "CAM",
        photoUrl: STANDARD_ATHLETE_AVATAR,
        isCaptain: true,
        verificationStatus: "verified",
        rollCallStatus: "present",
        checkInTime: "15:18",
      },
    ],
  },
  clockSeconds: 4440, // 74'
  clockRunning: true,
  period: "2nd Half",
  events: [
    {
      id: "evt-1",
      minute: 18,
      type: "goal",
      team: "teamA",
      playerName: "Tarek Shehata (#10)",
      details: "Left-footed volley from box edge",
    },
    {
      id: "evt-2",
      minute: 52,
      type: "goal",
      team: "teamB",
      playerName: "Ziad Farouk (#10)",
      details: "Direct free-kick into top corner",
    },
    {
      id: "evt-3",
      minute: 74,
      type: "goal",
      team: "teamA",
      playerName: "Omar Hassan (#9)",
      details: "Header from corner delivery",
    },
  ],
  isEnded: false,
}

export async function fetchMatchDayLive(matchId: string): Promise<LiveMatchControllerState> {
  return apiClient.get<LiveMatchControllerState>(`/organizer/matches/${matchId}/live`, {
    cacheTier: "TIER_A", // No cache
    mockFallback: MOCK_LIVE_MATCH,
  })
}

export async function updateRollCall(
  matchId: string,
  payload: RollCallUpdatePayload,
): Promise<{ success: boolean }> {
  return apiClient.put<{ success: boolean }>(
    `/organizer/matches/${matchId}/roll-call`,
    payload,
    {
      cacheTier: "TIER_A",
      mockFallback: { success: true },
    },
  )
}

export async function logScoreEvent(
  matchId: string,
  payload: MatchScoreEventPayload,
): Promise<MatchScoreEventResponse> {
  return apiClient.post<MatchScoreEventResponse>(
    `/organizer/matches/${matchId}/events`,
    payload,
    {
      cacheTier: "TIER_A",
      mockFallback: () => ({
        matchId,
        scoreA: payload.team === "teamA" ? MOCK_LIVE_MATCH.teamA.score + 1 : MOCK_LIVE_MATCH.teamA.score,
        scoreB: payload.team === "teamB" ? MOCK_LIVE_MATCH.teamB.score + 1 : MOCK_LIVE_MATCH.teamB.score,
        eventLoggedId: `evt-${Date.now()}`,
      }),
    },
  )
}

export async function updateMatchClock(
  matchId: string,
  payload: MatchClockUpdatePayload,
): Promise<{ success: boolean }> {
  return apiClient.put<{ success: boolean }>(
    `/organizer/matches/${matchId}/clock`,
    payload,
    {
      cacheTier: "TIER_A",
      mockFallback: { success: true },
    },
  )
}

export async function endMatch(
  matchId: string,
  payload: EndMatchPayload,
): Promise<{ success: boolean }> {
  return apiClient.post<{ success: boolean }>(
    `/organizer/matches/${matchId}/end`,
    payload,
    {
      cacheTier: "TIER_A",
      mockFallback: { success: true },
    },
  )
}
