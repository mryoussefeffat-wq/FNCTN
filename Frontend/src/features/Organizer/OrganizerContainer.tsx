import { useState, useEffect, useMemo } from "react"
import Logo from "../../components/Logo"
import { useAuth } from "../../context/AuthContext"
import type { CommitteeTournament } from "../../types/organizer"
import {
  useOrganizerDashboard,
  useOrganizerTournaments,
  useVerificationDesk,
} from "../../hooks/useOrganizerPortal"
import {
  clearFeaturedTournament,
  deleteTournament,
  setFeaturedTournament,
  setTournamentVisibility,
} from "../../services/organizerService"
import OrganizerDashboardView from "./OrganizerDashboardView"
import TournamentSetupView from "./TournamentSetupView"
import ManageTeamsView from "./ManageTeamsView"
import VerificationDeskView from "./VerificationDeskView"
import FixturesControlView from "./FixturesControlView"

export type OrganizerTab = "dashboard" | "setup" | "teams" | "review" | "pitch"

interface OrganizerContainerProps {
  onBackToLanding: () => void
  onOpenFanHub?: () => void
  onOpenParticipantPortal: () => void
  onOpenUniversity?: () => void
  onLogout?: () => void
}

export default function OrganizerContainer({
  onBackToLanding,
  onOpenFanHub,
  onOpenParticipantPortal,
  onOpenUniversity,
  onLogout,
}: OrganizerContainerProps) {
  const { hasRole } = useAuth()
  const isAdmin = hasRole("ADMIN")

  const [activeTab, setActiveTab] = useState<OrganizerTab>("dashboard")
  const [selectedTournamentId, setSelectedTournamentId] = useState<string>("")
  const [dashboardActionError, setDashboardActionError] = useState<string | null>(null)
  const [mutatingTournamentId, setMutatingTournamentId] = useState<string | null>(null)

  // Live backend queries
  const {
    data: dashboardData,
    loading: dashboardLoading,
    error: dashboardError,
    refresh: refreshDashboard,
  } = useOrganizerDashboard(activeTab === "dashboard")

  const {
    tournaments: tournamentList,
    loading: tournamentsListLoading,
    refresh: refreshTournaments,
  } = useOrganizerTournaments(true)

  const {
    playerReviews,
    teamPayments,
    loading: reviewLoading,
    error: reviewError,
    resolvePlayer,
    resolvePayment,
  } = useVerificationDesk(activeTab === "review")

  // Auto-select first tournament when list loads
  useEffect(() => {
    if (!selectedTournamentId && tournamentList.length > 0) {
      setSelectedTournamentId(tournamentList[0].id)
    } else if (
      selectedTournamentId &&
      tournamentList.length > 0 &&
      !tournamentList.some((t) => t.id === selectedTournamentId)
    ) {
      setSelectedTournamentId(tournamentList[0].id)
    }
  }, [tournamentList, selectedTournamentId])

  const dashboardTournaments: CommitteeTournament[] = useMemo(() => {
    return (dashboardData?.tournaments ?? []).map((t) => ({
      id: t.id,
      title: t.title,
      sport: t.sport || "Football",
      universityLeague: t.universityLeague || "",
      status: t.status,
      startDate: t.startDate ?? null,
      endDate: t.endDate ?? null,
      venue: t.venue,
      pitchName: t.pitchName || "",
      city: t.city ?? null,
      coverImageUrl: t.coverImageUrl ?? null,
      isPublished: Boolean(t.isPublished),
      isFeatured: Boolean(t.isFeatured),
      maxTeams: t.maxTeams,
      enrolledTeamsCount: t.enrolledTeamsCount,
      entryFeeEgp: t.entryFeeEgp,
      prizePoolEgp: t.prizePoolEgp ?? null,
      showPrizePool: Boolean(t.showPrizePool),
      showFanTickets: Boolean(t.showFanTickets),
      showTicketCapacity: Boolean(t.showTicketCapacity),
      fanTicketModalities: t.fanTicketModalities ?? null,
      fanTickets: t.fanTickets || [],
      paymentInstructions: "",
      rules: {
        matchDurationMinutes: 90,
        extraTimeEnabled: false,
        penaltyShootoutEnabled: false,
        maxSubstitutes: 5,
        summary: "",
      },
      fanServices: t.fanServices || [],
      sponsors: [],
      collectedFeesEgp: t.collectedFeesEgp,
      totalExpectedFeesEgp: t.totalExpectedFeesEgp,
      pendingVerificationsCount: t.pendingVerificationsCount,
    }))
  }, [dashboardData])

  const pendingIdCount =
    activeTab === "review"
      ? playerReviews.filter((p) => p.status === "pending").length
      : (dashboardData?.pendingIdCount ?? 0)
  const pendingFeeCount =
    activeTab === "review"
      ? teamPayments.filter((p) => p.status === "pending").length
      : (dashboardData?.pendingFeeCount ?? 0)

  function extractActionError(err: unknown, fallback: string): string {
    if (
      err &&
      typeof err === "object" &&
      "detail" in err &&
      typeof (err as { detail: unknown }).detail === "string"
    ) {
      return (err as { detail: string }).detail
    }
    if (err instanceof Error && err.message) return err.message
    return fallback
  }

  async function handleDeleteTournamentFromDashboard(tournamentId: string) {
    setDashboardActionError(null)
    setMutatingTournamentId(tournamentId)
    try {
      await deleteTournament(tournamentId)
      await Promise.all([refreshDashboard(), refreshTournaments()])
    } catch (err) {
      setDashboardActionError(extractActionError(err, "Failed to delete tournament"))
    } finally {
      setMutatingTournamentId(null)
    }
  }

  async function handleToggleVisibilityFromDashboard(
    tournamentId: string,
    isPublished: boolean,
  ) {
    setDashboardActionError(null)
    setMutatingTournamentId(tournamentId)
    try {
      await setTournamentVisibility(tournamentId, isPublished)
      await Promise.all([refreshDashboard(), refreshTournaments()])
    } catch (err) {
      setDashboardActionError(extractActionError(err, "Failed to update website visibility"))
    } finally {
      setMutatingTournamentId(null)
    }
  }

  async function handleToggleFeaturedFromDashboard(
    tournamentId: string,
    isCurrentlyFeatured: boolean,
  ) {
    setDashboardActionError(null)
    setMutatingTournamentId(tournamentId)
    try {
      if (isCurrentlyFeatured) {
        await clearFeaturedTournament()
      } else {
        await setFeaturedTournament(tournamentId)
      }
      await Promise.all([refreshDashboard(), refreshTournaments()])
    } catch (err) {
      setDashboardActionError(
        extractActionError(err, "Failed to update featured website tournament"),
      )
    } finally {
      setMutatingTournamentId(null)
    }
  }

  async function handleTournamentsMutated(newSelectedId?: string) {
    await Promise.all([refreshTournaments(), refreshDashboard()])
    if (newSelectedId) {
      setSelectedTournamentId(newSelectedId)
    }
  }

  return (
    <div className="min-h-screen w-full bg-[#000000] font-sans text-white selection:bg-[#A60E13] selection:text-white pb-24 sm:pb-16">
      {/* ---------------- 1. STICKY ORGANIZER HEADER ---------------- */}
      <header className="sticky top-0 z-40 border-b border-[#1F1F24] bg-[#000000]/95 backdrop-blur-xl transition-all">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-8">
          {/* Logo & Role Badge */}
          <div className="flex items-center gap-3">
            <Logo
              size="text-xl sm:text-2xl"
              subtitle="Committee Pitch Tools"
              onClick={onBackToLanding}
            />
            <span className="hidden sm:inline-block rounded-md border border-[#A60E13]/40 bg-[#A60E13]/10 px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-[#A60E13]">
              Pitch-Side Staff
            </span>
          </div>

          {/* Desktop Nav Items */}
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
              Organizers Dashboard
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab("setup")
                window.scrollTo({ top: 0, behavior: "smooth" })
              }}
              className={`hover:text-[#A60E13] transition cursor-pointer ${
                activeTab === "setup" ? "text-[#A60E13] font-bold" : "text-[#8E8E93]"
              }`}
            >
              Tournaments Studio
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab("teams")
                window.scrollTo({ top: 0, behavior: "smooth" })
              }}
              className={`hover:text-[#A60E13] transition cursor-pointer ${
                activeTab === "teams" ? "text-[#A60E13] font-bold" : "text-[#8E8E93]"
              }`}
            >
              Manage Teams
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab("pitch")
                window.scrollTo({ top: 0, behavior: "smooth" })
              }}
              className={`flex items-center gap-1.5 hover:text-[#A60E13] transition cursor-pointer ${
                activeTab === "pitch" ? "text-[#A60E13] font-bold" : "text-[#8E8E93]"
              }`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#A60E13] animate-pulse" />
              <span>Fixtures Control</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab("review")
                window.scrollTo({ top: 0, behavior: "smooth" })
              }}
              className={`flex items-center gap-1.5 hover:text-[#A60E13] transition cursor-pointer ${
                activeTab === "review" ? "text-[#A60E13] font-bold" : "text-[#8E8E93]"
              }`}
            >
              <span>Review Desk</span>
              {pendingIdCount > 0 && (
                <span className="rounded-full bg-[#A60E13] px-1.5 py-0.2 text-[9px] font-black text-white">
                  {pendingIdCount}
                </span>
              )}
            </button>
          </nav>

          {/* Cross-App Navigation CTAs */}
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={onOpenParticipantPortal}
              className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#1F1F24] bg-[#0A0A0A] px-3 py-1.5 font-mono text-xs text-[#8E8E93] hover:border-[#A60E13] hover:text-white transition cursor-pointer active:scale-95"
            >
              <span className="hidden sm:inline">Athlete Portal</span>
              <span className="sm:hidden">Athlete</span>
            </button>

            {onOpenUniversity && (
              <button
                type="button"
                onClick={onOpenUniversity}
                className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#1F1F24] bg-[#0A0A0A] px-3 py-1.5 font-mono text-xs text-[#8E8E93] hover:border-[#A60E13] hover:text-white transition cursor-pointer active:scale-95"
              >
                <span className="hidden sm:inline">University</span>
                <span className="sm:hidden">Uni</span>
              </button>
            )}

            {onOpenFanHub && (
              <button
                type="button"
                onClick={onOpenFanHub}
                className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#A60E13]/50 bg-[#A60E13]/10 px-3 py-1.5 font-mono text-xs text-white hover:bg-[#A60E13] transition cursor-pointer active:scale-95"
              >
                <span className="hidden sm:inline">Fan Hub</span>
                <span className="sm:hidden">Fans</span>
              </button>
            )}

            <button
              type="button"
              onClick={onBackToLanding}
              className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#1F1F24] bg-[#0A0A0A] px-3 py-1.5 font-mono text-xs text-[#8E8E93] hover:border-white transition cursor-pointer active:scale-95"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M19 12H5M12 19l-7-7 7-7" />
              </svg>
              <span className="hidden sm:inline">Website</span>
              <span className="sm:hidden">Exit</span>
            </button>

            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#A60E13]/40 bg-[#A60E13]/10 px-3 py-1.5 font-mono text-xs text-[#FF6B70] hover:bg-[#A60E13] hover:text-white transition cursor-pointer active:scale-95"
                title="Log Out of Staff Account"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
                <span className="hidden sm:inline">Log Out</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* ---------------- 2. MAIN CONTAINER CONTENT ---------------- */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-8 sm:py-8">
        {activeTab === "dashboard" && (
          <OrganizerDashboardView
            tournaments={dashboardTournaments}
            distinctUniversitiesCount={dashboardData?.distinctUniversitiesCount ?? 0}
            pendingIdCount={pendingIdCount}
            pendingFeeCount={pendingFeeCount}
            loading={dashboardLoading}
            error={dashboardActionError || dashboardError}
            canDelete={isAdmin}
            mutatingTournamentId={mutatingTournamentId}
            onRetry={() => {
              setDashboardActionError(null)
              void refreshDashboard()
            }}
            onOpenPitchController={(id) => {
              setSelectedTournamentId(id)
              setActiveTab("pitch")
              window.scrollTo({ top: 0, behavior: "smooth" })
            }}
            onOpenReviewDesk={(id) => {
              setSelectedTournamentId(id)
              setActiveTab("review")
              window.scrollTo({ top: 0, behavior: "smooth" })
            }}
            onOpenSetup={(id) => {
              setSelectedTournamentId(id)
              setActiveTab("setup")
              window.scrollTo({ top: 0, behavior: "smooth" })
            }}
            onOpenStudioCreate={() => {
              setActiveTab("setup")
              window.scrollTo({ top: 0, behavior: "smooth" })
            }}
            onToggleVisibility={(id, nextPublished) =>
              void handleToggleVisibilityFromDashboard(id, nextPublished)
            }
            onToggleFeatured={(id, isCurrentlyFeatured) =>
              void handleToggleFeaturedFromDashboard(id, isCurrentlyFeatured)
            }
            onDeleteTournament={
              isAdmin ? (id) => void handleDeleteTournamentFromDashboard(id) : undefined
            }
          />
        )}

        {activeTab === "setup" && (
          <TournamentSetupView
            selectedTournamentId={selectedTournamentId || null}
            tournamentsList={tournamentList}
            tournamentsListLoading={tournamentsListLoading}
            canDelete={isAdmin}
            onSelectTournament={(id) => setSelectedTournamentId(id)}
            onTournamentsMutated={handleTournamentsMutated}
            onBackToDashboard={() => setActiveTab("dashboard")}
            onOpenManageTeams={() => {
              setActiveTab("teams")
              window.scrollTo({ top: 0, behavior: "smooth" })
            }}
          />
        )}

        {activeTab === "teams" && (
          <ManageTeamsView
            tournamentsList={tournamentList}
            onTournamentsMutated={() => void handleTournamentsMutated()}
            onBackToDashboard={() => setActiveTab("dashboard")}
          />
        )}

        {activeTab === "review" && (
          <div className="space-y-4">
            {reviewError && (
              <div className="rounded-xl border border-[#A60E13]/60 bg-[#A60E13]/15 px-4 py-3 font-mono text-xs text-[#FF6B70]">
                ⚠️ {reviewError}
              </div>
            )}
            {reviewLoading && playerReviews.length === 0 && teamPayments.length === 0 ? (
              <div className="rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-12 text-center font-mono text-xs text-[#8E8E93]">
                Loading Review Desk...
              </div>
            ) : (
              <VerificationDeskView
                playerReviews={playerReviews}
                teamPayments={teamPayments}
                onResolvePlayer={(id, st, reason) => void resolvePlayer(id, st, reason)}
                onResolvePayment={(id, st, reason) => void resolvePayment(id, st, reason)}
                onBackToDashboard={() => setActiveTab("dashboard")}
              />
            )}
          </div>
        )}

        {activeTab === "pitch" && (
          <FixturesControlView
            selectedTournamentId={selectedTournamentId || null}
            tournamentsList={tournamentList}
            tournamentsListLoading={tournamentsListLoading}
            onSelectTournament={(id) => setSelectedTournamentId(id)}
            onBackToDashboard={() => setActiveTab("dashboard")}
            onOpenManageTeams={() => {
              setActiveTab("teams")
              window.scrollTo({ top: 0, behavior: "smooth" })
            }}
            onOpenBracketSetup={() => {
              setActiveTab("setup")
              window.scrollTo({ top: 0, behavior: "smooth" })
            }}
          />
        )}
      </main>

      {/* ---------------- 3. MOBILE FIXED BOTTOM NAVIGATION ---------------- */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[#1F1F24] bg-[#000000]/95 px-1 pb-[max(0.75rem,calc(0.5rem+env(safe-area-inset-bottom,0px)))] pt-2 backdrop-blur-md md:hidden">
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
            setActiveTab("setup")
            window.scrollTo({ top: 0, behavior: "smooth" })
          }}
          className={`flex min-h-[48px] flex-col items-center justify-center gap-1 py-1 transition-all active:scale-95 cursor-pointer ${
            activeTab === "setup" ? "text-[#A60E13] font-bold" : "text-[#8E8E93]"
          }`}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
          <span className="font-mono text-[9px] uppercase tracking-wider">Studio</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("teams")
            window.scrollTo({ top: 0, behavior: "smooth" })
          }}
          className={`flex min-h-[48px] flex-col items-center justify-center gap-1 py-1 transition-all active:scale-95 cursor-pointer ${
            activeTab === "teams" ? "text-[#A60E13] font-bold" : "text-[#8E8E93]"
          }`}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
          <span className="font-mono text-[9px] uppercase tracking-wider">Teams</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("pitch")
            window.scrollTo({ top: 0, behavior: "smooth" })
          }}
          className={`flex min-h-[48px] flex-col items-center justify-center gap-1 py-1 transition-all active:scale-95 cursor-pointer ${
            activeTab === "pitch" ? "text-[#A60E13] font-bold" : "text-[#8E8E93]"
          }`}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <polygon points="10 8 16 12 10 16 10 8" />
          </svg>
          <span className="font-mono text-[9px] uppercase tracking-wider">Fixtures</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("review")
            window.scrollTo({ top: 0, behavior: "smooth" })
          }}
          className={`flex min-h-[48px] flex-col items-center justify-center gap-1 py-1 transition-all active:scale-95 cursor-pointer ${
            activeTab === "review" ? "text-[#A60E13] font-bold" : "text-[#8E8E93]"
          }`}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M9 11l3 3L22 4" />
            <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
          </svg>
          <span className="font-mono text-[9px] uppercase tracking-wider">Review Desk</span>
        </button>
      </nav>
    </div>
  )
}
