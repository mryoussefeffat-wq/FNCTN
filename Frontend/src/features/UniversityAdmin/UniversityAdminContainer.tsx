import { useState, useMemo } from "react"
import Logo from "../../components/Logo"
import type {
  UniversityAdminTab,
  UniversityProfile,
  UniversityStudentReview,
  UniversityTeamClearance,
} from "../../types/universityAdmin"
import type { AuthUser } from "../../types/api"
import { MOCK_UNIVERSITIES } from "./mockData"
import { STANDARD_UNIVERSITY_LOGO } from "../../utils/constants"
import { useStudentQueue } from "../../hooks/useStudentQueue"
import { useUniversityTeams } from "../../hooks/useUniversityTeams"
import UniversityDashboardView from "./UniversityDashboardView"
import StudentIdVerificationView from "./StudentIdVerificationView"
import TeamApprovalsView from "./TeamApprovalsView"
import StudentIdInspectModal from "./components/StudentIdInspectModal"
import StudentRejectModal from "./components/StudentRejectModal"
import TeamClearanceModal from "./components/TeamClearanceModal"

interface UniversityAdminContainerProps {
  onBackToLanding: () => void
  onOpenFanHub?: () => void
  onOpenParticipantPortal: () => void
  onOpenOrganizer: () => void
  universityId?: string | null
  user?: AuthUser | null
  onLogout?: () => void
}

export default function UniversityAdminContainer({
  onBackToLanding,
  onOpenFanHub,
  onOpenParticipantPortal,
  onOpenOrganizer,
  universityId,
  user,
  onLogout,
}: UniversityAdminContainerProps) {
  const [activeTab, setActiveTab] = useState<UniversityAdminTab>("dashboard")

  // State data for university directory / profile
  const [universities, setUniversities] = useState<UniversityProfile[]>(MOCK_UNIVERSITIES)

  // Active Modals
  const [inspectingStudent, setInspectingStudent] = useState<UniversityStudentReview | null>(null)
  const [rejectingStudent, setRejectingStudent] = useState<UniversityStudentReview | null>(null)
  const [inspectingTeam, setInspectingTeam] = useState<UniversityTeamClearance | null>(null)

  // Effective University Scoping
  const effectiveUniversityId = universityId || user?.universityId || "72186359-6d4a-4cb0-a0ce-6c6a67144c5b"

  // Live Backend Data Hooks (Tier B - 2 min cache, optimistic updates)
  const {
    students,
    pendingCount: pendingStudentCount,
    reviewStudent,
    loading: loadingStudents,
    rawQueue,
  } = useStudentQueue(effectiveUniversityId)

  const {
    teams,
    pendingCount: pendingTeamCount,
    endorseTeam,
    loading: loadingTeams,
    refetch: refetchTeams,
  } = useUniversityTeams(effectiveUniversityId)

  // Selected University Context - strictly scoped to this admin's university
  const currentUniversity: UniversityProfile = useMemo(() => {
    // 1. Priority: live universityName returned directly from Supabase
    const liveName = rawQueue?.universityName

    // 2. Match in universities list by ID, shortCode, or live university name
    const found =
      universities.find((u) => u.id === effectiveUniversityId) ||
      universities.find(
        (u) =>
          (liveName && (u.name.toLowerCase().includes(liveName.toLowerCase()) || liveName.toLowerCase().includes(u.name.toLowerCase()) || liveName.toLowerCase().includes(u.shortCode.toLowerCase()))) ||
          effectiveUniversityId.toLowerCase().includes(u.shortCode.toLowerCase()) ||
          u.name.toLowerCase().includes(effectiveUniversityId.toLowerCase()) ||
          effectiveUniversityId.toLowerCase().includes(u.name.toLowerCase()),
      )

    const finalName =
      (liveName && liveName !== "University Directorate")
        ? liveName
        : found?.name || "German University in Cairo (GUC)"

    const resolvedArabic =
      found?.arabicName ||
      (finalName.includes("Cairo University")
        ? "جامعة القاهرة"
        : finalName.includes("German") || finalName.includes("GUC")
        ? "الجامعة الألمانية بالقاهرة"
        : finalName.includes("American") || finalName.includes("AUC")
        ? "الجامعة الأمريكية بالقاهرة"
        : finalName.includes("Ain Shams") || finalName.includes("ASU")
        ? "جامعة عين شمس"
        : "الإدارة العامة للنشاط الرياضي")

    const verifiedAthletes = students.filter((s) => s.status === "approved").length
    const activeTeams = teams.filter((t) => t.status === "approved").length

    return {
      id: effectiveUniversityId,
      name: finalName,
      arabicName: resolvedArabic,
      shortCode: found?.shortCode || "GUC",
      logoUrl: STANDARD_UNIVERSITY_LOGO,
      campusLocation: found?.campusLocation || "New Cairo",
      accreditationCode: "EUSF-REG-2026",
      athleticDirectorName: "Directorate",
      contactEmail: user?.email || "athletics@guc.edu.eg",
      verifiedAthletesCount: verifiedAthletes,
      activeTeamsCount: activeTeams,
    }
  }, [universities, effectiveUniversityId, user, students, teams, rawQueue?.universityName])

  // Filter students and teams strictly for this administrator's university
  const universityStudents = useMemo(() => {
    return students.filter(
      (s) =>
        !s.universityId ||
        s.universityId === effectiveUniversityId ||
        s.universityId === currentUniversity.id ||
        (effectiveUniversityId.includes("cu") && s.universityId === "univ-cu") ||
        (effectiveUniversityId.includes("cairo") && s.universityId === "univ-cu") ||
        (effectiveUniversityId.includes("auc") && s.universityId === "univ-auc") ||
        (effectiveUniversityId.includes("guc") && s.universityId === "univ-guc") ||
        (effectiveUniversityId.includes("asu") && s.universityId === "univ-asu"),
    )
  }, [students, effectiveUniversityId, currentUniversity.id])

  const universityTeams = useMemo(() => {
    return teams.filter(
      (t) =>
        !t.universityId ||
        t.universityId === effectiveUniversityId ||
        t.universityId === currentUniversity.id ||
        (effectiveUniversityId.includes("cu") && t.universityId === "univ-cu") ||
        (effectiveUniversityId.includes("cairo") && t.universityId === "univ-cu") ||
        (effectiveUniversityId.includes("auc") && t.universityId === "univ-auc") ||
        (effectiveUniversityId.includes("guc") && t.universityId === "univ-guc") ||
        (effectiveUniversityId.includes("asu") && t.universityId === "univ-asu"),
    )
  }, [teams, effectiveUniversityId, currentUniversity.id])

  // Handlers
  async function handleApproveStudent(studentId: string) {
    await reviewStudent(studentId, "approved")
    refetchTeams()
  }

  async function handleConfirmRejectStudent(studentId: string, reason: string) {
    await reviewStudent(studentId, "rejected", reason)
  }

  async function handleApproveTeam(clearanceId: string, permitCode: string) {
    await endorseTeam(clearanceId, "approved", permitCode)
  }

  async function handleRejectTeam(clearanceId: string, reason: string) {
    await endorseTeam(clearanceId, "rejected", undefined, reason)
  }

  return (
    <div className="min-h-screen w-full bg-[#000000] font-sans text-white selection:bg-[#A60E13] selection:text-white pb-24 sm:pb-16">
      {/* ---------------- 1. STICKY UNIVERSITY ADMIN HEADER ---------------- */}
      <header className="sticky top-0 z-40 border-b border-[#1F1F24] bg-[#000000]/95 backdrop-blur-xl transition-all">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-8">
          {/* Logo & Locked Institution Crest Badge */}
          <div className="flex items-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() => {
                setActiveTab("dashboard")
                window.scrollTo({ top: 0, behavior: "smooth" })
              }}
              className="flex items-center gap-2 cursor-pointer text-left"
              aria-label="University Directorate Home"
            >
              <Logo size="text-xl sm:text-2xl" subtitle="University Directorate" />
            </button>

            {/* Locked Institution Credential Badge (Replaces free dropdown switcher) */}
            <div className="flex items-center gap-2 sm:gap-2.5 rounded-xl border border-[#1F1F24] bg-[#0A0A0A] px-2.5 py-1.5 sm:px-3 sm:py-1.5 shadow-sm">
              <img
                src={currentUniversity.logoUrl || STANDARD_UNIVERSITY_LOGO}
                alt={currentUniversity.name}
                className="h-6 w-6 rounded-lg object-cover border border-[#1F1F24] shrink-0"
                onError={(e) => {
                  e.currentTarget.src = STANDARD_UNIVERSITY_LOGO
                }}
              />
              <div className="flex flex-col text-left">
                <div className="flex items-center gap-1.5">
                  <span className="font-sans text-xs font-bold text-white max-w-[120px] sm:max-w-[200px] truncate">
                    {currentUniversity.name}
                  </span>
                  <span className="hidden sm:inline-block rounded bg-emerald-500/20 px-1 py-0.2 font-mono text-[9px] font-bold text-emerald-400 border border-emerald-500/30">
                    VERIFIED
                  </span>
                </div>
                <span className="font-mono text-[9px] text-[#8E8E93] truncate max-w-[130px] sm:max-w-[190px]">
                  Official University Directorate
                </span>
              </div>
            </div>
          </div>

          {/* Desktop Nav Tabs */}
          <nav className="hidden md:flex items-center gap-6 text-xs font-mono">
            <button
              type="button"
              onClick={() => {
                setActiveTab("dashboard")
                window.scrollTo({ top: 0, behavior: "smooth" })
              }}
              className={`hover:text-[#A60E13] transition cursor-pointer ${
                activeTab === "dashboard" ? "text-[#A60E13] font-bold" : "text-[#8E8E93]"
              }`}
            >
              Dashboard
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab("students")
                window.scrollTo({ top: 0, behavior: "smooth" })
              }}
              className={`flex items-center gap-1.5 hover:text-[#A60E13] transition cursor-pointer ${
                activeTab === "students" ? "text-[#A60E13] font-bold" : "text-[#8E8E93]"
              }`}
            >
              <span>Student IDs</span>
              {pendingStudentCount > 0 && (
                <span className="rounded-full bg-[#A60E13] px-1.5 py-0.2 text-[9px] font-black text-white">
                  {pendingStudentCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab("teams")
                window.scrollTo({ top: 0, behavior: "smooth" })
              }}
              className={`flex items-center gap-1.5 hover:text-[#A60E13] transition cursor-pointer ${
                activeTab === "teams" ? "text-[#A60E13] font-bold" : "text-[#8E8E93]"
              }`}
            >
              <span>Team Approvals</span>
              {pendingTeamCount > 0 && (
                <span className="rounded-full bg-amber-500 text-black px-1.5 py-0.2 text-[9px] font-black">
                  {pendingTeamCount}
                </span>
              )}
            </button>
          </nav>

          {/* Header Action & Sign Out */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            {onOpenFanHub && (
              <button
                type="button"
                onClick={onOpenFanHub}
                className="hidden xl:flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#A60E13]/50 bg-[#A60E13]/10 px-3 py-1.5 font-mono text-xs text-white hover:bg-[#A60E13] transition cursor-pointer active:scale-95"
              >
                <span>Fan Hub</span>
              </button>
            )}

            {onLogout ? (
              <button
                type="button"
                onClick={onLogout}
                className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-1.5 font-mono text-xs text-red-300 hover:bg-red-500 hover:text-white transition cursor-pointer active:scale-95"
                title="Sign Out of University Directorate"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onBackToLanding}
                className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#1F1F24] bg-[#0A0A0A] px-3 py-1.5 font-mono text-xs text-[#8E8E93] hover:border-white transition cursor-pointer active:scale-95"
                title="Exit to Platform"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
                <span className="hidden sm:inline">Exit</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* ---------------- 2. MAIN VIEW CONTENT ---------------- */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-8 sm:py-8">
        {activeTab === "dashboard" && (
          <UniversityDashboardView
            university={currentUniversity}
            studentReviews={universityStudents}
            teamClearances={universityTeams}
            onOpenStudentQueue={() => {
              setActiveTab("students")
              window.scrollTo({ top: 0, behavior: "smooth" })
            }}
            onOpenTeamQueue={() => {
              setActiveTab("teams")
              window.scrollTo({ top: 0, behavior: "smooth" })
            }}
            onInspectStudent={(student) => setInspectingStudent(student)}
            onInspectTeam={(team) => setInspectingTeam(team)}
          />
        )}

        {activeTab === "students" && (
          <StudentIdVerificationView
            studentReviews={universityStudents}
            onInspectStudent={(student) => setInspectingStudent(student)}
            onApproveStudent={handleApproveStudent}
            onRejectStudentClick={(student) => setRejectingStudent(student)}
            onBackToDashboard={() => {
              setActiveTab("dashboard")
              window.scrollTo({ top: 0, behavior: "smooth" })
            }}
          />
        )}

        {activeTab === "teams" && (
          <TeamApprovalsView
            teamClearances={universityTeams}
            onInspectTeam={(team) => setInspectingTeam(team)}
            onApproveTeam={handleApproveTeam}
            onDenyTeamClick={(team) => setInspectingTeam(team)}
            onBackToDashboard={() => {
              setActiveTab("dashboard")
              window.scrollTo({ top: 0, behavior: "smooth" })
            }}
          />
        )}
      </main>

      {/* ---------------- 3. MODALS ---------------- */}
      {/* Student ID Inspection Modal */}
      <StudentIdInspectModal
        student={inspectingStudent}
        isOpen={Boolean(inspectingStudent)}
        onClose={() => setInspectingStudent(null)}
        onApprove={handleApproveStudent}
        onOpenRejectModal={(student) => {
          setInspectingStudent(null)
          setRejectingStudent(student)
        }}
      />

      {/* Student Rejection Modal */}
      <StudentRejectModal
        student={rejectingStudent}
        isOpen={Boolean(rejectingStudent)}
        onClose={() => setRejectingStudent(null)}
        onConfirmReject={handleConfirmRejectStudent}
      />

      {/* Team Clearance Audit & Permit Modal */}
      <TeamClearanceModal
        clearance={inspectingTeam}
        isOpen={Boolean(inspectingTeam)}
        onClose={() => setInspectingTeam(null)}
        onApproveTeam={handleApproveTeam}
        onRejectTeam={handleRejectTeam}
      />

      {/* ---------------- 4. MOBILE BOTTOM TAB NAVIGATION ---------------- */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[#1F1F24] bg-[#000000]/95 backdrop-blur-xl px-2 py-2 flex items-center justify-around font-mono text-[10px]">
        <button
          type="button"
          onClick={() => {
            setActiveTab("dashboard")
            window.scrollTo({ top: 0, behavior: "smooth" })
          }}
          className={`flex flex-col items-center gap-1 py-1 px-3 rounded-xl transition ${
            activeTab === "dashboard" ? "text-[#A60E13] font-bold" : "text-[#8E8E93]"
          }`}
        >
          <span className="text-base">🏛️</span>
          <span>Overview</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("students")
            window.scrollTo({ top: 0, behavior: "smooth" })
          }}
          className={`relative flex flex-col items-center gap-1 py-1 px-3 rounded-xl transition ${
            activeTab === "students" ? "text-[#A60E13] font-bold" : "text-[#8E8E93]"
          }`}
        >
          <span className="text-base">🪪</span>
          <span>Student IDs</span>
          {pendingStudentCount > 0 && (
            <span className="absolute top-0 right-1.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#A60E13] text-[8px] font-black text-white">
              {pendingStudentCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("teams")
            window.scrollTo({ top: 0, behavior: "smooth" })
          }}
          className={`relative flex flex-col items-center gap-1 py-1 px-3 rounded-xl transition ${
            activeTab === "teams" ? "text-[#A60E13] font-bold" : "text-[#8E8E93]"
          }`}
        >
          <span className="text-base">🛡️</span>
          <span>Clearance</span>
          {pendingTeamCount > 0 && (
            <span className="absolute top-0 right-1.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-amber-500 text-[8px] font-black text-black">
              {pendingTeamCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onBackToLanding}
          className="flex flex-col items-center gap-1 py-1 px-3 text-[#8E8E93] hover:text-white transition"
        >
          <span className="text-base">🚪</span>
          <span>Exit</span>
        </button>
      </div>
    </div>
  )
}
