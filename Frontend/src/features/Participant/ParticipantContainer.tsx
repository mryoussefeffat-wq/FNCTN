import { useState, useEffect } from "react"
import Logo from "../../components/Logo"
import type {
  AthleteProfile,
  ParticipantTeam,
  UpcomingMatch,
  ParticipantAlert,
} from "../../types/participant"
import type { UpdateAthleteProfilePayload } from "../../types/api"
import {
  EMPTY_ATHLETE_PROFILE,
} from "./mockData"
import { STANDARD_TEAM_LOGO } from "../../utils/constants"
import { STATIC_ASSETS } from "../../data/staticAssets"
import { useAthleteDashboard, useAthleteProfile } from "../../hooks"
import PlayerDashboard from "./PlayerDashboard"
import ProfileSettingsView from "./ProfileSettingsView"

export type ParticipantTab = "dashboard" | "profile" | "teams" | "settings"

interface ParticipantContainerProps {
  onBackToLanding?: () => void
  onOpenFanHub?: () => void
  onOpenOrganizer?: () => void
  onOpenUniversity?: () => void
  onLogout: () => void
}

export default function ParticipantContainer({
  onBackToLanding,
  onOpenFanHub,
  onOpenOrganizer,
  onOpenUniversity,
  onLogout,
}: ParticipantContainerProps) {
  const [activeTab, setActiveTab] = useState<ParticipantTab>(() => {
    try {
      const savedTab = localStorage.getItem("fnctn_athlete_active_tab") as ParticipantTab | null
      // Team Hub is currently deactivated; only allow dashboard and profile tabs
      if (savedTab && ["dashboard", "profile"].includes(savedTab)) {
        return savedTab
      }
    } catch {}
    return "dashboard"
  })

  useEffect(() => {
    try {
      localStorage.setItem("fnctn_athlete_active_tab", activeTab)
    } catch {}
  }, [activeTab])

  // Live queries to /api/athlete/dashboard and /api/athlete/profile (Team Hub deactivated)
  const {
    data: dashboardData,
    loading: isDashboardLoading,
  } = useAthleteDashboard()

  const {
    profile: liveProfile,
    isInitialLoading: isProfileInitialLoading,
    isSaving,
    updateProfile,
  } = useAthleteProfile()

  const athlete = liveProfile || EMPTY_ATHLETE_PROFILE
  const matches: UpcomingMatch[] = dashboardData?.upcomingMatches ?? []
  const alerts: ParticipantAlert[] = dashboardData?.alerts ?? []

  const [teams, setTeams] = useState<ParticipantTeam[]>([])

  // Synchronize teams state with backend dashboardData activeTeamSummary
  useEffect(() => {
    if (dashboardData?.activeTeamSummary) {
      const summary = dashboardData.activeTeamSummary
      const isCaptain = Boolean(summary.isCaptain || summary.role?.toLowerCase() === "captain")
      setTeams((prev) => {
        const existing = prev.find((t) => t.id === summary.id)
        if (existing && existing.roster.length > 1) {
          return prev
        }
        return [
          {
            id: summary.id,
            name: summary.name,
            code: summary.code,
            sport: athlete.sports?.[0] || "Football",
            university: athlete.university || "University",
            logoUrl: STANDARD_TEAM_LOGO,
            color: "#A60E13",
            captainId: isCaptain ? athlete.id : "team-captain",
            captainName: isCaptain ? `${athlete.firstName} ${athlete.lastName}`.trim() : "Team Captain",
            createdAt: new Date().toISOString().split("T")[0],
            record: { wins: 0, losses: 0, draws: 0 },
            appliedTournaments: [],
            roster: [
              {
                id: athlete.id,
                name: `${athlete.firstName} ${athlete.lastName}`.trim() || "Athlete",
                role: isCaptain ? "Captain" : "Player",
                jerseyNumber: athlete.jerseyNumber || 0,
                position: athlete.primaryPosition || "Player",
                university: athlete.university || "University",
                avatarUrl: STATIC_ASSETS.athleteAvatar,
                verificationStatus: athlete.overallVerificationStatus,
              },
            ],
          },
        ]
      })
    } else if (dashboardData && !dashboardData.activeTeamSummary) {
      setTeams([])
    }
  }, [
    dashboardData,
    athlete.id,
    athlete.firstName,
    athlete.lastName,
    athlete.university,
    athlete.jerseyNumber,
    athlete.primaryPosition,
    athlete.sports,
    athlete.overallVerificationStatus,
  ])


  async function handleSaveProfile(updated: AthleteProfile) {
    const payload: UpdateAthleteProfilePayload = {
      university: updated.university,
      phone: updated.phone,
      studentIdCardUrl: updated.studentIdDoc?.fileUrl,
      nationalIdFrontUrl: updated.nationalIdDoc?.fileUrl,
      faculty: updated.faculty,
      academicYear: updated.academicYear,
      studentIdNumber: updated.studentIdNumber,
      nationalIdNumber: updated.nationalIdNumber,
      sports: updated.sports,
      primaryPosition: updated.primaryPosition,
      jerseyNumber:
        typeof updated.jerseyNumber === "number" && !isNaN(updated.jerseyNumber)
          ? updated.jerseyNumber
          : typeof updated.jerseyNumber === "string" && (updated.jerseyNumber as string).trim() !== ""
          ? parseInt(updated.jerseyNumber, 10) || undefined
          : undefined,
      dominantFoot: updated.dominantFoot,
      heightCm:
        typeof updated.heightCm === "number" && !isNaN(updated.heightCm)
          ? updated.heightCm
          : typeof updated.heightCm === "string" && (updated.heightCm as string).trim() !== ""
          ? parseInt(updated.heightCm, 10) || undefined
          : undefined,
      weightKg:
        typeof updated.weightKg === "number" && !isNaN(updated.weightKg)
          ? updated.weightKg
          : typeof updated.weightKg === "string" && (updated.weightKg as string).trim() !== ""
          ? parseInt(updated.weightKg, 10) || undefined
          : undefined,
      bio: updated.bio,
    }
    const saved = await updateProfile(payload)

    // Update team roster entry for athlete if member in any team
    setTeams((prevTeams) =>
      prevTeams.map((t) => ({
        ...t,
        roster: t.roster.map((m) =>
          m.id === updated.id
            ? {
                ...m,
                name: `${updated.firstName} ${updated.lastName}`.trim(),
                position: updated.primaryPosition,
                jerseyNumber: updated.jerseyNumber || 0,
                verificationStatus: updated.overallVerificationStatus,
              }
            : m
        ),
      }))
    )

    return saved
  }

  return (
    <div className="min-h-screen w-full bg-[#000000] font-sans text-white selection:bg-[#A60E13] selection:text-white pb-24 sm:pb-16">
      {/* ---------------- ATHLETE PORTAL GLOBAL STICKY HEADER ---------------- */}
      <header className="sticky top-0 z-40 border-b border-[#1F1F24] bg-[#000000]/95 backdrop-blur-xl transition-all">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-8">
          {/* Logo & Sub-tag */}
          <div className="flex items-center gap-3">
            <Logo
              size="text-xl sm:text-2xl"
              subtitle="Athlete Portal"
              onClick={onBackToLanding}
            />
            <span className="hidden sm:inline-block rounded-md border border-[#A60E13]/40 bg-[#A60E13]/10 px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-[#A60E13]">
              Collegiate Athlete Area
            </span>
          </div>

          {/* Center Navigation Links (Desktop) */}
          <nav className="hidden md:flex items-center gap-6 text-xs font-mono">
            <button
              id="athlete-nav-dashboard"
              type="button"
              onClick={() => {
                setActiveTab("dashboard")
                window.scrollTo({ top: 0, behavior: "smooth" })
              }}
              className={`hover:text-[#A60E13] transition cursor-pointer ${
                activeTab === "dashboard" ? "text-[#A60E13] font-bold" : "text-[#8E8E93]"
              }`}
            >
              Player Dashboard
            </button>
            {/* Team Hub navigation deactivated */}
            <button
              id="athlete-nav-profile"
              type="button"
              onClick={() => {
                setActiveTab("profile")
                window.scrollTo({ top: 0, behavior: "smooth" })
              }}
              className={`flex items-center gap-1.5 hover:text-[#A60E13] transition cursor-pointer ${
                activeTab === "profile" ? "text-[#A60E13] font-bold" : "text-[#8E8E93]"
              }`}
            >
              <span>Profile &amp; ID</span>
              {athlete.overallVerificationStatus === "verified" ? (
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              ) : (
                <span className="h-1.5 w-1.5 rounded-full bg-[#A60E13] animate-pulse" />
              )}
            </button>
          </nav>

          {/* Athlete Portal Global Action (Avatar + Log Out) */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => {
                setActiveTab("profile")
                window.scrollTo({ top: 0, behavior: "smooth" })
              }}
              className="flex items-center gap-2 rounded-full border border-[#1F1F24] bg-[#0B0B0D] py-1 pl-1 pr-3 transition hover:border-[#A60E13]/60 cursor-pointer"
              title="Open Athlete Profile"
            >
              <img
                src={STATIC_ASSETS.athleteAvatar}
                alt={`${athlete.firstName || "FNCTN"} ${athlete.lastName || "Athlete"}`.trim()}
                className="h-8 w-8 rounded-full object-cover border border-[#A60E13]/60 ring-1 ring-[#1F1F24] bg-[#0B0B0D]"
              />
              <span className="hidden sm:inline font-mono text-[11px] font-semibold text-white max-w-[110px] truncate">
                {athlete.firstName || "Athlete"}
              </span>
            </button>

            <button
              id="athlete-logout-btn"
              type="button"
              onClick={onLogout}
              className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#1F1F24] bg-[#0A0A0A] px-3.5 py-1.5 font-mono text-xs text-[#8E8E93] hover:border-[#A60E13] hover:text-[#A60E13] transition cursor-pointer active:scale-95 shadow-sm"
              title="Log Out of Athlete Account"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
              <span>Log Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* ---------------- MAIN CONTAINER CONTENT ---------------- */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-8 sm:py-8">
        {activeTab === "dashboard" && (
          <PlayerDashboard
            athlete={athlete}
            team={teams[0] || null}
            matches={matches}
            alerts={alerts}
            onNavigate={(t) => setActiveTab(t)}
            onOpenFanHub={onOpenFanHub}
            loading={isDashboardLoading || isProfileInitialLoading}
          />
        )}

        {activeTab === "profile" && (
          <ProfileSettingsView
            athlete={athlete}
            onSaveProfile={handleSaveProfile}
            isSaving={isSaving}
          />
        )}

        {/* Team Hub page deactivated */}
      </main>

      {/* ---------------- MOBILE FIXED BOTTOM NAVIGATION ---------------- */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-2 border-t border-[#1F1F24] bg-[#000000]/95 px-1 pb-[max(0.75rem,calc(0.5rem+env(safe-area-inset-bottom,0px)))] pt-2 backdrop-blur-md md:hidden">
        <button
          type="button"
          onClick={() => {
            setActiveTab("dashboard")
            window.scrollTo({ top: 0, behavior: "smooth" })
          }}
          className={`flex min-h-[48px] flex-col items-center justify-center gap-1 py-1 transition-all active:scale-95 cursor-pointer ${
            activeTab === "dashboard" ? "text-[#A60E13] font-bold" : "text-[#8E8E93]"
          }`}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1V11z" />
          </svg>
          <span className="font-mono text-[9px] uppercase tracking-wider">Dashboard</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("profile")
            window.scrollTo({ top: 0, behavior: "smooth" })
          }}
          className={`flex min-h-[48px] flex-col items-center justify-center gap-1 py-1 transition-all active:scale-95 cursor-pointer ${
            activeTab === "profile" ? "text-[#A60E13] font-bold" : "text-[#8E8E93]"
          }`}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <line x1="7" y1="8" x2="17" y2="8" />
            <line x1="7" y1="12" x2="13" y2="12" />
          </svg>
          <span className="font-mono text-[9px] uppercase tracking-wider">Profile &amp; ID</span>
        </button>
      </nav>
    </div>
  )
}
