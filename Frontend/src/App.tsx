import { Navigate, Route, Routes, useNavigate, useParams } from "react-router-dom"
import LandingPage from "./components/LandingPage"
import MatchCenterPage from "./components/MatchCenterPage"
import AthleteSignUp from "./components/AthleteSignUp"
import AthleteOnboarding from "./components/AthleteOnboarding"
import { Phone } from "./components/PhoneLayout"
import PortalLoginView from "./components/auth/PortalLoginView"
import AcceptInvitationView from "./components/auth/AcceptInvitationView"
import {
  ForgotPasswordView,
  ResetPasswordView,
} from "./components/auth/ForgotResetPasswordView"
import VerifyEmailView from "./components/auth/VerifyEmailView"
import {
  ProtectedRoute,
  PublicOnlyRoute,
  UnauthorizedView,
} from "./components/auth/RouteGuards"
import ParticipantContainer from "./features/Participant/ParticipantContainer"
import OrganizerContainer from "./features/Organizer/OrganizerContainer"
import { useAuth } from "./context/AuthContext"
import { PORTALS } from "./config/portals"

function LandingRoute() {
  const navigate = useNavigate()
  const { user } = useAuth()

  return (
    <LandingPage
      onEnterApp={() => {
        if (user?.activePortal === "athlete") {
          navigate(user.isOnboardingComplete ? PORTALS.athlete.homePath : "/athlete/onboarding")
        } else {
          navigate(PORTALS.athlete.loginPath)
        }
      }}
      onSignUpAthlete={() => {
        if (user?.activePortal === "athlete") {
          navigate(user.isOnboardingComplete ? PORTALS.athlete.homePath : "/athlete/onboarding")
        } else {
          navigate("/signup/athlete")
        }
      }}
      onFollowScore={(tournamentId) => {
        navigate(`/scores?tournament=${encodeURIComponent(tournamentId)}`)
      }}
      onOpenScores={() => {
        navigate("/scores")
      }}
      onOpenOrganizerPortal={() => {
        if (user?.activePortal === "staff") {
          navigate(PORTALS.staff.homePath)
        } else {
          navigate(PORTALS.staff.loginPath)
        }
      }}
    />
  )
}

function AthleteSignUpRoute() {
  const navigate = useNavigate()

  return (
    <main className="relative flex min-h-[100dvh] w-full flex-col items-center justify-center bg-[#000000] sm:p-4">
      <div className="hidden sm:block fixed left-6 top-6 z-40">
        <button
          type="button"
          onClick={() => navigate("/")}
          className="flex min-h-[42px] items-center gap-2 rounded-xl border border-[#1F1F24] bg-[#0A0A0A]/90 px-4 py-2 font-mono text-xs text-white backdrop-blur-md transition hover:border-[#A60E13] hover:text-[#A60E13] shadow-2xl cursor-pointer active:scale-95"
        >
          <span>← Back to Website</span>
        </button>
      </div>
      <Phone>
        <AthleteSignUp
          onNavigateToLogin={() => navigate(PORTALS.athlete.loginPath)}
          onSuccess={() => navigate("/athlete/onboarding", { replace: true })}
        />
      </Phone>
    </main>
  )
}

function AthleteOnboardingRoute() {
  const navigate = useNavigate()
  const { user } = useAuth()

  return (
    <main className="relative flex min-h-[100dvh] w-full flex-col items-center justify-center bg-[#000000] sm:p-4">
      <Phone>
        <AthleteOnboarding
          initialData={{ email: user?.email }}
          onComplete={() => navigate(PORTALS.athlete.homePath, { replace: true })}
        />
      </Phone>
    </main>
  )
}

function AthletePortalRoute() {
  const navigate = useNavigate()
  const { logout } = useAuth()

  return (
    <ParticipantContainer
      onBackToLanding={() => navigate("/")}
      onLogout={async () => {
        await logout()
        try {
          localStorage.removeItem("fnctn_athlete_active_tab")
        } catch {}
        navigate("/", { replace: true })
      }}
    />
  )
}

function StaffPortalRoute() {
  const navigate = useNavigate()
  const { logout } = useAuth()

  return (
    <OrganizerContainer
      onBackToLanding={() => navigate("/")}
      onOpenParticipantPortal={() => navigate(PORTALS.athlete.homePath)}
      onLogout={async () => {
        await logout()
        navigate("/", { replace: true })
      }}
    />
  )
}

function LegacyScheduleRedirect() {
  const { tournamentId } = useParams<{ tournamentId: string }>()
  return (
    <Navigate
      to={
        tournamentId
          ? `/scores?tournament=${encodeURIComponent(tournamentId)}`
          : "/scores"
      }
      replace
    />
  )
}

export default function App() {
  return (
    <Routes>
      {/* Public Landing & Match Center (/scores) */}
      <Route path="/" element={<LandingRoute />} />
      <Route path="/scores" element={<MatchCenterPage />} />
      <Route path="/tournaments/:tournamentId/schedule" element={<LegacyScheduleRedirect />} />

      {/* Unified Config-Driven Portal Logins */}
      <Route path="/login" element={<Navigate to={PORTALS.athlete.loginPath} replace />} />
      <Route
        path="/login/athlete"
        element={
          <PublicOnlyRoute portalId="athlete">
            <PortalLoginView portalId="athlete" />
          </PublicOnlyRoute>
        }
      />
      <Route
        path="/login/staff"
        element={
          <PublicOnlyRoute portalId="staff">
            <PortalLoginView portalId="staff" />
          </PublicOnlyRoute>
        }
      />
      <Route
        path="/login/university"
        element={
          <PublicOnlyRoute portalId="university">
            <PortalLoginView portalId="university" />
          </PublicOnlyRoute>
        }
      />
      <Route
        path="/login/scout"
        element={
          <PublicOnlyRoute portalId="scout">
            <PortalLoginView portalId="scout" />
          </PublicOnlyRoute>
        }
      />

      {/* Public Self-Signup & Account Action Flows */}
      <Route
        path="/signup/athlete"
        element={
          <PublicOnlyRoute portalId="athlete">
            <AthleteSignUpRoute />
          </PublicOnlyRoute>
        }
      />
      <Route path="/accept-invite" element={<AcceptInvitationView />} />
      <Route path="/forgot-password" element={<ForgotPasswordView />} />
      <Route path="/reset-password" element={<ResetPasswordView />} />
      <Route path="/verify-email" element={<VerifyEmailView />} />

      {/* Protected Athlete Portal */}
      <Route
        path="/athlete/onboarding"
        element={
          <ProtectedRoute allowedRoles={["ATHLETE", "ADMIN"]} portalId="athlete">
            <AthleteOnboardingRoute />
          </ProtectedRoute>
        }
      />
      <Route
        path="/athlete/*"
        element={
          <ProtectedRoute
            allowedRoles={["ATHLETE", "ADMIN"]}
            portalId="athlete"
            requireOnboardingComplete
          >
            <AthletePortalRoute />
          </ProtectedRoute>
        }
      />

      {/* Protected Staff / Organizer Portal */}
      <Route
        path="/staff/*"
        element={
          <ProtectedRoute allowedRoles={["ORGANIZER", "ADMIN"]} portalId="staff">
            <StaffPortalRoute />
          </ProtectedRoute>
        }
      />

      {/* Explicit Unauthorized & Catch-all */}
      <Route path="/unauthorized" element={<UnauthorizedView />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
