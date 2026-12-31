import { useState } from "react"
import Logo from "./Logo"
import TournamentCard from "./TournamentCard"
import TournamentHubModal from "./TournamentHubModal"
import ContactSection from "./ContactSection"
import NoirMascotStage from "./NoirMascotStage"
import LegalDocumentModal, { type LegalDocumentTab } from "./LegalDocumentModal"
import { scrollToElement } from "../utils/formatters"
import {
  STATIC_ASSETS,
  getTournamentFallbackImage,
  LANDING_PLATFORM_STATS,
} from "../data/staticAssets"
import type { TournamentEvent, EventStatusTab } from "../types/tournament"
import { useLandingShowcase } from "../hooks/useLandingShowcase"

interface LandingPageProps {
  onEnterApp: () => void
  onSignUpAthlete: () => void
  onFollowScore?: (tournamentId: string) => void
  onOpenScores?: () => void
  onOpenFanHub?: (tournamentId?: string, matchId?: string) => void
  onOpenOrganizerPortal?: () => void
  onOpenUniversityPortal?: () => void
}

export default function LandingPage({
  onEnterApp,
  onSignUpAthlete,
  onFollowScore,
  onOpenScores,
  onOpenFanHub,
  onOpenOrganizerPortal,
  onOpenUniversityPortal,
}: LandingPageProps) {
  const [statusTab, setStatusTab] = useState<EventStatusTab>("upcoming")
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  // Modal for public tournament details
  const [selectedTournament, setSelectedTournament] =
    useState<TournamentEvent | null>(null)
  const [legalModalOpen, setLegalModalOpen] = useState(false)
  const [legalModalTab, setLegalModalTab] = useState<LegalDocumentTab>("terms")

  function openLegalModal(tab: LegalDocumentTab) {
    setLegalModalTab(tab)
    setLegalModalOpen(true)
  }

  // Consume live published tournaments & backend-resolved hero from GET /api/public/landing
  const {
    tournaments,
    featuredHeroTournament: featuredTournament,
    isInitialLoading,
    errorMessage: showcaseError,
    refetch: refetchShowcase,
  } = useLandingShowcase()

  const filteredEvents = tournaments.filter(
    (e) => e.statusCategory === statusTab,
  )

  const countsByStatus: Record<EventStatusTab, number> = {
    live: tournaments.filter((e) => e.statusCategory === "live").length,
    upcoming: tournaments.filter((e) => e.statusCategory === "upcoming").length,
    past: tournaments.filter((e) => e.statusCategory === "past").length,
  }

  function openTournamentHub(event: TournamentEvent) {
    if (onOpenFanHub) {
      onOpenFanHub(event.id)
      return
    }
    setSelectedTournament(event)
  }

  function handleNavClick(sectionId: string) {
    setMobileMenuOpen(false)
    scrollToElement(sectionId)
  }

  return (
    <div className="min-h-screen w-full bg-[#000000] font-sans text-white selection:bg-[#A60E13] selection:text-white">
      {/* ---------------- NAVIGATION HEADER ---------------- */}
      <header className="sticky top-0 z-40 border-b border-[#1F1F24] bg-[#000000]/95 backdrop-blur-xl transition-all">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-8 sm:py-4">
          {/* Logo: Complete wordmark FNCTN in White clean sans-serif */}
          <Logo
            size="text-2xl sm:text-3xl"
            onClick={() => handleNavClick("home")}
            className="min-h-[44px]"
          />

          {/* Desktop Nav Links */}
          <nav className="hidden items-center gap-7 lg:gap-8 md:flex">
            <button
              type="button"
              onClick={() => handleNavClick("home")}
              className="text-sm font-medium text-[#8E8E93] transition hover:text-white cursor-pointer"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => handleNavClick("events")}
              className="text-sm font-medium text-[#8E8E93] transition hover:text-white cursor-pointer"
            >
              Upcoming Events &amp; Fan Zone
            </button>
            {onOpenScores && (
              <button
                type="button"
                onClick={onOpenScores}
                className="text-sm font-semibold text-white transition hover:text-[#A60E13] cursor-pointer"
              >
                Scores
              </button>
            )}
            <button
              type="button"
              onClick={() => handleNavClick("who-are-we")}
              className="text-sm font-medium text-[#8E8E93] transition hover:text-white cursor-pointer"
            >
              Who Are We
            </button>
            <button
              type="button"
              onClick={() => handleNavClick("participate")}
              className="text-sm font-medium text-[#8E8E93] transition hover:text-white cursor-pointer"
            >
              Participate
            </button>
            <button
              type="button"
              onClick={() => handleNavClick("contact")}
              className="text-sm font-medium text-[#8E8E93] transition hover:text-white cursor-pointer"
            >
              Contact Us
            </button>
            {onOpenFanHub && (
              <button
                type="button"
                onClick={() => onOpenFanHub()}
                className="flex items-center gap-1.5 rounded-lg border border-[#A60E13]/50 bg-[#A60E13]/10 px-3 py-1 text-xs font-semibold uppercase text-white hover:bg-[#A60E13] transition cursor-pointer"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#A60E13] animate-pulse" />
                <span>Fan Hub</span>
              </button>
            )}
          </nav>

          {/* Action CTA: Only the single button with text 'Athlete Sign Up' in brand red #A60E13 */}
          <div className="hidden items-center gap-3 md:flex">
            <button
              type="button"
              onClick={onSignUpAthlete}
              className="flex min-h-[40px] items-center gap-2 rounded-xl bg-[#A60E13] px-5 py-2 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#BF1218] active:scale-95 shadow-md shadow-[#A60E13]/30 cursor-pointer"
            >
              <span>Athlete Sign Up</span>
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
              >
                <path d="M5 12h14M12 5l7 7-7 7" />
              </svg>
            </button>
          </div>

          {/* Mobile Menu Toggle Button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#1F1F24] bg-[#0A0A0A] text-[#8E8E93] md:hidden cursor-pointer active:scale-95 transition hover:text-white"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? (
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            ) : (
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M3 12h18M3 6h18M3 18h18" />
              </svg>
            )}
          </button>
        </div>

        {/* Mobile Dropdown Menu */}
        {mobileMenuOpen && (
          <div className="border-b border-[#1F1F24] bg-[#000000]/98 px-5 py-6 backdrop-blur-2xl md:hidden animate-in fade-in slide-in-from-top-2 duration-200">
            <div className="flex flex-col gap-1">
              <button
                type="button"
                onClick={() => handleNavClick("home")}
                className="flex min-h-[44px] items-center text-left text-base font-semibold text-white hover:text-[#A60E13] cursor-pointer"
              >
                Home
              </button>
              <button
                type="button"
                onClick={() => handleNavClick("events")}
                className="flex min-h-[44px] items-center text-left text-base font-semibold text-white hover:text-[#A60E13] cursor-pointer"
              >
                Upcoming Events &amp; Fan Zone
              </button>
              {onOpenScores && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false)
                    onOpenScores()
                  }}
                  className="flex min-h-[44px] items-center text-left text-base font-semibold text-white hover:text-[#A60E13] cursor-pointer"
                >
                  Scores
                </button>
              )}
              <button
                type="button"
                onClick={() => handleNavClick("who-are-we")}
                className="flex min-h-[44px] items-center text-left text-base font-semibold text-white hover:text-[#A60E13] cursor-pointer"
              >
                Who Are We
              </button>
              <button
                type="button"
                onClick={() => handleNavClick("participate")}
                className="flex min-h-[44px] items-center text-left text-base font-semibold text-white hover:text-[#A60E13] cursor-pointer"
              >
                Participate
              </button>
              <button
                type="button"
                onClick={() => handleNavClick("contact")}
                className="flex min-h-[44px] items-center text-left text-base font-semibold text-white hover:text-[#A60E13] cursor-pointer"
              >
                Contact Us
              </button>
              {onOpenFanHub && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false)
                    onOpenFanHub()
                  }}
                  className="flex min-h-[44px] items-center gap-2 text-left text-base font-semibold text-white cursor-pointer"
                >
                  <span className="h-2 w-2 rounded-full bg-[#A60E13] animate-pulse" />
                  <span>Fan Hub (Live &amp; Tickets)</span>
                </button>
              )}

              <div className="mt-4 border-t border-[#1F1F24] pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false)
                    onSignUpAthlete()
                  }}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#A60E13] py-3 text-center text-xs font-bold uppercase tracking-wider text-white shadow-md shadow-[#A60E13]/30 cursor-pointer active:scale-[0.99] hover:bg-[#BF1218]"
                >
                  <span>Athlete Sign Up</span>
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                  >
                    <path d="M5 12h14M12 5l7 7-7 7" />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* ---------------- SECTION A: HOME (HERO) ---------------- */}
      <section
        id="home"
        className="relative min-h-[80vh] sm:min-h-[85vh] overflow-hidden border-b border-[#1F1F24] bg-[#000000]"
      >
        <div className="absolute inset-0 z-0">
          <img
            src={STATIC_ASSETS.stadiumHero}
            alt="Futuristic floodlit university tournament stadium"
            onError={(e) => {
              const img = e.currentTarget
              if (img.dataset.fallbackApplied) return
              img.dataset.fallbackApplied = "1"
              img.src = STATIC_ASSETS.tournamentDefault
            }}
            className="h-full w-full object-cover object-center opacity-30 sm:opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#000000] via-[#000000]/85 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#000000] via-transparent to-[#000000]" />
        </div>

        <div className="relative z-10 mx-auto max-w-7xl px-4 py-12 sm:px-8 sm:py-20 lg:py-28">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-7">
              {/* Collegiate Platform Badge */}
              <div className="inline-flex items-center gap-2 rounded-full border border-[#A60E13]/40 bg-[#A60E13]/15 px-3 py-1 sm:px-3.5 sm:py-1.5 backdrop-blur-md">
                <span className="h-2 w-2 animate-ping rounded-full bg-[#A60E13] shrink-0" />
                <span className="-ml-4 h-2 w-2 rounded-full bg-[#A60E13] shrink-0" />
                <span className="font-mono text-[10px] sm:text-xs font-bold uppercase tracking-wider sm:tracking-widest text-white">
                  Egyptian Collegiate Sports Platform
                </span>
              </div>

              {/* Main Headline */}
              <h1 className="mt-5 sm:mt-6 font-sans font-black text-3xl leading-[1.08] text-white sm:text-4xl md:text-5xl lg:text-[3.5rem]">
                Universities. Teams.{" "}
                <span className="text-[#A60E13]">Competition. Community.</span>
                <span className="mt-2.5 block text-xl sm:text-2xl md:text-3xl lg:text-[2.15rem] tracking-tight text-white">
                  COMPETE. CHEER. GET SCOUTED.
                </span>
              </h1>

              <p className="mt-4 sm:mt-6 max-w-xl text-sm leading-relaxed text-white/80 sm:text-base sm:leading-relaxed lg:text-lg font-normal">
                The ultimate arena for Egyptian university sports. Follow live
                tournament standings, hit the fan zones, and watch campus
                athletes become national stars.
              </p>

              {/* Primary Call to Action Buttons */}
              <div className="mt-6 sm:mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-4">
                <button
                  type="button"
                  onClick={onSignUpAthlete}
                  className="flex min-h-[48px] items-center justify-center gap-2.5 rounded-xl bg-[#A60E13] px-6 py-3.5 text-xs font-bold uppercase tracking-widest text-white transition hover:bg-[#BF1218] active:scale-95 shadow-xl shadow-[#A60E13]/30 cursor-pointer"
                >
                  <span>Get Started — Athlete Sign Up</span>
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                  >
                    <path d="M5 12h14M12 5l7 7-7 7" />
                  </svg>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onOpenFanHub
                      ? onOpenFanHub()
                      : onOpenScores
                        ? onOpenScores()
                        : handleNavClick("events")
                  }
                  className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#1F1F24] bg-[#0A0A0A]/90 px-6 py-3.5 font-mono text-xs font-bold uppercase tracking-widest text-white backdrop-blur-md transition hover:border-[#A60E13] hover:text-[#A60E13] cursor-pointer active:scale-95"
                >
                  <span>{onOpenFanHub ? "Follow Live Matches (Fan Hub)" : "Follow Scores & Standings"}</span>
                  {onOpenFanHub && <span className="h-1.5 w-1.5 rounded-full bg-[#A60E13] animate-ping" />}
                </button>
              </div>

            </div>

            {/* Hero Current / Upcoming Tournament Showcase Card */}
            <div className="lg:col-span-5">
              {isInitialLoading ? (
                <div className="relative mx-auto max-w-md overflow-hidden rounded-2xl sm:rounded-3xl border border-[#1F1F24] bg-[#0A0A0A]/95 p-4 sm:p-6 shadow-2xl backdrop-blur-2xl animate-pulse">
                  <div className="flex items-center justify-between border-b border-[#1F1F24] pb-3 sm:pb-3.5">
                    <div className="h-4 w-40 rounded bg-[#1F1F24]" />
                    <div className="h-4 w-16 rounded bg-[#1F1F24]" />
                  </div>
                  <div className="mt-3.5 h-36 w-full rounded-xl bg-[#141418]" />
                  <div className="mt-3.5 space-y-2">
                    <div className="h-5 w-3/4 rounded bg-[#1F1F24]" />
                    <div className="h-3 w-1/2 rounded bg-[#1A1A20]" />
                    <div className="h-3 w-2/3 rounded bg-[#1A1A20]" />
                  </div>
                  <div className="mt-3 border-t border-[#1F1F24] pt-2.5">
                    <div className="h-4 w-1/3 rounded bg-[#1F1F24]" />
                  </div>
                  <div className="mt-3 h-12 w-full rounded-xl bg-[#141418]" />
                  <div className="mt-3.5 h-11 w-full rounded-xl bg-[#1F1F24]" />
                </div>
              ) : showcaseError && !featuredTournament ? (
                <div className="relative mx-auto max-w-md overflow-hidden rounded-2xl sm:rounded-3xl border border-[#A60E13]/50 bg-[#0A0A0A]/95 p-6 shadow-2xl backdrop-blur-2xl text-center space-y-4">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#A60E13]/40 bg-[#A60E13]/15 text-xl">
                    ⚠️
                  </div>
                  <div>
                    <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#A60E13]">
                      Live Schedule Unavailable
                    </p>
                    <h3 className="mt-1 font-sans text-lg font-bold text-white">
                      Could not load tournament showcase
                    </h3>
                    <p className="mt-1.5 text-xs text-[#8E8E93]">{showcaseError}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void refetchShowcase()}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#A60E13] py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#BF1218] active:scale-95 cursor-pointer"
                  >
                    Retry Loading Showcase
                  </button>
                </div>
              ) : !featuredTournament ? (
                <div className="relative mx-auto max-w-md overflow-hidden rounded-2xl sm:rounded-3xl border border-[#A60E13]/40 bg-[#0A0A0A]/95 p-5 sm:p-6 shadow-2xl backdrop-blur-2xl">
                  <div className="flex items-center justify-between border-b border-[#1F1F24] pb-3">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[#A60E13]">
                      <span className="h-2 w-2 rounded-full bg-[#A60E13] animate-pulse" />
                      <span>Upcoming Collegiate Season</span>
                    </span>
                    <span className="rounded bg-[#000000] border border-[#1F1F24] px-2 py-0.5 font-mono text-[9px] font-bold text-white uppercase">
                      FNCTN ARENA
                    </span>
                  </div>

                  <div className="relative mt-4 h-36 w-full overflow-hidden rounded-xl bg-[#000000]">
                    <img
                      src={STATIC_ASSETS.tournamentDefault}
                      alt="FNCTN Upcoming Collegiate Season"
                      className="h-full w-full object-cover opacity-60"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-[#0A0A0A]/40 to-transparent" />
                    <div className="absolute bottom-3 left-3 right-3">
                      <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#A60E13]">
                        New Fixtures Dropping Soon
                      </p>
                      <h3 className="mt-0.5 font-sans text-lg font-bold text-white">
                        Egyptian Collegiate Season Showcase
                      </h3>
                    </div>
                  </div>

                  <p className="mt-3.5 text-xs leading-relaxed text-white/80">
                    University tournament committees are finalizing the next wave of inter-collegiate
                    championships. Create your verified athlete pass now so your campus team is ready
                    the moment registration opens.
                  </p>

                  <div className="mt-3.5 grid grid-cols-2 gap-2 font-mono text-[10px] text-[#8E8E93]">
                    <div className="rounded-lg border border-[#1F1F24] bg-[#000000] px-2.5 py-2 text-white">
                      🎓 Multi-University Leagues
                    </div>
                    <div className="rounded-lg border border-[#1F1F24] bg-[#000000] px-2.5 py-2 text-white">
                      🪪 Verified Athlete Pass
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onSignUpAthlete}
                    className="mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#A60E13] py-3 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#BF1218] active:scale-95 shadow-md shadow-[#A60E13]/30 cursor-pointer"
                  >
                    <span>Register as Campus Athlete</span>
                    <span>→</span>
                  </button>
                </div>
              ) : (
                <div className="relative mx-auto max-w-md overflow-hidden rounded-2xl sm:rounded-3xl border border-[#1F1F24] bg-[#0A0A0A]/95 p-4 sm:p-6 shadow-2xl backdrop-blur-2xl">
                  {/* Top Status Header */}
                  <div className="flex items-center justify-between border-b border-[#1F1F24] pb-3 sm:pb-3.5">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[#A60E13]">
                      {featuredTournament.statusCategory === "live" ? (
                        <>
                          <span className="h-2 w-2 rounded-full bg-[#A60E13] animate-pulse" />
                          <span>Current Tournament · Active Now</span>
                        </>
                      ) : featuredTournament.statusCategory === "past" ? (
                        <>
                          <span>🏆 Completed Championship</span>
                        </>
                      ) : (
                        <>
                          <span>📅 Next Upcoming Tournament</span>
                        </>
                      )}
                    </span>
                    <span className="rounded bg-[#000000] border border-[#1F1F24] px-2 py-0.5 font-mono text-[9px] font-bold text-white uppercase">
                      {featuredTournament.sport}
                    </span>
                  </div>

                  {/* Tournament Image Banner */}
                  <div className="relative mt-3.5 h-36 w-full overflow-hidden rounded-xl bg-[#000000]">
                    <img
                      src={
                        featuredTournament.image ||
                        getTournamentFallbackImage(featuredTournament.sport)
                      }
                      alt={featuredTournament.title}
                      onError={(e) => {
                        const img = e.currentTarget
                        if (img.dataset.fallbackApplied) return
                        img.dataset.fallbackApplied = "1"
                        img.src = getTournamentFallbackImage(featuredTournament.sport)
                      }}
                      className="h-full w-full object-cover opacity-70"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-[#0A0A0A]/30 to-transparent" />
                    {featuredTournament.prize && (
                      <div className="absolute bottom-2 left-2 rounded-md bg-[#000000]/85 border border-[#A60E13]/50 px-2 py-0.5 font-mono text-[11px] font-bold text-white backdrop-blur-md">
                        🏆 Prize: {featuredTournament.prize}
                      </div>
                    )}
                    <div className="absolute top-2 right-2 rounded-md bg-[#000000]/80 border border-[#1F1F24] px-2 py-0.5 font-mono text-[10px] text-[#8E8E93] backdrop-blur-md">
                      {featuredTournament.teamsCount}
                    </div>
                  </div>

                  {/* Tournament Title & Info */}
                  <div className="mt-3.5">
                    <h3 className="font-sans font-semibold text-base sm:text-lg text-white">
                      {featuredTournament.title}
                    </h3>
                    <div className="mt-2 space-y-1 text-xs text-[#8E8E93] font-mono">
                      <div className="flex items-center gap-1.5">
                        <span>📅</span>
                        <span>{featuredTournament.date}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span>📍</span>
                        <span className="truncate">{featuredTournament.venue}</span>
                      </div>
                      {featuredTournament.ticketSummaryLabel && (
                        <div className="flex items-center gap-1.5 text-white">
                          <span>🎟️</span>
                          <span className="font-bold">
                            {featuredTournament.ticketSummaryLabel}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Sponsor Display (only rendered when sponsor exists) */}
                  {featuredTournament.sponsor && (
                    <div className="mt-3 flex items-center gap-2 border-t border-[#1F1F24] pt-2.5">
                      <span className="flex h-5 px-1.5 items-center justify-center rounded bg-[#1F1F24] border border-[#2A2A30] font-mono text-[9px] font-bold text-white shrink-0 shadow-sm">
                        {featuredTournament.sponsor.badge}
                      </span>
                      <span className="font-sans font-medium text-xs text-white/90 truncate">
                        {featuredTournament.sponsor.name}
                      </span>
                    </div>
                  )}

                  {/* Fan Zone Perks (real backend fanServices only) */}
                  {featuredTournament.fanServices.length > 0 && (
                    <div className="mt-3 rounded-xl border border-[#1F1F24] bg-[#000000] p-2.5 text-xs">
                      <p className="mb-1 font-mono text-[9px] uppercase font-bold text-[#A60E13]">
                        Fan Zone Perks Active:
                      </p>
                      <p className="text-[11px] text-white">
                        {featuredTournament.fanServices
                          .slice(0, 4)
                          .map((fs) => (fs.icon ? `${fs.icon} ${fs.label}` : fs.label))
                          .join(" · ")}
                      </p>
                    </div>
                  )}

                  {/* Action CTAs */}
                  <div className="mt-3.5 flex flex-col sm:flex-row gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenFanHub
                          ? onOpenFanHub(featuredTournament.id)
                          : openTournamentHub(featuredTournament)
                      }
                      className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#A60E13] px-4 py-3 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#BF1218] active:scale-95 shadow-md shadow-[#A60E13]/30 cursor-pointer"
                    >
                      <span>{onOpenFanHub ? "Explore Tournament Hub" : "View Tournament Details"}</span>
                      <span>→</span>
                    </button>
                    {onFollowScore && (
                      <button
                        type="button"
                        onClick={() => onFollowScore(featuredTournament.id)}
                        className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 font-mono text-xs font-bold uppercase tracking-wider text-white transition hover:border-[#A60E13] hover:text-[#A60E13] active:scale-95 cursor-pointer"
                      >
                        <span>Follow Score</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- SECTION B: UPCOMING EVENTS & FAN ZONE ---------------- */}
      <section
        id="events"
        className="border-b border-[#1F1F24] bg-[#000000] py-16 sm:py-24"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-8">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
            <div>
              <span className="font-mono text-xs font-bold uppercase tracking-widest text-[#8E8E93]">
                Tournament Hub &amp; Spectator Guide
              </span>
              <h2 className="mt-1.5 text-2xl sm:text-4xl md:text-5xl font-bold text-[#A60E13] tracking-tight">
                UPCOMING EVENTS &amp; FAN ZONE
              </h2>
              <p className="mt-2 max-w-xl text-xs sm:text-sm text-white/80 leading-relaxed font-normal">
                Tap any tournament card to view the public Tournament Hub,
                complete rules, participating teams, and fan zone amenities.
              </p>
            </div>

            {/* Required 3 Filters: Live, Upcoming, Past — Full width grid on mobile */}
            <div
              role="tablist"
              className="mt-2 grid grid-cols-3 w-full sm:w-auto rounded-xl border border-[#1F1F24] bg-[#0A0A0A] p-1 md:mt-0"
            >
              {(["live", "upcoming", "past"] as EventStatusTab[]).map((tab) => (
                <button
                  key={tab}
                  role="tab"
                  aria-selected={statusTab === tab}
                  onClick={() => setStatusTab(tab)}
                  className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg px-3 sm:px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider transition cursor-pointer active:scale-95 ${
                    statusTab === tab
                      ? "bg-[#A60E13] text-white shadow-md shadow-[#A60E13]/30"
                      : "text-[#8E8E93] hover:text-white"
                  }`}
                >
                  {tab === "live" && (
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                  )}
                  <span>{tab}</span>
                  {!isInitialLoading && countsByStatus[tab] > 0 && (
                    <span className="rounded-full bg-black/30 px-1.5 py-0.2 text-[10px]">
                      {countsByStatus[tab]}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Tournament Cards Grid */}
          <div className="mt-8 sm:mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {isInitialLoading ? (
              Array.from({ length: 3 }).map((_, idx) => (
                <div
                  key={idx}
                  className="animate-pulse flex flex-col overflow-hidden rounded-2xl border border-[#1F1F24] bg-[#0A0A0A]"
                >
                  <div className="h-44 sm:h-48 w-full bg-[#141418]" />
                  <div className="p-4 sm:p-5 space-y-3">
                    <div className="h-5 w-3/4 rounded bg-[#1F1F24]" />
                    <div className="h-3 w-1/2 rounded bg-[#1A1A20]" />
                    <div className="h-3 w-2/3 rounded bg-[#1A1A20]" />
                    <div className="mt-4 pt-3 border-t border-[#1F1F24] flex justify-between">
                      <div className="h-3 w-24 rounded bg-[#1A1A20]" />
                      <div className="h-4 w-4 rounded-full bg-[#1A1A20]" />
                    </div>
                  </div>
                </div>
              ))
            ) : showcaseError && tournaments.length === 0 ? (
              <div className="col-span-full py-12 text-center rounded-2xl border border-[#A60E13]/50 bg-[#0A0A0A] p-8 space-y-3">
                <span className="text-3xl">⚠️</span>
                <p className="text-sm font-semibold text-white">
                  Unable to load published tournaments
                </p>
                <p className="text-xs text-[#8E8E93] max-w-md mx-auto">
                  {showcaseError}
                </p>
                <button
                  type="button"
                  onClick={() => void refetchShowcase()}
                  className="rounded-xl bg-[#A60E13] px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-white hover:bg-[#BF1218] transition cursor-pointer"
                >
                  Retry
                </button>
              </div>
            ) : filteredEvents.length > 0 ? (
              filteredEvents.map((evt) => (
                <TournamentCard
                  key={evt.id}
                  event={evt}
                  onSelect={openTournamentHub}
                  onFollowScore={onFollowScore}
                />
              ))
            ) : tournaments.length === 0 ? (
              <div className="col-span-full py-12 text-center rounded-2xl border border-[#1F1F24] bg-[#0A0A0A] p-8 space-y-3">
                <span className="text-3xl">🏟️</span>
                <p className="text-sm font-semibold text-white">
                  No published tournaments yet
                </p>
                <p className="text-xs text-[#8E8E93] max-w-md mx-auto">
                  New Egyptian collegiate fixtures will appear here as soon as tournament committees publish them. Sign up now to get your athlete pass ready.
                </p>
                <button
                  type="button"
                  onClick={onSignUpAthlete}
                  className="rounded-xl bg-[#A60E13] px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-white hover:bg-[#BF1218] transition cursor-pointer"
                >
                  Athlete Sign Up →
                </button>
              </div>
            ) : (
              <div className="col-span-full py-12 text-center rounded-2xl border border-[#1F1F24] bg-[#0A0A0A] p-8 space-y-3">
                <span className="text-3xl">🏟️</span>
                <p className="text-sm font-semibold text-white">
                  No {statusTab} collegiate tournaments right now
                </p>
                <p className="text-xs text-[#8E8E93]">
                  Explore the other tabs to see published tournaments currently available.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  {(["live", "upcoming", "past"] as EventStatusTab[])
                    .filter((tab) => tab !== statusTab && countsByStatus[tab] > 0)
                    .map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setStatusTab(tab)}
                        className="rounded-lg border border-[#1F1F24] bg-[#141418] px-3.5 py-1.5 font-mono text-xs font-bold uppercase text-white hover:border-[#A60E13] hover:text-[#A60E13] transition cursor-pointer"
                      >
                        View {tab} ({countsByStatus[tab]})
                      </button>
                    ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ---------------- SECTION C: WHO ARE WE ---------------- */}
      <section
        id="who-are-we"
        className="border-b border-[#1F1F24] bg-[#000000] py-16 sm:py-24"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-7">
              <span className="font-mono text-xs font-bold uppercase tracking-widest text-[#8E8E93]">
                About FNCTN
              </span>
              <h2 className="mt-2 text-2xl sm:text-4xl md:text-5xl font-bold text-[#A60E13] tracking-tight">
                OUR MISSION FOR EGYPTIAN UNIVERSITY SPORTS
              </h2>

              <p className="mt-4 sm:mt-6 text-sm sm:text-base leading-relaxed text-white/80 font-normal">
                FNCTN was founded with a single mission: to professionalize,
                elevate, and celebrate collegiate athletics across Egypt.
                Thousands of gifted student-athletes compete across campuses
                every week without centralized tracking, televised broadcast, or
                scouting access.
              </p>

              <p className="mt-3 sm:mt-4 text-sm sm:text-base leading-relaxed text-white/80 font-normal">
                We bridge the gap by turning campus games into massive live
                events. We give universities real-time institutional rankings,
                bring fans an unmatched match-day experience with vibrant fan
                zones, and put student-athletes directly in front of professional
                football, basketball, and padel scouts.
              </p>

              {/* 3 Pillars */}
              <div className="mt-6 sm:mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
                {LANDING_PLATFORM_STATS.map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl border border-[#1F1F24] bg-[#0A0A0A] p-4"
                  >
                    <p className="font-sans text-2xl font-bold text-[#A60E13]">
                      {stat.value}
                    </p>
                    <p className="mt-1 text-xs font-semibold text-white">
                      {stat.label}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#8E8E93]">
                      {stat.sublabel}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Official Mascot Noir Interactive Stage */}
            <div className="lg:col-span-5">
              <NoirMascotStage />
            </div>
          </div>

          {/* Balanced Feature Pillars Below */}
          <div className="mt-8 sm:mt-10 grid grid-cols-1 gap-4 md:grid-cols-2 sm:gap-6">
            <div className="rounded-2xl border border-[#A60E13]/40 bg-[#0A0A0A] p-5 sm:p-6">
              <h3 className="font-sans font-semibold text-xl sm:text-2xl text-white">
                Why University Athletics Matter
              </h3>
              <p className="mt-2 text-xs sm:text-sm leading-relaxed text-white/80 font-normal">
                In premier sporting nations, collegiate leagues are the
                bedrock of national teams and pro drafts. FNCTN is
                establishing that exact pipeline right here in Egypt,
                combining academic prestige with championship athletics.
              </p>
            </div>

            <div className="rounded-2xl border border-[#1F1F24] bg-[#0A0A0A] p-5 sm:p-6">
              <h4 className="font-sans text-xs font-semibold uppercase tracking-wider text-white">
                Verified Digital Scorekeeping
              </h4>
              <p className="mt-2 text-xs sm:text-sm leading-relaxed text-white/80 font-normal">
                Pitch-side tournament officials utilize official controllers
                to log points, fouls, and match outcomes in real time,
                synchronizing directly with our public fan portal.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- SECTION D: PARTICIPATE (4 Steps) ---------------- */}
      <section
        id="participate"
        className="border-b border-[#1F1F24] bg-[#000000] py-16 sm:py-24"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-8">
          <div className="text-center">
            <span className="font-mono text-xs font-bold uppercase tracking-widest text-[#8E8E93]">
              Participate
            </span>
            <h2 className="mt-1.5 text-2xl sm:text-4xl md:text-5xl font-bold text-[#A60E13] tracking-tight">
              FOUR SIMPLE STEPS TO COMPETE
            </h2>
            <p className="mx-auto mt-2.5 max-w-xl text-xs sm:text-sm leading-relaxed text-white/80 font-normal">
              Follow four steps to claim your spot, verify your university
              player pass, and step onto the pitch.
            </p>
          </div>

          {/* 4 Steps Grid */}
          <div className="mt-10 sm:mt-14 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 sm:gap-6">
            {/* Step 1 */}
            <div className="relative flex flex-col justify-between rounded-2xl border border-[#1F1F24] bg-[#0A0A0A] p-5 sm:p-6 transition hover:border-[#A60E13]/80">
              <div>
                <span className="flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-xl bg-[#A60E13] font-sans text-base sm:text-lg font-black text-white shadow-sm">
                  01
                </span>
                <h3 className="mt-4 sm:mt-5 font-sans font-semibold text-xl sm:text-2xl text-white">
                  Create Account
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-white/80 font-normal">
                  Register your student athlete account with your name,
                  university email, and password.
                </p>
              </div>
              <div className="mt-5 font-mono text-[10px] uppercase text-[#A60E13] font-bold">
                ✓ Takes under 1 minute
              </div>
            </div>

            {/* Step 2 */}
            <div className="relative flex flex-col justify-between rounded-2xl border border-[#1F1F24] bg-[#0A0A0A] p-5 sm:p-6 transition hover:border-[#A60E13]/80">
              <div>
                <span className="flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-xl bg-[#A60E13] font-sans text-base sm:text-lg font-black text-white shadow-sm">
                  02
                </span>
                <h3 className="mt-4 sm:mt-5 font-sans font-semibold text-xl sm:text-2xl text-white">
                  Verify ID &amp; Medical
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-white/80 font-normal">
                  Submit your National ID credentials and complete your medical
                  fitness clearance for official tournament eligibility.
                </p>
              </div>
              <div className="mt-5 font-mono text-[10px] uppercase text-[#A60E13] font-bold">
                ✓ ID &amp; Medical Clearance
              </div>
            </div>

            {/* Step 3 */}
            <div className="relative flex flex-col justify-between rounded-2xl border border-[#1F1F24] bg-[#0A0A0A] p-5 sm:p-6 transition hover:border-[#A60E13]/80">
              <div>
                <span className="flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-xl bg-[#A60E13] font-sans text-base sm:text-lg font-black text-white shadow-sm">
                  03
                </span>
                <h3 className="mt-4 sm:mt-5 font-sans font-semibold text-xl sm:text-2xl text-white">
                  Form Team
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-white/80 font-normal">
                  Create a new university team or join your existing campus
                  team instantly with a 6-character code.
                </p>
              </div>
              <div className="mt-5 font-mono text-[10px] uppercase text-[#A60E13] font-bold">
                ✓ 6-Character Invite Code
              </div>
            </div>

            {/* Step 4 */}
            <div className="relative flex flex-col justify-between rounded-2xl border border-[#1F1F24] bg-[#0A0A0A] p-5 sm:p-6 transition hover:border-[#A60E13]/80">
              <div>
                <span className="flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-xl bg-[#A60E13] font-sans text-base sm:text-lg font-black text-white shadow-sm">
                  04
                </span>
                <h3 className="mt-4 sm:mt-5 font-sans font-semibold text-xl sm:text-2xl text-white">
                  Play
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-white/80 font-normal">
                  Compete in official stadium fixtures, log your stats, and
                  build your verified scouting portfolio.
                </p>
              </div>
              <div className="mt-5 font-mono text-[10px] uppercase text-[#A60E13] font-bold">
                ✓ Live on FNCTN Arena
              </div>
            </div>
          </div>

          {/* Large Sign Up Now Interaction Button */}
          <div className="mt-10 sm:mt-14 flex flex-col items-center justify-center gap-4 text-center">
            <button
              type="button"
              onClick={onSignUpAthlete}
              className="flex min-h-[52px] w-full max-w-sm items-center justify-center gap-3 rounded-2xl bg-[#A60E13] px-8 py-4 text-xs sm:text-sm font-bold uppercase tracking-widest text-white transition hover:bg-[#BF1218] active:scale-95 shadow-2xl shadow-[#A60E13]/30 cursor-pointer"
            >
              <span>Sign Up Now</span>
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
              >
                <path d="M5 12h14M12 5l7 7-7 7" />
              </svg>
            </button>
            <p className="font-mono text-xs text-[#8E8E93]">
              Already have an athlete account?{" "}
              <button
                type="button"
                onClick={onEnterApp}
                className="font-semibold text-white underline decoration-[#A60E13] decoration-2 underline-offset-4 hover:text-[#A60E13] cursor-pointer py-1 inline-block"
              >
                Log In to Athlete Dashboard
              </button>
            </p>
          </div>
        </div>
      </section>

      {/* ---------------- SECTION E: CONTACT US ---------------- */}
      <ContactSection />

      {/* ---------------- FOOTER ---------------- */}
      <footer className="border-t border-[#1F1F24] bg-[#000000] py-10 sm:py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-8">
          <div className="flex flex-col items-center justify-between gap-6 md:flex-row">
            <div className="flex items-center gap-3">
              <Logo
                size="text-2xl sm:text-3xl"
                onClick={() => handleNavClick("home")}
              />
              <span className="border-l border-[#1F1F24] pl-3 text-xs text-[#8E8E93]">
                Egyptian University Sports Network
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6 font-mono text-xs text-[#8E8E93]">
              <button
                type="button"
                onClick={() => handleNavClick("home")}
                className="hover:text-white cursor-pointer min-h-[40px] flex items-center"
              >
                Home
              </button>
              <button
                type="button"
                onClick={() => handleNavClick("events")}
                className="hover:text-white cursor-pointer min-h-[40px] flex items-center"
              >
                Events &amp; Fan Zone
              </button>
              {onOpenScores && (
                <button
                  type="button"
                  onClick={onOpenScores}
                  className="hover:text-white cursor-pointer min-h-[40px] flex items-center"
                >
                  Scores
                </button>
              )}
              <button
                type="button"
                onClick={() => handleNavClick("who-are-we")}
                className="hover:text-white cursor-pointer min-h-[40px] flex items-center"
              >
                Who Are We
              </button>
              <button
                type="button"
                onClick={() => handleNavClick("participate")}
                className="hover:text-white cursor-pointer min-h-[40px] flex items-center"
              >
                Participate
              </button>
              <button
                type="button"
                onClick={() => handleNavClick("contact")}
                className="hover:text-white cursor-pointer min-h-[40px] flex items-center"
              >
                Contact Us
              </button>
              {onOpenOrganizerPortal && (
                <button
                  type="button"
                  onClick={onOpenOrganizerPortal}
                  className="font-mono text-xs text-[#8E8E93] hover:text-[#A60E13] cursor-pointer min-h-[40px] flex items-center transition"
                >
                  Staff
                </button>
              )}
              {onOpenUniversityPortal && (
                <button
                  type="button"
                  onClick={onOpenUniversityPortal}
                  className="font-mono text-xs text-[#8E8E93] hover:text-[#A60E13] cursor-pointer min-h-[40px] flex items-center transition"
                >
                  🏛️ University Directorate (Deans &amp; Registrars)
                </button>
              )}
            </div>

            <div className="font-mono text-xs text-[#8E8E93]/70 text-center">
              &copy; {new Date().getFullYear()} FNCTN. Public Fan &amp;
              Tournament Site.
            </div>
          </div>

          {/* Legal & Compliance Footer Row */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t border-[#1F1F24]/70 pt-5 font-mono text-[11px] text-[#8E8E93]">
            <button
              type="button"
              onClick={() => openLegalModal("terms")}
              className="hover:text-white transition cursor-pointer"
            >
              Terms &amp; Conditions
            </button>
            <button
              type="button"
              onClick={() => openLegalModal("privacy")}
              className="hover:text-white transition cursor-pointer"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => openLegalModal("waiver")}
              className="hover:text-white transition cursor-pointer"
            >
              Athlete Liability &amp; Media Waiver
            </button>
          </div>
        </div>
      </footer>

      {/* ---------------- PUBLIC MODALS ---------------- */}
      <LegalDocumentModal
        isOpen={legalModalOpen}
        activeTab={legalModalTab}
        onTabChange={setLegalModalTab}
        onClose={() => setLegalModalOpen(false)}
      />

      <TournamentHubModal
        isOpen={selectedTournament !== null}
        event={selectedTournament}
        onClose={() => setSelectedTournament(null)}
        onFollowScore={(tournamentId) => {
          if (onFollowScore) {
            onFollowScore(tournamentId)
          } else {
            handleNavClick("events")
          }
        }}
      />
    </div>
  )
}
