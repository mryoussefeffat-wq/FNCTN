/**
 * University Directorate Data Adapters
 * Bridges backend API transport payloads to frontend UI presentation models.
 */

import type {
  StudentReviewQueueItem,
  UniversityTeamApprovalItem,
} from "../types/api"
import type {
  UniversityStudentReview,
  UniversityTeamClearance,
  TeamRosterMember,
} from "../types/universityAdmin"

import {
  STANDARD_ATHLETE_AVATAR,
  STANDARD_TEAM_LOGO,
} from "./constants"

function normalizeDocUrl(rawUrl?: string): string {
  if (!rawUrl || typeof rawUrl !== "string") return ""
  const trimmed = rawUrl.trim()
  if (!trimmed) return ""
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("data:")) {
    return trimmed
  }
  return `https://zgovjeanftxcpqtjqimd.supabase.co/storage/v1/object/public/athlete-documents/${trimmed}`
}

export function mapApiStudentToReview(
  student: StudentReviewQueueItem,
  universityId: string = "univ-cu",
): UniversityStudentReview {
  const normalizedStudentId = normalizeDocUrl(student.studentIdCardUrl)
  const normalizedNatFront = normalizeDocUrl(student.nationalIdFrontUrl)
  const normalizedNatBack = normalizeDocUrl(student.nationalIdBackUrl)

  return {
    id: student.id,
    universityId: universityId,
    studentName: student.studentName,
    studentAcademicId: student.studentAcademicId,
    nationalIdNumber: student.nationalIdNumber,
    faculty: student.faculty,
    academicYear: student.academicYear,
    primarySport: student.primarySport,
    avatarUrl: STANDARD_ATHLETE_AVATAR,
    studentIdCardUrl: normalizedStudentId,
    nationalIdFrontUrl: normalizedNatFront,
    nationalIdBackUrl: normalizedNatBack,
    submittedAt: student.submittedAt || new Date().toISOString(),
    status: student.status,
    rejectionReason: student.rejectionReason,
    verifiedAt:
      student.status === "approved"
        ? new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
        : undefined,
  }
}

export function mapApiTeamToClearance(
  team: UniversityTeamApprovalItem,
  universityId: string = "univ-cu",
): UniversityTeamClearance {
  const roster: TeamRosterMember[] = (team.teamMembers || []).map((member) => ({
    studentId: member.studentId,
    name: member.name,
    jerseyNumber: member.jerseyNumber,
    position: member.position,
    faculty: member.faculty,
    isEnrolledVerified: Boolean(member.isEnrolledVerified),
  }))

  return {
    id: team.id,
    universityId: universityId,
    teamName: team.teamName,
    teamLogoUrl: STANDARD_TEAM_LOGO,
    sport: team.sport,
    targetTournamentId: team.id,
    targetTournamentTitle: team.targetTournamentTitle,
    captainName: team.captainName,
    captainEmail: team.captainEmail,
    roster,
    submittedAt: new Date().toISOString(),
    status: team.status,
    officialPermitCode: team.officialPermitCode,
    rejectionReason: team.rejectionReason,
    approvedAt:
      team.status === "approved"
        ? new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
        : undefined,
  }
}
