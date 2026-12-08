/**
 * University Registrar & Directorate API Service
 * Endpoints:
 * - GET /api/university/students (Tier B - 2 min cache, paginated)
 * - PUT /api/university/students/:id/clearance
 * - GET /api/university/teams    (Tier B - 2 min cache)
 * - PUT /api/university/teams/:id/clearance
 */

import { apiClient } from "./apiClient"
import { cacheManager } from "./cacheManager"
import { STANDARD_ATHLETE_AVATAR, STANDARD_TEAM_LOGO } from "../utils/constants"
import type {
  StudentClearancePayload,
  StudentIdQueueResponse,
  TeamClearancePayload,
  UniversityDirectoryResponse,
  UniversityOnboardingRequest,
  UniversityOnboardingResponse,
  UniversityTeamsResponse,
} from "../types/api"

const MOCK_UNIVERSITIES_DIRECTORY: UniversityDirectoryResponse = {
  universities: [
    { id: "fec9ae1c-918a-4eb3-ad3e-a70d263f0fb4", name: "Cairo University", city: "Giza" },
    { id: "6c2cdeee-c97e-4cf5-a098-d8ea83a091ea", name: "American University in Cairo (AUC)", city: "New Cairo" },
    { id: "72186359-6d4a-4cb0-a0ce-6c6a67144c5b", name: "German University in Cairo (GUC)", city: "New Cairo" },
    { id: "1112bbd4-c883-457d-af6c-2c9daeb61d25", name: "Ain Shams University", city: "Cairo" },
    { id: "4918e7ff-de75-413f-9ed8-aaa3da54dbf3", name: "British University in Egypt (BUE)", city: "El Shorouk" },
    { id: "b4446748-271f-4fbc-9d06-42e9b7b6014c", name: "Misr International University (MIU)", city: "Cairo" },
    { id: "3a8d11c0-21f4-4e2b-a010-e791f4219cc1", name: "Alexandria University", city: "Alexandria" },
    { id: "4b9e22d1-32a5-5f3c-b121-f802a5320dd2", name: "Helwan University", city: "Helwan" },
  ],
}

const MOCK_STUDENT_QUEUE: StudentIdQueueResponse = {
  universityId: "fec9ae1c-918a-4eb3-ad3e-a70d263f0fb4",
  universityName: "Cairo University",
  pendingCount: 5,
  students: [
    {
      id: "stu-rev-01",
      studentName: "Omar Hassan",
      studentAcademicId: "ENG-2024-0891",
      nationalIdNumber: "30309150102938",
      faculty: "Faculty of Engineering",
      academicYear: "Year 2 (Sophomore)",
      primarySport: "Football",
      avatarUrl: STANDARD_ATHLETE_AVATAR,
      studentIdCardUrl: "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
      nationalIdFrontUrl: "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
      nationalIdBackUrl: "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
      submittedAt: "2026-10-12T14:20:00Z",
      status: "pending",
    },
    {
      id: "stu-rev-02",
      studentName: "Nouran El-Sayed",
      studentAcademicId: "SCI-2023-1490",
      nationalIdNumber: "30208140104921",
      faculty: "Faculty of Science",
      academicYear: "Year 3 (Junior)",
      primarySport: "Basketball",
      avatarUrl: STANDARD_ATHLETE_AVATAR,
      studentIdCardUrl: "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
      nationalIdFrontUrl: "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
      nationalIdBackUrl: "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
      submittedAt: "2026-10-13T09:15:00Z",
      status: "pending",
    },
    {
      id: "stu-rev-03",
      studentName: "Karim Fouad El-Kady",
      studentAcademicId: "ENG-2024-0412",
      nationalIdNumber: "30301120108271",
      faculty: "Faculty of Engineering",
      academicYear: "Year 2 (Sophomore)",
      primarySport: "Football",
      avatarUrl: STANDARD_ATHLETE_AVATAR,
      studentIdCardUrl: "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
      nationalIdFrontUrl: "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
      nationalIdBackUrl: "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
      submittedAt: "2026-10-14T11:00:00Z",
      status: "pending",
    },
    {
      id: "stu-rev-04",
      studentName: "Yasmine Ahmed Zaki",
      studentAcademicId: "MED-2022-0941",
      nationalIdNumber: "30105190103829",
      faculty: "Faculty of Medicine (Kasr Al Ainy)",
      academicYear: "Year 4 (Senior)",
      primarySport: "Basketball",
      avatarUrl: STANDARD_ATHLETE_AVATAR,
      studentIdCardUrl: "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
      nationalIdFrontUrl: "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
      nationalIdBackUrl: "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
      submittedAt: "2026-10-14T16:30:00Z",
      status: "pending",
    },
    {
      id: "stu-rev-05",
      studentName: "Mostafa Mahmoud Radwan",
      studentAcademicId: "COM-2023-3109",
      nationalIdNumber: "30207220101928",
      faculty: "Faculty of Commerce (English Section)",
      academicYear: "Year 3 (Junior)",
      primarySport: "Padel",
      avatarUrl: STANDARD_ATHLETE_AVATAR,
      studentIdCardUrl: "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
      nationalIdFrontUrl: "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
      nationalIdBackUrl: "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
      submittedAt: "2026-10-15T10:10:00Z",
      status: "pending",
    },
    {
      id: "stu-rev-06",
      studentName: "Salma Ibraheem",
      studentAcademicId: "PHAR-2023-1102",
      nationalIdNumber: "30204110103928",
      faculty: "Faculty of Pharmacy",
      academicYear: "Year 3 (Junior)",
      primarySport: "Volleyball",
      avatarUrl: STANDARD_ATHLETE_AVATAR,
      studentIdCardUrl: "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
      submittedAt: "2026-10-10T12:00:00Z",
      status: "approved",
    },
    {
      id: "stu-rev-07",
      studentName: "Ziad Taha",
      studentAcademicId: "LAW-2022-0419",
      nationalIdNumber: "30109150109281",
      faculty: "Faculty of Law",
      academicYear: "Year 4",
      primarySport: "Football",
      avatarUrl: STANDARD_ATHLETE_AVATAR,
      studentIdCardUrl: "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
      submittedAt: "2026-10-09T08:30:00Z",
      status: "rejected",
      rejectionReason: "Expired Student ID Card (Must be valid for 2026 academic year).",
    },
  ],
}

const MOCK_UNIVERSITY_TEAMS: UniversityTeamsResponse = {
  universityId: "fec9ae1c-918a-4eb3-ad3e-a70d263f0fb4",
  teams: [
    {
      id: "clr-cairo-wolves",
      teamName: "Cairo Wolves FC",
      teamLogoUrl: STANDARD_TEAM_LOGO,
      sport: "Football",
      targetTournamentTitle: "Egyptian Collegiate Football Cup 2026",
      captainName: "Omar Hassan",
      captainEmail: "omar.hassan@eng.cu.edu.eg",
      status: "pending",
      teamMembers: [
        {
          studentId: "ENG-2024-0891",
          name: "Omar Hassan",
          jerseyNumber: 9,
          position: "Striker (ST)",
          faculty: "Faculty of Engineering",
          isEnrolledVerified: true,
        },
        {
          studentId: "ENG-2024-0412",
          name: "Karim Fouad",
          jerseyNumber: 10,
          position: "CAM",
          faculty: "Faculty of Engineering",
          isEnrolledVerified: true,
        },
        {
          studentId: "LAW-2022-0419",
          name: "Ziad Taha",
          jerseyNumber: 4,
          position: "Center Back (CB)",
          faculty: "Faculty of Law",
          isEnrolledVerified: false,
        },
      ],
    },
    {
      id: "clr-cairo-hoopers",
      teamName: "Cairo Tigers Basketball",
      teamLogoUrl: STANDARD_TEAM_LOGO,
      sport: "Basketball",
      targetTournamentTitle: "National Universities Basketball Championship 2026",
      captainName: "Nouran El-Sayed",
      captainEmail: "nouran.elsayed@sci.cu.edu.eg",
      status: "pending",
      teamMembers: [
        {
          studentId: "SCI-2023-1490",
          name: "Nouran El-Sayed",
          jerseyNumber: 7,
          position: "Point Guard (PG)",
          faculty: "Faculty of Science",
          isEnrolledVerified: true,
        },
        {
          studentId: "MED-2022-0941",
          name: "Yasmine Ahmed Zaki",
          jerseyNumber: 12,
          position: "Center (C)",
          faculty: "Faculty of Medicine",
          isEnrolledVerified: true,
        },
      ],
    },
    {
      id: "clr-cairo-padel",
      teamName: "Cairo Smash Padel",
      teamLogoUrl: STANDARD_TEAM_LOGO,
      sport: "Padel",
      targetTournamentTitle: "Inter-University Padel Masters 2026",
      captainName: "Mostafa Mahmoud",
      captainEmail: "mostafa.radwan@commerce.cu.edu.eg",
      status: "pending",
      teamMembers: [
        {
          studentId: "COM-2023-3109",
          name: "Mostafa Mahmoud",
          jerseyNumber: 1,
          position: "Left Court",
          faculty: "Faculty of Commerce",
          isEnrolledVerified: true,
        },
        {
          studentId: "ENG-2024-0891",
          name: "Omar Hassan",
          jerseyNumber: 2,
          position: "Right Court",
          faculty: "Faculty of Engineering",
          isEnrolledVerified: true,
        },
      ],
    },
    {
      id: "clr-cairo-volleyball",
      teamName: "Cairo Spikers",
      teamLogoUrl: STANDARD_TEAM_LOGO,
      sport: "Volleyball",
      targetTournamentTitle: "Egyptian Collegiate Volleyball Shield 2026",
      captainName: "Salma Ibraheem",
      captainEmail: "salma.ibraheem@phar.cu.edu.eg",
      status: "approved",
      officialPermitCode: "DEAN-ATH-918234",
      teamMembers: [
        {
          studentId: "PHAR-2023-1102",
          name: "Salma Ibraheem",
          jerseyNumber: 5,
          position: "Setter",
          faculty: "Faculty of Pharmacy",
          isEnrolledVerified: true,
        },
      ],
    },
  ],
}

export async function fetchUniversityDirectory(): Promise<UniversityDirectoryResponse> {
  return apiClient.get<UniversityDirectoryResponse>("/university/directory", {
    cacheTier: "TIER_A",
    cacheTags: ["university", "directory"],
    mockFallback: MOCK_UNIVERSITIES_DIRECTORY,
  })
}

export async function submitUniversityOnboarding(
  payload: UniversityOnboardingRequest,
): Promise<UniversityOnboardingResponse> {
  const result = await apiClient.post<UniversityOnboardingResponse>(
    "/university/onboarding",
    payload,
    {
      mockFallback: {
        success: true,
        universityId: payload.universityId,
        universityName: payload.universityName,
        officialTitle: payload.officialTitle,
        department: payload.department,
        officePhone: payload.officePhone,
        officeLocation: payload.officeLocation,
        isOnboardingComplete: true,
      },
    },
  )

  cacheManager.clear()
  return result
}

export async function fetchStudentQueue(universityId?: string): Promise<StudentIdQueueResponse> {
  const queryParam = universityId ? `?university_id=${encodeURIComponent(universityId)}` : ""
  return apiClient.get<StudentIdQueueResponse>(`/university/students${queryParam}`, {
    cacheTier: "TIER_B",
    cacheTags: ["university", "students", universityId || "all"],
    mockFallback: MOCK_STUDENT_QUEUE,
  })
}

export async function submitStudentClearance(
  studentId: string,
  payload: StudentClearancePayload,
): Promise<{ success: boolean }> {
  const result = await apiClient.put<{ success: boolean }>(
    `/university/students/${studentId}/clearance`,
    payload,
    {
      mockFallback: { success: true },
    },
  )

  cacheManager.invalidate(["university", "students"])
  return result
}

export async function fetchUniversityTeams(universityId?: string): Promise<UniversityTeamsResponse> {
  const queryParam = universityId ? `?university_id=${encodeURIComponent(universityId)}` : ""
  return apiClient.get<UniversityTeamsResponse>(`/university/teams${queryParam}`, {
    cacheTier: "TIER_B",
    cacheTags: ["university", "teams", universityId || "all"],
    mockFallback: MOCK_UNIVERSITY_TEAMS,
  })
}

export async function submitTeamClearance(
  teamId: string,
  payload: TeamClearancePayload,
): Promise<{ success: boolean; officialPermitCode?: string }> {
  const permitCode = payload.status === "approved" ? `DEAN-ATH-${Math.floor(100000 + Math.random() * 900000)}` : undefined

  const result = await apiClient.put<{ success: boolean; officialPermitCode?: string }>(
    `/university/teams/${teamId}/clearance`,
    {
      ...payload,
      officialPermitCode: permitCode,
    },
    {
      mockFallback: {
        success: true,
        officialPermitCode: permitCode,
      },
    },
  )

  cacheManager.invalidate(["university", "teams"])
  return result
}
