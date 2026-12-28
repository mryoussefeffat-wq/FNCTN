import type { ReactNode } from "react"
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom"
import { useAuth } from "../../context/AuthContext"
import {
  PORTALS,
  getDefaultHomeForUser,
  getHomePathForPortal,
  userHasAnyRole,
} from "../../config/portals"
import type { CanonicalRole, PortalType } from "../../types/api"
import Logo from "../Logo"

function FullPageAuthLoader() {
  return (
    <div className="flex min-h-[100dvh] w-full flex-col items-center justify-center bg-[#000000] text-white">
      <div className="flex flex-col items-center gap-4">
        <Logo size="text-3xl" clickable={false} />
        <div className="flex items-center gap-2.5 font-mono text-xs uppercase tracking-widest text-[#8E8E93]">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#A60E13] border-t-transparent" />
          <span>Verifying Session...</span>
        </div>
      </div>
    </div>
  )
}

interface ProtectedRouteProps {
  children: ReactNode
  allowedRoles: readonly CanonicalRole[]
  portalId: PortalType
  requireOnboardingComplete?: boolean
}

/**
 * Guards authenticated portal routes with strict portal-scoped session enforcement.
 * - Preserves `location.state.from` so deep links redirect back after login.
 * - Renders `<PortalMismatchView />` (without auto-logging out) when the user is
 *   authenticated in a different portal (`user.activePortal !== portalId`).
 * - Shows `<UnauthorizedView />` instead of redirect loops on role mismatch.
 */
export function ProtectedRoute({
  children,
  allowedRoles,
  portalId,
  requireOnboardingComplete = false,
}: ProtectedRouteProps) {
  const { user, status } = useAuth()
  const location = useLocation()

  if (status === "loading") {
    return <FullPageAuthLoader />
  }

  if (status !== "authenticated" || !user) {
    const loginPath = PORTALS[portalId].loginPath
    return <Navigate to={loginPath} state={{ from: location }} replace />
  }

  if (user.activePortal && user.activePortal !== portalId) {
    return (
      <PortalMismatchView
        activePortal={user.activePortal}
        targetPortal={portalId}
      />
    )
  }

  if (!userHasAnyRole(user, allowedRoles)) {
    return <UnauthorizedView attemptedPortal={portalId} />
  }

  if (
    requireOnboardingComplete &&
    portalId === "athlete" &&
    user.roles.includes("ATHLETE") &&
    !user.isOnboardingComplete &&
    location.pathname !== "/athlete/onboarding"
  ) {
    return <Navigate to="/athlete/onboarding" replace />
  }

  return <>{children}</>
}

interface PublicOnlyRouteProps {
  children: ReactNode
  portalId: PortalType
}

/**
 * Only redirects when the user is already authenticated in THIS exact portal
 * (`user.activePortal === portalId`). When authenticated in a different portal,
 * allows the login screen to render so the user can explicitly switch portals.
 */
export function PublicOnlyRoute({ children, portalId }: PublicOnlyRouteProps) {
  const { user, status } = useAuth()
  const location = useLocation()

  if (status === "loading") {
    return <FullPageAuthLoader />
  }

  if (status === "authenticated" && user && user.activePortal === portalId) {
    const fromState = (location.state as { from?: { pathname?: string; search?: string } } | null)
      ?.from
    const fromPath =
      fromState?.pathname && fromState.pathname.startsWith(PORTALS[portalId].homePath)
        ? `${fromState.pathname}${fromState.search || ""}`
        : null

    if (
      portalId === "athlete" &&
      user.roles.includes("ATHLETE") &&
      !user.isOnboardingComplete
    ) {
      return <Navigate to="/athlete/onboarding" replace />
    }

    return <Navigate to={fromPath || PORTALS[portalId].homePath} replace />
  }

  return <>{children}</>
}

export function PortalMismatchView({
  activePortal,
  targetPortal,
}: {
  activePortal: PortalType
  targetPortal: PortalType
}) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const currentPortalCfg = PORTALS[activePortal]
  const targetPortalCfg = PORTALS[targetPortal]
  const currentPortalHome = getHomePathForPortal(activePortal, user)

  return (
    <main className="flex min-h-[100dvh] w-full flex-col items-center justify-center bg-[#000000] px-4 py-12 text-white">
      <div className="w-full max-w-md rounded-3xl border border-[#1F1F24] bg-[#0B0B0D] p-7 text-center shadow-2xl space-y-5">
        <div className="flex justify-center">
          <Logo size="text-2xl" />
        </div>

        <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-amber-400">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
          Active Session: {currentPortalCfg.label}
        </div>

        <div className="space-y-2">
          <h1 className="font-sans text-xl font-bold text-white">
            Switch Portal to Continue
          </h1>
          <p className="text-xs leading-relaxed text-[#8E8E93]">
            You are currently signed in to the{" "}
            <strong className="text-white">{currentPortalCfg.label}</strong>
            {user?.email ? ` as ${user.email}` : ""}. For security, sessions are scoped to
            one portal at a time and cannot access the{" "}
            <strong className="text-white">{targetPortalCfg.label}</strong> directly.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => navigate(currentPortalHome)}
            className="min-h-[44px] w-full rounded-xl bg-[#A60E13] px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#BF1218] cursor-pointer"
          >
            Go back to {currentPortalCfg.label}
          </button>

          <Link
            to={targetPortalCfg.loginPath}
            state={{ from: location }}
            className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#1F1F24] bg-[#000000] px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-white transition hover:border-[#A60E13] hover:text-[#A60E13]"
          >
            Sign in to {targetPortalCfg.label}
          </Link>
        </div>
      </div>
    </main>
  )
}

export function UnauthorizedView({ attemptedPortal }: { attemptedPortal?: PortalType }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const homeForUser = getDefaultHomeForUser(user)

  return (
    <main className="flex min-h-[100dvh] w-full flex-col items-center justify-center bg-[#000000] px-4 py-12 text-white">
      <div className="w-full max-w-md rounded-3xl border border-[#1F1F24] bg-[#0B0B0D] p-7 text-center shadow-2xl space-y-5">
        <div className="flex justify-center">
          <Logo size="text-2xl" />
        </div>
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#A60E13]/40 bg-[#A60E13]/15 font-mono text-lg font-black text-[#A60E13]">
          403
        </div>
        <div className="space-y-2">
          <h1 className="font-sans text-xl font-bold text-white">
            Portal Access Restricted
          </h1>
          <p className="text-xs leading-relaxed text-[#8E8E93]">
            {attemptedPortal
              ? `Your current account (${user?.email || "signed in"}) does not have permission to access the ${PORTALS[attemptedPortal].label}.`
              : "Your current account does not have permission to view this page."}
          </p>
        </div>

        <div className="flex flex-col gap-2.5 pt-2">
          {homeForUser !== "/" && (
            <button
              type="button"
              onClick={() => navigate(homeForUser)}
              className="min-h-[44px] w-full rounded-xl bg-[#A60E13] px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#BF1218] cursor-pointer"
            >
              Go to My Portal
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate("/")}
            className="min-h-[44px] w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-white transition hover:border-white/30 cursor-pointer"
          >
            Back to Website
          </button>
          {user && (
            <button
              type="button"
              onClick={async () => {
                await logout()
                navigate(attemptedPortal ? PORTALS[attemptedPortal].loginPath : "/")
              }}
              className="mt-1 font-mono text-[11px] text-[#8E8E93] underline underline-offset-4 hover:text-white cursor-pointer"
            >
              Sign out &amp; switch account
            </button>
          )}
        </div>
      </div>
    </main>
  )
}
