import { useState, type FormEvent } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import Logo from "../Logo"
import { forgotPassword, resetPassword } from "../../services/authService"
import type { ApiProblemDetails } from "../../types/api"

export function ForgotPasswordView() {
  const [email, setEmail] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      const res = await forgotPassword({ email: email.trim() })
      setSubmittedMessage(
        res.message ||
          "If an account with that email exists, password reset instructions have been sent.",
      )
    } catch (err: unknown) {
      const problem = err as ApiProblemDetails
      setError(problem?.detail || "Unable to submit request. Please try again.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="flex min-h-[100dvh] w-full flex-col items-center justify-center bg-[#000000] px-4 py-10 text-white">
      <div className="w-full max-w-md rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="text-center space-y-2 border-b border-[#1F1F24] pb-5">
          <div className="flex justify-center">
            <Logo size="text-2xl sm:text-3xl" />
          </div>
          <h1 className="font-sans text-xl font-bold text-white">Reset Your Password</h1>
          <p className="text-xs text-[#8E8E93]">
            Enter the email address associated with your FNCTN account.
          </p>
        </div>

        {submittedMessage ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-4 text-xs text-emerald-300 leading-relaxed">
              ✓ {submittedMessage}
            </div>
            <Link
              to="/login/athlete"
              className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#A60E13] px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-white hover:bg-[#BF1218]"
            >
              Back to Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-xl border border-[#A60E13]/60 bg-[#A60E13]/15 px-4 py-3 font-mono text-xs text-[#FF6B70]">
                ⚠️ {error}
              </div>
            )}

            <div>
              <label
                htmlFor="forgot-email"
                className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#8E8E93] mb-1.5"
              >
                Email Address *
              </label>
              <input
                id="forgot-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@university.edu.eg"
                className="w-full min-h-[46px] rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#A60E13] px-6 py-3 font-mono text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#BF1218] cursor-pointer disabled:opacity-60"
            >
              {submitting ? "Sending..." : "Send Reset Instructions"}
            </button>
          </form>
        )}

        <div className="border-t border-[#1F1F24] pt-4 text-center">
          <Link
            to="/login/athlete"
            className="font-mono text-xs text-[#8E8E93] hover:text-white underline underline-offset-4"
          >
            ← Back to Sign In
          </Link>
        </div>
      </div>
    </main>
  )
}

export function ResetPasswordView() {
  const [searchParams] = useSearchParams()
  const token = (searchParams.get("token") || "").trim()
  const navigate = useNavigate()

  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    if (!token) {
      setError("Missing password reset token.")
      return
    }
    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters long.")
      return
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.")
      return
    }

    setSubmitting(true)
    try {
      await resetPassword({ token, newPassword })
      navigate("/login/athlete", {
        replace: true,
        state: { notice: "Password reset successfully. Please sign in with your new password." },
      })
    } catch (err: unknown) {
      const problem = err as ApiProblemDetails
      setError(problem?.detail || "Password reset token is invalid or has expired.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="flex min-h-[100dvh] w-full flex-col items-center justify-center bg-[#000000] px-4 py-10 text-white">
      <div className="w-full max-w-md rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="text-center space-y-2 border-b border-[#1F1F24] pb-5">
          <div className="flex justify-center">
            <Logo size="text-2xl sm:text-3xl" />
          </div>
          <h1 className="font-sans text-xl font-bold text-white">Choose a New Password</h1>
          <p className="text-xs text-[#8E8E93]">
            All existing sessions will be signed out once your password is updated.
          </p>
        </div>

        {!token ? (
          <div className="space-y-4 text-center">
            <div className="rounded-xl border border-[#A60E13]/60 bg-[#A60E13]/15 px-4 py-3 font-mono text-xs text-[#FF6B70]">
              ⚠️ Missing reset token. Please use the link from your reset email.
            </div>
            <Link
              to="/forgot-password"
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#A60E13] px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-white"
            >
              Request New Reset Link
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-xl border border-[#A60E13]/60 bg-[#A60E13]/15 px-4 py-3 font-mono text-xs text-[#FF6B70]">
                ⚠️ {error}
              </div>
            )}

            <div>
              <label
                htmlFor="reset-new-password"
                className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#8E8E93] mb-1.5"
              >
                New Password (min 8 chars) *
              </label>
              <input
                id="reset-new-password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full min-h-[46px] rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="reset-confirm-password"
                className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#8E8E93] mb-1.5"
              >
                Confirm New Password *
              </label>
              <input
                id="reset-confirm-password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full min-h-[46px] rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#A60E13] px-6 py-3 font-mono text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#BF1218] cursor-pointer disabled:opacity-60"
            >
              {submitting ? "Updating Password..." : "Update Password"}
            </button>
          </form>
        )}
      </div>
    </main>
  )
}
