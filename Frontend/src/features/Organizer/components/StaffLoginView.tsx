import { useState, type FormEvent } from "react"
import Logo from "../../../components/Logo"
import { loginUser, logoutUser } from "../../../services/authService"
import type { ApiProblemDetails, AuthUser } from "../../../types/api"

interface StaffLoginViewProps {
  onBackToLanding: () => void
  onLoginSuccess: (user: AuthUser) => void
}

const AUTHORIZED_STAFF_ROLES = ["organizer", "admin"]

export default function StaffLoginView({
  onBackToLanding,
  onLoginSuccess,
}: StaffLoginViewProps) {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setErrorMessage(null)
    setLoading(true)

    try {
      const response = await loginUser({ email: email.trim(), password })
      const role = response.user?.role

      if (!role || !AUTHORIZED_STAFF_ROLES.includes(role)) {
        await logoutUser()
        setErrorMessage(
          "Access denied. Only authorized FNCTN Staff accounts can access this portal.",
        )
        return
      }

      onLoginSuccess(response.user)
    } catch (err: unknown) {
      const problem = err as ApiProblemDetails
      setErrorMessage(
        problem?.detail || "Invalid staff credentials. Please verify your email and password.",
      )
    } finally {
      setLoading(false)
    }
  }

  function handleQuickFillStaffAccount() {
    setEmail("organizer@fnctn.eg")
    setPassword("Password123!")
    setErrorMessage(null)
  }

  return (
    <main className="relative flex min-h-[100dvh] w-full flex-col items-center justify-center bg-[#000000] px-4 py-10 text-white selection:bg-[#A60E13] selection:text-white">
      {/* Back to Website */}
      <div className="fixed left-4 top-4 sm:left-6 sm:top-6 z-50">
        <button
          type="button"
          onClick={onBackToLanding}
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

      {/* Staff Login Card */}
      <div className="w-full max-w-md rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="text-center space-y-2 border-b border-[#1F1F24] pb-5">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#A60E13]/40 bg-[#A60E13]/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-[#A60E13]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#A60E13] animate-pulse" />
            Authorized Personnel Only
          </div>
          <div className="flex justify-center pt-1">
            <Logo size="text-2xl sm:text-3xl" subtitle="Staff Portal" onClick={onBackToLanding} />
          </div>
          <p className="text-xs text-[#8E8E93]">
            Sign in with your authorized FNCTN Staff account to access Committee Pitch Tools.
          </p>
        </div>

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
              htmlFor="staff-login-email"
              className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#8E8E93] mb-1.5"
            >
              Staff Email *
            </label>
            <input
              id="staff-login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="staff@fnctn.eg"
              className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none transition"
            />
          </div>

          <div>
            <label
              htmlFor="staff-login-password"
              className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#8E8E93] mb-1.5"
            >
              Password *
            </label>
            <input
              id="staff-login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none transition"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#A60E13] px-6 py-3 font-mono text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#BF1218] active:scale-95 shadow-lg shadow-[#A60E13]/30 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {loading ? (
              <>
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                <span>Verifying Authorization...</span>
              </>
            ) : (
              <span>Sign In to Staff Portal</span>
            )}
          </button>
        </form>

        {/* Dev / Demo Quick-Fill Helper */}
        <div className="pt-3 border-t border-[#1F1F24] flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={handleQuickFillStaffAccount}
            className="font-mono text-[11px] text-[#8E8E93] hover:text-white underline underline-offset-4 transition cursor-pointer"
          >
            Fill Staff Demo Credentials (organizer@fnctn.eg)
          </button>
          <p className="font-mono text-[10px] text-[#52525B] text-center">
            Protected by FNCTN Role-Based Access Control
          </p>
        </div>
      </div>
    </main>
  )
}
