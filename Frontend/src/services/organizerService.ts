/**
 * Tournament Committee & Organizer API Service
 * Endpoints:
 * - GET  /api/organizer/dashboard (Tier B - 2 min cache)
 * - POST /api/organizer/tournaments
 * - GET  /api/organizer/tournaments/:id/setup (Tier B - 2 min cache)
 * - PUT  /api/organizer/tournaments/:id/setup
 * - GET  /api/organizer/tournaments/:id/review (Tier B - 2 min cache)
 * - PUT  /api/organizer/payments/:id/review
 * - PUT  /api/organizer/player-reviews/:id/review
 */

import { apiClient } from "./apiClient"
import { cacheManager } from "./cacheManager"
import { STANDARD_ATHLETE_AVATAR } from "../utils/constants"
import type {
  CreateTournamentPayload,
  OrganizerDashboardResponse,
  PaymentReviewPayload,
  PlayerCardReviewPayload,
  TournamentSetupData,
  UpdateTournamentSetupPayload,
  VerificationDeskResponse,
} from "../types/api"
import type { CommitteeTournament } from "../types/organizer"

const MOCK_ORGANIZER_DASHBOARD: OrganizerDashboardResponse = {
  organizerCommittee: "Cairo Collegiate Athletic Association",
  tournaments: [
    {
      id: "e4b2d184-7c98-4c01-a1b7-d1a293849102",
      title: "Egyptian Collegiate Football Cup 2026",
      sport: "Football",
      status: "live",
      startDate: "2026-10-15T09:00:00Z",
      endDate: "2026-10-28T21:00:00Z",
      venue: "Cairo University Main Stadium",
      enrolledTeamsCount: 16,
      maxTeams: 16,
      entryFeeEgp: 1500,
      collectedFeesEgp: 24000,
      totalExpectedFeesEgp: 24000,
      pendingVerificationsCount: 2,
    },
    {
      id: "tourn-giza-spring-2026",
      title: "Giza Universities Spring Cup 2026",
      sport: "Football",
      status: "upcoming",
      startDate: "2026-11-01T09:00:00Z",
      endDate: "2026-11-15T21:00:00Z",
      venue: "Cairo University Stadium Complex",
      enrolledTeamsCount: 6,
      maxTeams: 16,
      entryFeeEgp: 1500,
      collectedFeesEgp: 9000,
      totalExpectedFeesEgp: 24000,
      pendingVerificationsCount: 4,
    },
  ],
}

export async function fetchOrganizerDashboard(): Promise<OrganizerDashboardResponse> {
  return apiClient.get<OrganizerDashboardResponse>("/organizer/dashboard", {
    cacheTier: "TIER_B",
    cacheTags: ["organizer", "dashboard"],
    mockFallback: MOCK_ORGANIZER_DASHBOARD,
  })
}

export async function createTournament(
  payload: CreateTournamentPayload,
): Promise<CommitteeTournament> {
  const result = await apiClient.post<CommitteeTournament>("/organizer/tournaments", payload, {
    mockFallback: () => {
      const created: CommitteeTournament = {
        id: `tourn-${Date.now()}`,
        title: payload.title,
        sport: payload.sport as CommitteeTournament["sport"],
        universityLeague: payload.universityLeague,
        status: "upcoming",
        startDate: payload.startDate,
        endDate: payload.endDate,
        venue: payload.venue,
        pitchName: payload.pitchName,
        maxTeams: payload.maxTeams,
        enrolledTeamsCount: 0,
        entryFeeEgp: payload.entryFeeEgp,
        paymentInstructions: payload.paymentInstructions || "",
        collectedFeesEgp: 0,
        totalExpectedFeesEgp: payload.maxTeams * payload.entryFeeEgp,
        pendingVerificationsCount: 0,
        rules: {
          matchDurationMinutes: 80,
          extraTimeEnabled: true,
          penaltyShootoutEnabled: true,
          maxSubstitutes: 5,
          summary: "Official tournament rules apply with collegiate eligibility constraints.",
        },
        fanServices: [
          { id: "fs-1", icon: "🍔", label: "Food Trucks", enabled: true },
          { id: "fs-2", icon: "🎧", label: "Live DJ Sets", enabled: true },
        ],
        sponsors: [
          {
            id: "sp-1",
            name: "Red Bull Egypt",
            tier: "Title",
            logoUrl: "https://cdn.fnctn.eg/sponsors/redbull.png",
          },
        ],
      }
      return created
    },
  })

  cacheManager.invalidate(["organizer", "dashboard"])
  return result
}

export async function fetchTournamentSetup(tournamentId: string): Promise<TournamentSetupData> {
  return apiClient.get<TournamentSetupData>(`/organizer/tournaments/${tournamentId}/setup`, {
    cacheTier: "TIER_B",
    cacheTags: ["tournament", tournamentId, "setup"],
    mockFallback: {
      id: tournamentId,
      title: "Egyptian Collegiate Football Cup 2026",
      sport: "Football",
      rules: {
        matchDurationMinutes: 80,
        extraTimeEnabled: true,
        penaltyShootoutEnabled: true,
        maxSubstitutes: 5,
        summary: "Standard ECAL collegiate tournament rules. Yellow and red card accumulations apply.",
      },
      sponsors: [
        {
          id: "sp-redbull",
          name: "Red Bull Egypt",
          tier: "Title",
          logoUrl: "https://cdn.fnctn.eg/sponsors/redbull.png",
          tagline: "Gives You Wings",
        },
      ],
      fanServices: [
        { id: "fs-1", icon: "🍔", label: "Food Trucks & Refreshments", enabled: true },
        { id: "fs-2", icon: "🎧", label: "Live DJ Sets & Stadium Beats", enabled: true },
      ],
    },
  })
}

export async function updateTournamentSetup(
  tournamentId: string,
  payload: UpdateTournamentSetupPayload,
): Promise<TournamentSetupData> {
  const result = await apiClient.put<TournamentSetupData>(
    `/organizer/tournaments/${tournamentId}/setup`,
    payload,
  )

  cacheManager.invalidate(["tournament", tournamentId, "setup"])
  return result
}

export async function fetchVerificationDesk(
  tournamentId: string,
): Promise<VerificationDeskResponse> {
  return apiClient.get<VerificationDeskResponse>(`/organizer/tournaments/${tournamentId}/review`, {
    cacheTier: "TIER_B",
    cacheTags: ["organizer", "review", tournamentId],
    mockFallback: {
      tournamentId,
      tournamentTitle: "Egyptian Collegiate Football Cup 2026",
      pendingPayments: [
        {
          id: "pay-101",
          tournamentId,
          tournamentTitle: "Egyptian Collegiate Football Cup 2026",
          teamId: "tm-cairo-wolves",
          teamName: "Cairo Wolves FC",
          university: "Cairo University",
          amountEgp: 1500,
          method: "InstaPay",
          referenceCode: "INSTA-9920148",
          receiptImageUrl: "https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?auto=format&fit=crop&w=400&h=300",
          submittedAt: "2026-10-12T16:45:00Z",
          status: "pending",
          rosterCount: 11,
          rosterVerifiedCount: 11,
        },
      ],
      playerCardReviews: [
        {
          id: "rev-201",
          tournamentId,
          tournamentTitle: "Egyptian Collegiate Football Cup 2026",
          teamId: "tm-cairo-wolves",
          teamName: "Cairo Wolves FC",
          university: "Cairo University",
          playerName: "Omar Hassan",
          jerseyNumber: 9,
          position: "Striker (ST)",
          avatarUrl: STANDARD_ATHLETE_AVATAR,
          studentIdCardUrl: "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
          nationalIdCardFrontUrl: "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
          nationalIdCardBackUrl: "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
          studentAcademicId: "ENG-2024-0891",
          nationalIdNumber: "30309150102938",
          submittedAt: "2026-10-12T17:00:00Z",
          status: "pending",
        },
      ],
    },
  })
}

export async function reviewPayment(
  paymentId: string,
  payload: PaymentReviewPayload,
): Promise<{ success: boolean }> {
  const result = await apiClient.put<{ success: boolean }>(
    `/organizer/payments/${paymentId}/review`,
    payload,
    {
      mockFallback: { success: true },
    },
  )

  cacheManager.invalidate("organizer")
  return result
}

export async function reviewPlayerCard(
  reviewId: string,
  payload: PlayerCardReviewPayload,
): Promise<{ success: boolean }> {
  const result = await apiClient.put<{ success: boolean }>(
    `/organizer/player-reviews/${reviewId}/review`,
    payload,
    {
      mockFallback: { success: true },
    },
  )

  cacheManager.invalidate("organizer")
  return result
}
