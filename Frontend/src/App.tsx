import { useState, useEffect } from "react"
import LandingPage from "./components/LandingPage"
import AthleteSignUp from "./components/AthleteSignUp"
import AthleteOnboarding, {
  type AthleteProfileData,
} from "./components/AthleteOnboarding"
import LoginView from "./components/LoginView"
import { Phone } from "./components/PhoneLayout"
import ParticipantContainer from "./features/Participant/ParticipantContainer"
import OrganizerContainer from "./features/Organizer/OrganizerContainer"
import { useAuth } from "./hooks/useAuth"

export type AppViewMode = "landing" | "portal" | "organizer" | "fanhub" | "university"

export const VIEW_MODE_STORAGE_KEY = "fnctn_view_mode"

function getInitialViewMode(isAuthenticated: boolean, role?: string): AppViewMode {
  if (isAuthenticated) {
    if (role === "organizer") return "organizer"
    // University Directorate is deactivated for this release
    if (role === "university") return "landing"
    return "portal"
  }

  try {
    const hash = window.location.hash.replace(/^#/, "").toLowerCase()
    if (["portal", "organizer", "landing"].includes(hash)) {
      return hash as AppViewMode
    }
  } catch {}

  try {
    const saved = localStorage.getItem(VIEW_MODE_STORAGE_KEY) as AppViewMode | null
    if (saved && ["portal", "organizer", "landing"].includes(saved)) {
      return saved === "portal" ? "landing" : saved
    }
  } catch {}

  return "landing"
}

export default function App() {
  const { user, isAuthenticated, logout: authLogout } = useAuth()
  const [viewMode, setViewModeState] = useState<AppViewMode>(() =>
    getInitialViewMode(isAuthenticated, user?.role),
  )
  const [authed, setAuthed] = useState<boolean>(() => isAuthenticated)
  const [authScreen, setAuthScreen] =
    useState<"login" | "signup_athlete" | "onboarding_athlete">("login")
  const [signupNotice, setSignupNotice] = useState<string | null>(null)
  const [prefillEmail, setPrefillEmail] = useState("")
  const [pendingAthlete, setPendingAthlete] = useState<{
    email: string
    userId?: string
    tempToken?: string
  }>({
    email: "",
  })

  function setViewMode(mode: AppViewMode) {
    let target = mode
    // University Directorate & Fan Hub are deactivated for this release
    if (target === "university" || target === "fanhub") {
      target = "landing"
    }
    // RBAC Guard: If authenticated as Athlete, cannot leave athlete portal as long as logged in
    if (isAuthenticated && user?.role !== "university" && user?.role !== "organizer") {
      target = "portal"
    }
    setViewModeState(target)
    try {
      localStorage.setItem(VIEW_MODE_STORAGE_KEY, target)
      if (target === "landing") {
        if (window.location.hash) {
          window.history.replaceState(null, "", window.location.pathname)
        }
      } else {
        window.location.hash = target
      }
    } catch {}
  }

  // Synchronize authentication state & role boundaries
  useEffect(() => {
    if (isAuthenticated) {
      // University Directorate is deactivated: terminate any stored university session and return to landing
      if (user?.role === "university") {
        setAuthed(false)
        void authLogout()
        setViewMode("landing")
        return
      }
      setAuthed(true)
      // If athlete is authenticated, force to portal view
      if (user?.role !== "organizer" && viewMode !== "portal") {
        setViewMode("portal")
      }
    } else {
      setAuthed(false)
    }
  }, [isAuthenticated, user?.role, viewMode])

  // Respond to browser back/forward navigation with RBAC guards
  useEffect(() => {
    function handleNavigation() {
      if (isAuthenticated) {
        if (user?.role === "university") {
          setViewMode("landing")
          return
        }
        if (user?.role !== "organizer") {
          // Logged-in Athlete: lock to portal, prevent returning to landing or other pages
          if (window.location.hash !== "#portal") {
            window.location.hash = "portal"
          }
          setViewModeState("portal")
          try {
            localStorage.setItem(VIEW_MODE_STORAGE_KEY, "portal")
          } catch {}
          return
        }
      }

      const hash = window.location.hash.replace(/^#/, "").toLowerCase()
      if (["portal", "organizer", "landing"].includes(hash)) {
        setViewModeState(hash as AppViewMode)
        try {
          localStorage.setItem(VIEW_MODE_STORAGE_KEY, hash)
        } catch {}
      } else {
        // Any unknown or deactivated hash (e.g. #university, #fanhub) redirects to landing
        if (hash) {
          try {
            window.history.replaceState(null, "", window.location.pathname)
          } catch {}
        }
        setViewModeState("landing")
        try {
          localStorage.setItem(VIEW_MODE_STORAGE_KEY, "landing")
        } catch {}
      }
    }

    window.addEventListener("hashchange", handleNavigation)
    window.addEventListener("popstate", handleNavigation)
    return () => {
      window.removeEventListener("hashchange", handleNavigation)
      window.removeEventListener("popstate", handleNavigation)
    }
  }, [isAuthenticated, user?.role])

  const [athleteProfile, setAthleteProfile] = useState<AthleteProfileData>({
    firstName: "Omar",
    lastName: "Hassan",
    email: "omar.hassan@university.edu.eg",
    phoneNumber: "+20 100 123 4567",
    gender: "Male",
    age: "21",
    sports: ["Football"],
    university: "Cairo University",
    bio: "Striker & Season MVP. Computer Engineering sophomore focused on sports analytics and collegiate tournaments.",
  })

  // 1. Marketing Landing Page View
  if (viewMode === "landing") {
    if (isAuthenticated && user?.role !== "university" && user?.role !== "organizer") {
      setViewMode("portal")
      return null
    }
    return (
      <LandingPage
        onEnterApp={() => {
          setViewMode("portal")
        }}
        onSignUpAthlete={() => {
          if (isAuthenticated && user?.role === "participant") {
            setViewMode("portal")
          } else {
            setAuthScreen("signup_athlete")
            setViewMode("portal")
          }
        }}
        onOpenOrganizerPortal={() => {
          setViewMode("organizer")
        }}
      />
    )
  }

  // 2. Tournament Committee Organizer Command Center
  if (viewMode === "organizer") {
    if (isAuthenticated && user?.role !== "university" && user?.role !== "organizer") {
      setViewMode("portal")
      return null
    }
    return (
      <OrganizerContainer
        onBackToLanding={() => setViewMode("landing")}
        onOpenParticipantPortal={() => setViewMode("portal")}
      />
    )
  }

  // 3. Fan Hub (Deactivated for current release phase)
  if (viewMode === "fanhub") {
    setViewMode("landing")
    return null
  }

  // 4. University Directorate & Registrar Admin Portal (Deactivated for current release phase)
  if (viewMode === "university") {
    setViewMode("landing")
    return null
  }

  // 6. Logged-in Participant (Student Athlete) Portal View
  if (viewMode === "portal" && authed) {
    return (
      <ParticipantContainer
        onLogout={async () => {
          await authLogout()
          setAuthed(false)
          setAuthScreen("login")
          setSignupNotice(null)
          try {
            localStorage.removeItem(VIEW_MODE_STORAGE_KEY)
            localStorage.removeItem("fnctn_athlete_active_tab")
            if (window.location.hash) {
              window.history.replaceState(null, "", window.location.pathname)
            }
          } catch {}
          setViewModeState("landing")
        }}
      />
    )
  }

  // 3. Interactive Auth & Portal Gateway View
  return (
    <main className="relative flex min-h-[100dvh] w-full flex-col items-center justify-center bg-[#000000] sm:p-4">
      {/* Desktop Floating Link (positioned outside mobile phone frame) */}
      <div className="hidden sm:block fixed left-6 top-6 z-50">
        <button
          type="button"
          onClick={() => setViewMode("landing")}
          className="flex min-h-[42px] items-center gap-2 rounded-xl border border-[#1F1F24] bg-[#0A0A0A]/90 px-4 py-2 font-mono text-xs text-white backdrop-blur-md transition hover:border-[#A60E13] hover:text-[#A60E13] shadow-2xl cursor-pointer active:scale-95"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          >
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
          <span>Back to Website</span>
        </button>
      </div>

      {/* Mobile Top Header (Integrated on phones without obstructing screens) */}
      <div className="flex sm:hidden w-full max-w-[430px] items-center justify-between border-b border-[#1F1F24] bg-[#000000]/95 px-4 py-2 pt-[max(0.5rem,env(safe-area-inset-top,0.5rem))] text-xs backdrop-blur-md z-30 shrink-0">
        <button
          type="button"
          onClick={() => setViewMode("landing")}
          className="flex min-h-[36px] items-center gap-1.5 font-mono text-xs text-[#8E8E93] hover:text-[#A60E13] transition cursor-pointer"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          >
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
          <span>Back to Website</span>
        </button>
        <span className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white">
          <span className="h-1.5 w-1.5 rounded-full bg-[#A60E13] animate-pulse" />
          FNCTN Arena
        </span>
      </div>

      {!authed ? (
        authScreen === "onboarding_athlete" ? (
          <Phone>
            <AthleteOnboarding
              initialData={pendingAthlete}
              onComplete={(profileData) => {
                setAthleteProfile(profileData)
                setPrefillEmail(profileData.email)
                setAuthed(true)
                setViewMode("portal")
              }}
            />
          </Phone>
        ) : authScreen === "signup_athlete" ? (
          <Phone>
            <AthleteSignUp
              onNavigateToLogin={() => setAuthScreen("login")}
              onSuccess={(info) => {
                setPendingAthlete({
                  email: info.email,
                  userId: info.userId,
                  tempToken: info.tempToken,
                })
                setAuthScreen("onboarding_athlete")
              }}
            />
          </Phone>
        ) : (
          <LoginView
            onLogin={(role) => {
              if (role === "organizer") {
                setViewMode("organizer")
              } else if (role === "university") {
                // University Directorate is deactivated for this release
                setViewMode("landing")
              } else {
                setAuthed(true)
                setViewMode("portal")
              }
            }}
            onNavigateToSignUpAthlete={() => {
              setSignupNotice(null)
              setAuthScreen("signup_athlete")
            }}
            onBackToLanding={() => setViewMode("landing")}
            onOpenOrganizer={() => setViewMode("organizer")}
            signupNotice={signupNotice}
            defaultEmail={prefillEmail}
          />
        )
      ) : null}
    </main>
  )
}
