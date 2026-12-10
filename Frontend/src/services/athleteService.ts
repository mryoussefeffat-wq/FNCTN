/**
 * Athlete Service
 * Endpoints:
 * - GET  /api/athlete/dashboard (Tier B - 2 min cache)
 * - GET  /api/athlete/profile   (Tier B - 2 min cache)
 * - PUT  /api/athlete/profile   (No cache / Invalidate)
 * - POST /api/athlete/documents (No cache / Invalidate)
 */

import { apiClient } from "./apiClient"
import { cacheManager } from "./cacheManager"
import { STANDARD_ATHLETE_AVATAR } from "../utils/constants"
import type {
  AthleteDashboardResponse,
  UpdateAthleteProfilePayload,
  DocumentUploadResponse,
} from "../types/api"
import type { AthleteProfile } from "../types/participant"

const MOCK_ATHLETE_DASHBOARD: AthleteDashboardResponse = {
  athlete: {
    id: "usr-omar-hassan",
    fullName: "Omar Hassan",
    university: "Cairo University",
    verificationStatus: "verified",
  },
  upcomingMatches: [],
  activeTeamSummary: null,
  alerts: [
    {
      id: "alt-01",
      type: "match_roll_call",
      title: "Mandatory Match Roll Call",
      message: "Bring your physical National ID to Pitch 1 check-in desk at 15:15.",
      severity: "urgent",
      actionText: "View Pass",
      actionTarget: "match_pass",
      timestamp: "2026-10-13T20:00:00Z",
    },
  ],
}

const MOCK_ATHLETE_PROFILE: AthleteProfile = {
  id: "usr-omar-hassan",
  firstName: "Omar",
  lastName: "Hassan",
  email: "omar.hassan@eng.cu.edu.eg",
  phone: "+20 100 123 4567",
  university: "Cairo University",
  faculty: "Faculty of Engineering",
  academicYear: "Year 2 (Sophomore)",
  studentIdNumber: "ENG-2024-0891",
  nationalIdNumber: "30309150102938",
  sports: ["Football"],
  primaryPosition: "Striker (ST)",
  jerseyNumber: 9,
  dominantFoot: "Right",
  heightCm: 182,
  weightKg: 76,
  bio: "Focused striker with collegiate championship goals.",
  photoUrl: STANDARD_ATHLETE_AVATAR,
  studentIdDoc: {
    type: "student_id",
    status: "verified",
    fileName: "student-id-omar.jpg",
    fileUrl: "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
    uploadedAt: "2026-10-01T12:00:00Z",
  },
  nationalIdDoc: {
    type: "national_id",
    status: "verified",
    fileName: "national-id-front-omar.jpg",
    fileUrl: "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
    uploadedAt: "2026-10-01T12:00:00Z",
  },
  overallVerificationStatus: "verified",
  scoutViews: 42,
  stats: {
    goals: 11,
    assists: 4,
    matchesPlayed: 8,
    mvpAwards: 3,
    topSpeedKmH: 31.4,
  },
}

export async function fetchAthleteDashboard(): Promise<AthleteDashboardResponse> {
  return apiClient.get<AthleteDashboardResponse>("/athlete/dashboard", {
    cacheTier: "TIER_B",
    cacheTags: ["athlete", "dashboard"],
  })
}

export async function fetchAthleteProfile(): Promise<AthleteProfile> {
  return apiClient.get<AthleteProfile>("/athlete/profile", {
    cacheTier: "TIER_B",
    cacheTags: ["athlete", "profile"],
  })
}

export async function updateAthleteProfile(
  payload: UpdateAthleteProfilePayload,
): Promise<AthleteProfile> {
  const result = await apiClient.put<AthleteProfile>("/athlete/profile", payload)

  // Invalidate profile and dashboard cache
  cacheManager.invalidate(["athlete", "profile"])
  cacheManager.invalidate(["athlete", "dashboard"])
  return result
}

export async function uploadAthleteDocument(
  file: File,
  documentType: "student_id" | "national_id_front" | "national_id_back",
): Promise<DocumentUploadResponse> {
  const formData = new FormData()
  formData.append("file", file)
  formData.append("documentType", documentType)

  const result = await apiClient.post<DocumentUploadResponse>("/athlete/documents", formData, {
    mockFallback: () => ({
      documentType,
      fileUrl: URL.createObjectURL(file),
      verificationStatus: "under_review",
    }),
  })

  cacheManager.invalidate(["athlete", "profile"])
  return result
}
