/**
 * Hook: useMatchDayLive
 * Implements Tier A Real-Time Rules:
 * - 0s cache (staleTime: 0)
 * - 3-second interval polling
 * - Auto-pause when tab is inactive (document.hidden)
 * - Optimistic score & roll call toggling
 */

import { useCallback } from "react"
import { useApiQuery, useApiMutation } from "./useApi"
import {
  fetchMatchDayLive,
  updateRollCall,
  logScoreEvent,
  updateMatchClock,
  endMatch,
} from "../services/matchService"
import type {
  EndMatchPayload,
  MatchClockUpdatePayload,
  MatchScoreEventPayload,
  RollCallUpdatePayload,
} from "../types/api"
import type { LiveMatchControllerState, RollCallStatus } from "../types/organizer"

export function useMatchDayLive(matchId: string, enabled = true) {
  const query = useApiQuery<LiveMatchControllerState>(
    ["match", matchId, "live"],
    () => fetchMatchDayLive(matchId),
    {
      staleTime: 0, // Tier A: Real-Time
      refetchInterval: 3000, // 3-second poll
      pauseWhenHidden: true, // Auto-pause when tab hidden
      enabled: Boolean(matchId) && enabled,
    },
  )

  const rollCallMutation = useApiMutation(
    (payload: RollCallUpdatePayload) => updateRollCall(matchId, payload),
  )

  const scoreEventMutation = useApiMutation(
    (payload: MatchScoreEventPayload) => logScoreEvent(matchId, payload),
  )

  const clockMutation = useApiMutation(
    (payload: MatchClockUpdatePayload) => updateMatchClock(matchId, payload),
  )

  const endMatchMutation = useApiMutation(
    (payload: EndMatchPayload) => endMatch(matchId, payload),
  )

  // Optimistic Roll Call Toggle
  const toggleRollCall = useCallback(
    async (playerId: string, team: "teamA" | "teamB", currentStatus: RollCallStatus) => {
      const nextStatus: RollCallStatus = currentStatus === "present" ? "no_show" : "present"

      // Optimistic update in local state
      query.setData((prev) => {
        if (!prev) return prev
        const targetRoster = team === "teamA" ? prev.teamA.roster : prev.teamB.roster
        const updated = targetRoster.map((p) =>
          p.id === playerId ? { ...p, rollCallStatus: nextStatus } : p,
        )

        return {
          ...prev,
          [team]: {
            ...prev[team],
            roster: updated,
          },
        }
      })

      // Send to server
      const result = await rollCallMutation.mutate({ playerId, status: nextStatus })
      if (!result) {
        // Rollback on failure
        query.refetch()
      }
    },
    [query, rollCallMutation],
  )

  // Optimistic Score Event
  const recordEvent = useCallback(
    async (eventPayload: MatchScoreEventPayload) => {
      // Optimistic score bump if goal
      if (eventPayload.type === "goal") {
        query.setData((prev) => {
          if (!prev) return prev
          return {
            ...prev,
            [eventPayload.team]: {
              ...prev[eventPayload.team],
              score: prev[eventPayload.team].score + 1,
            },
            events: [
              {
                id: `evt-opt-${Date.now()}`,
                minute: eventPayload.minute,
                type: eventPayload.type,
                team: eventPayload.team,
                playerName: eventPayload.playerName,
                details: eventPayload.details,
              },
              ...prev.events,
            ],
          }
        })
      }

      const response = await scoreEventMutation.mutate(eventPayload)
      if (response) {
        query.setData((prev) => {
          if (!prev) return prev
          return {
            ...prev,
            teamA: { ...prev.teamA, score: response.scoreA },
            teamB: { ...prev.teamB, score: response.scoreB },
          }
        })
      } else {
        query.refetch()
      }
    },
    [query, scoreEventMutation],
  )

  return {
    match: query.data,
    loading: query.loading,
    error: query.error,
    refetch: query.refetch,
    toggleRollCall,
    recordEvent,
    updateClock: clockMutation.mutate,
    endMatch: endMatchMutation.mutate,
    isOperating:
      rollCallMutation.loading ||
      scoreEventMutation.loading ||
      clockMutation.loading ||
      endMatchMutation.loading,
  }
}
