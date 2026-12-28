import { useState, type FormEvent } from "react"
import { Link, useLocation, useNavigate } from "react-router-dom"
import Logo from "../Logo"
import { PORTALS } from "../../config/portals"
import { useAuth } from "../../context/AuthContext"
import type { ApiProblemDetails, PortalType } from "../../types/api"

interface PortalLoginViewProps {
  portalId: PortalType
}

/**
 * Reusable, config-driven login screen shared across all FNCTN portals
 * (`/login/athlete`, `/login/staff`, `/login/university`, `/login/scout`).
 * Preserves `location.state.from` deep-link redirect after authentication.
 */
export default function PortalLoginView({ portalId }: PortalLoginViewProps) {
  const portal = PORTALS[portalId]
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const locationState = location.state as
    | { from?: { pathname?: string; search?: string }; notice?: string }
    | null

  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!portal.enabled) return
    setErrorMessage(null)
    setLoading(true)

    try {
      const res = await login({
        email: email.trim(),
        password,
        portal: portalId,
      })

      // Redirect athlete to onboarding if incomplete
      if (
        portalId === "athlete" &&
        res.user.roles.includes("ATHLETE") &&
        !res.user.isOnboardingComplete
      ) {
        navigate("/athlete/onboarding", { replace: true })
        return
      }

      // Preserve deep link within this portal if user came from a protected route
      const from = locationState?.from
      if (from?.pathname && from.pathname.startsWith(portal.homePath)) {
        navigate(`${from.pathname}${from.search || ""}`, { replace: true })
        return
      }

      navigate(portal.homePath, { replace: true })
    } catch (err: unknown) {
      const problem = err as ApiProblemDetails
      setErrorMessage(
        problem?.detail ||
          "Invalid email or password. Please verify your credentials.",
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="relative flex min-h-[100dvh] w-full flex-col items-center justify-center bg-[#000000] px-4 py-10 text-white selection:bg-[#A60E13] selection:text-white">
      {/* Back to Website */}
      <div className="fixed left-4 top-4 sm:left-6 sm:top-6 z-40">
        <Link
          to="/"
          className="flex min-h-[42px] items-center gap-2 rounded-xl border border-[#1F1F24] bg-[#0A0A0A]/90 px-4 py-2 font-mono text-xs text-white backdrop-blur-md transition hover:border-[#A60E13] hover:text-[#A60E13] shadow-2xl"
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
        </Link>
      </div>

      {/* Portal Login Card */}
      <div className="w-full max-w-md rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="text-center space-y-2 border-b border-[#1F1F24] pb-5">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#A60E13]/40 bg-[#A60E13]/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-[#A60E13]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#A60E13] animate-pulse" />
            {portal.badge}
          </div>
          <div className="flex justify-center pt-1">
            <Logo size="text-2xl sm:text-3xl" subtitle={portal.subtitle} />
          </div>
          <p className="text-xs text-[#8E8E93] leading-relaxed">
            {portal.description}
          </p>
        </div>

        {locationState?.notice && (
          <div
            role="status"
            className="rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-4 py-3 text-xs text-emerald-300"
          >
            ✓ {locationState.notice}
          </div>
        )}

        {!portal.enabled ? (
          <div className="rounded-2xl border border-[#1F1F24] bg-[#000000] p-5 text-center space-y-3">
            <p className="font-sans text-sm font-bold text-white">
              {portal.label} is not active in this release
            </p>
            <p className="text-xs text-[#8E8E93] leading-relaxed">
              This portal is provisioned on our unified authentication core and will open
              in an upcoming release.
            </p>
            <Link
              to="/"
              className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[#A60E13] px-5 py-2 font-mono text-xs font-bold uppercase tracking-wider text-white hover:bg-[#BF1218] transition"
            >
              Return to Home
            </Link>
          </div>
        ) : (
          <>
            {errorMessage && (
              <div
                role="alert"
                className="rounded-xl border border-[#A60E13]/60 bg-[#A60E13]/15 px-4 py-3 font-mono text-xs text-[#FF6B70]"
              >
                ⚠️ {errorMessage}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor={`${portalId}-login-email`}
                  className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#8E8E93] mb-1.5"
                >
                  Email Address *
                </label>
                <input
                  id={`${portalId}-login-email`}
                  type="email"
                  required
                  autoComplete="email"
                  disabled={loading}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={portal.emailPlaceholder}
                  className="w-full min-h-[46px] rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none transition disabled:opacity-50"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor={`${portalId}-login-password`}
                    className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#8E8E93]"
                  >
                    Password *
                  </label>
                  <Link
                    to="/forgot-password"
                    className="font-mono text-[10px] text-[#8E8E93] hover:text-white underline underline-offset-2 transition"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <input
                    id={`${portalId}-login-password`}
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    disabled={loading}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full min-h-[46px] rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 pr-11 text-sm text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none transition disabled:opacity-50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-[#8E8E93] hover:text-white cursor-pointer"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#A60E13] px-6 py-3 font-mono text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#BF1218] active:scale-[0.99] shadow-lg shadow-[#A60E13]/30 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <>
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    <span>Signing In...</span>
                  </>
                ) : (
                  <span>{portal.submitLabel}</span>
                )}
              </button>
            </form>
          </>
        )}

        {/* Footer links */}
        <div className="pt-4 border-t border-[#1F1F24] flex flex-col items-center gap-2.5 text-center">
          {portal.allowSelfSignup && portal.signupPath && (
            <p className="text-xs text-[#8E8E93]">
              New to FNCTN?{" "}
              <Link
                to={portal.signupPath}
                className="font-bold text-white underline decoration-[#A60E13] decoration-2 underline-offset-4 hover:text-[#A60E13]"
              >
                Create Student Athlete Account
              </Link>
            </p>
          )}
          <p className="font-mono text-[10px] text-[#52525B]">
            {portal.footerNote}
          </p>
        </div>
      </div>
    </main>
  )
}
