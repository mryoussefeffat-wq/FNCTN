import { useEffect, useState, type FormEvent } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import Logo from "../Logo"
import { previewInvitation } from "../../services/authService"
import { useAuth } from "../../context/AuthContext"
import { getDefaultHomeForUser } from "../../config/portals"
import type { ApiProblemDetails, InvitationPreviewResponse } from "../../types/api"

/**
 * Invite-only onboarding flow (`/accept-invite?token=...`).
 * Calls GET /api/auth/invitations/preview first:
 * - If `existingAccount === true`, prompts for `currentPassword` to confirm role upgrade
 *   (preserving the user's existing password).
 * - If `existingAccount === false`, prompts for name + new password to create the account.
 */
export default function AcceptInvitationView() {
  const [searchParams] = useSearchParams()
  const token = (searchParams.get("token") || "").trim()
  const navigate = useNavigate()
  const { acceptInvite } = useAuth()

  const [loadingPreview, setLoadingPreview] = useState(true)
  const [preview, setPreview] = useState<InvitationPreviewResponse | null>(null)
  const [previewError, setPreviewError] = useState<string | null>(null)

  const [firstName, setFirstName] = useState("")
  const [lastName, setLastName] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [currentPassword, setCurrentPassword] = useState("")

  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    if (!token) {
      setPreviewError("Missing invitation token. Please open the full invitation link from your email.")
      setLoadingPreview(false)
      return
    }

    previewInvitation(token)
      .then((data) => {
        if (!active) return
        setPreview(data)
        setPreviewError(null)
      })
      .catch((err: unknown) => {
        if (!active) return
        const problem = err as ApiProblemDetails
        setPreviewError(problem?.detail || "This invitation link is invalid, revoked, or expired.")
      })
      .finally(() => {
        if (active) setLoadingPreview(false)
      })

    return () => {
      active = false
    }
  }, [token])

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!preview) return
    setSubmitError(null)

    if (preview.existingAccount) {
      if (!currentPassword) {
        setSubmitError("Please enter your current account password to confirm adding this role.")
        return
      }
    } else {
      if (password.length < 8) {
        setSubmitError("Password must be at least 8 characters long.")
        return
      }
      if (password !== confirmPassword) {
        setSubmitError("Passwords do not match.")
        return
      }
    }

    setSubmitting(true)
    try {
      const res = await acceptInvite(
        preview.existingAccount
          ? { token, currentPassword }
          : {
              token,
              password,
              firstName: firstName.trim() || undefined,
              lastName: lastName.trim() || undefined,
            },
      )
      navigate(getDefaultHomeForUser(res.user), { replace: true })
    } catch (err: unknown) {
      const problem = err as ApiProblemDetails
      setSubmitError(problem?.detail || "Unable to accept invitation. Please check your details.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="relative flex min-h-[100dvh] w-full flex-col items-center justify-center bg-[#000000] px-4 py-10 text-white">
      <div className="w-full max-w-md rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="text-center space-y-2 border-b border-[#1F1F24] pb-5">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#A60E13]/40 bg-[#A60E13]/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-[#A60E13]">
            Invite-Only Onboarding
          </div>
          <div className="flex justify-center pt-1">
            <Logo size="text-2xl sm:text-3xl" />
          </div>
        </div>

        {loadingPreview ? (
          <div className="py-10 text-center space-y-3">
            <span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-[#A60E13] border-t-transparent" />
            <p className="font-mono text-xs text-[#8E8E93]">Validating invitation link...</p>
          </div>
        ) : previewError || !preview ? (
          <div className="space-y-4 text-center">
            <div className="rounded-xl border border-[#A60E13]/50 bg-[#A60E13]/15 px-4 py-3 font-mono text-xs text-[#FF6B70]">
              ⚠️ {previewError || "Invalid invitation."}
            </div>
            <Link
              to="/"
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#1F1F24] bg-[#000000] px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-white hover:border-white/30"
            >
              Return to Website
            </Link>
          </div>
        ) : (
          <>
            <div className="rounded-2xl border border-[#1F1F24] bg-[#000000] p-4 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase text-[#8E8E93]">Invited Email</span>
                <span className="font-mono font-semibold text-white truncate">{preview.email}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase text-[#8E8E93]">Assigned Role</span>
                <span className="rounded-md border border-[#A60E13]/50 bg-[#A60E13]/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#A60E13]">
                  {preview.role}
                </span>
              </div>
            </div>

            {preview.existingAccount && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-200 leading-relaxed">
                An active FNCTN account already exists for <strong>{preview.email}</strong>.
                Confirm your current password below to append the <strong>{preview.role}</strong>{" "}
                role. Your existing password will remain unchanged.
              </div>
            )}

            {submitError && (
              <div
                role="alert"
                className="rounded-xl border border-[#A60E13]/60 bg-[#A60E13]/15 px-4 py-3 font-mono text-xs text-[#FF6B70]"
              >
                ⚠️ {submitError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {preview.existingAccount ? (
                <div>
                  <label
                    htmlFor="invite-current-password"
                    className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#8E8E93] mb-1.5"
                  >
                    Current Account Password *
                  </label>
                  <input
                    id="invite-current-password"
                    type="password"
                    required
                    autoComplete="current-password"
                    disabled={submitting}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter your existing FNCTN password"
                    className="w-full min-h-[46px] rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                  />
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="invite-first-name"
                        className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#8E8E93] mb-1.5"
                      >
                        First Name *
                      </label>
                      <input
                        id="invite-first-name"
                        type="text"
                        required
                        disabled={submitting}
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        placeholder="e.g. Karim"
                        className="w-full min-h-[46px] rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="invite-last-name"
                        className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#8E8E93] mb-1.5"
                      >
                        Last Name *
                      </label>
                      <input
                        id="invite-last-name"
                        type="text"
                        required
                        disabled={submitting}
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        placeholder="e.g. Nabil"
                        className="w-full min-h-[46px] rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="invite-new-password"
                      className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#8E8E93] mb-1.5"
                    >
                      Set Password (min 8 chars) *
                    </label>
                    <input
                      id="invite-new-password"
                      type="password"
                      required
                      minLength={8}
                      autoComplete="new-password"
                      disabled={submitting}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="w-full min-h-[46px] rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="invite-confirm-password"
                      className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#8E8E93] mb-1.5"
                    >
                      Confirm Password *
                    </label>
                    <input
                      id="invite-confirm-password"
                      type="password"
                      required
                      minLength={8}
                      autoComplete="new-password"
                      disabled={submitting}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="w-full min-h-[46px] rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                    />
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#A60E13] px-6 py-3 font-mono text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#BF1218] active:scale-[0.99] shadow-lg shadow-[#A60E13]/30 cursor-pointer disabled:opacity-60"
              >
                {submitting
                  ? "Activating..."
                  : preview.existingAccount
                    ? `Confirm & Add ${preview.role} Role`
                    : `Activate ${preview.role} Account`}
              </button>
            </form>
          </>
        )}
      </div>
    </main>
  )
}
