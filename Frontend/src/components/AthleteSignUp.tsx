import { useState, useEffect, type FormEvent } from "react"
import { checkEmailAvailability } from "../services/authService"
import { useAuth } from "../context/AuthContext"
import { validateAthleteSignUp } from "../utils/validation"
import LegalDocumentModal, { type LegalDocumentTab } from "./LegalDocumentModal"

interface AthleteSignUpProps {
  onNavigateToLogin: () => void
  onSuccess: (info: {
    email: string
    fullName?: string
    userId?: string
  }) => void
}

export default function AthleteSignUp({
  onNavigateToLogin,
  onSuccess,
}: AthleteSignUpProps) {
  const { register } = useAuth()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [acceptedTermsPrivacy, setAcceptedTermsPrivacy] = useState(false)
  const [acceptedWaiver, setAcceptedWaiver] = useState(false)
  const [legalModalOpen, setLegalModalOpen] = useState(false)
  const [legalModalTab, setLegalModalTab] = useState<LegalDocumentTab>("terms")

  const [loading, setLoading] = useState(false)
  const [isCheckingEmail, setIsCheckingEmail] = useState(false)
  const [emailError, setEmailError] = useState<string | null>(null)
  const [isEmailTaken, setIsEmailTaken] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const isPasswordValid = password.length >= 8
  const allConsentsAccepted = acceptedTermsPrivacy && acceptedWaiver

  function openLegalDocument(tab: LegalDocumentTab) {
    setLegalModalTab(tab)
    setLegalModalOpen(true)
  }

  function handleAcceptFromModal(tab: LegalDocumentTab) {
    if (tab === "waiver") {
      setAcceptedWaiver(true)
    } else {
      setAcceptedTermsPrivacy(true)
    }
    if (errorMessage) setErrorMessage(null)
  }

  // Real-time debounced email availability check (350ms debounce)
  useEffect(() => {
    const clean = email.trim().toLowerCase()
    if (!clean || !clean.includes("@") || clean.length < 5) {
      setEmailError(null)
      setIsEmailTaken(false)
      setIsCheckingEmail(false)
      return
    }

    const timer = setTimeout(async () => {
      setIsCheckingEmail(true)
      try {
        const res = await checkEmailAvailability(clean)
        if (res.exists) {
          setIsEmailTaken(true)
          setEmailError("This email is already registered. Please log in.")
        } else {
          setIsEmailTaken(false)
          setEmailError(null)
        }
      } catch {
        // Fall back gracefully to backend submission validation
      } finally {
        setIsCheckingEmail(false)
      }
    }, 350)

    return () => clearTimeout(timer)
  }, [email])

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setErrorMessage(null)

    // Guard: Prevent proceeding if email is already taken
    if (isEmailTaken) {
      setErrorMessage("This email is already registered. Please log in.")
      return
    }

    // Validate using utility function
    const validation = validateAthleteSignUp({
      email,
      password,
    })

    if (!validation.valid) {
      setErrorMessage(validation.error || "Please check your inputs.")
      return
    }

    if (!acceptedTermsPrivacy || !acceptedWaiver) {
      setErrorMessage(
        "Please accept the Terms & Conditions, Privacy Policy, and Athlete Liability & Media Waiver to continue.",
      )
      return
    }

    setLoading(true)

    try {
      const result = await register({
        email,
        password,
      })

      try {
        localStorage.setItem(
          "fnctn_signup_consents",
          JSON.stringify({
            email: result.user.email,
            termsVersion: "1.0",
            privacyVersion: "1.0",
            waiverVersion: "1.0",
            acceptedAt: new Date().toISOString(),
          }),
        )
      } catch {
        // Ignore storage restrictions
      }

      setSuccessMessage(
        `Welcome aboard! Setting up your questionnaire...`,
      )

      setTimeout(() => {
        onSuccess({
          email: result.user.email,
          fullName: result.user.fullName,
          userId: result.user.id,
        })
      }, 600)
    } catch (err: unknown) {
      const errorMsg =
        err instanceof Error
          ? err.message
          : (err as { detail?: string })?.detail ||
            "An unexpected error occurred. Please try again."

      setErrorMessage(errorMsg)
      if (
        errorMsg.toLowerCase().includes("already registered") ||
        errorMsg.toLowerCase().includes("already used") ||
        errorMsg.toLowerCase().includes("already taken")
      ) {
        setIsEmailTaken(true)
        setEmailError("This email is already registered. Please log in.")
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="relative flex h-full flex-col overflow-y-auto px-5 py-6 sm:px-8 no-scrollbar">
      {/* Header bar */}
      <div className="mb-6 flex items-center justify-between">
        <button
          type="button"
          onClick={onNavigateToLogin}
          className="inline-flex min-h-[44px] items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-mute transition hover:text-volt cursor-pointer"
          aria-label="Back to Log In"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
          Back
        </button>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-volt/30 bg-volt/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-volt">
          <span className="h-1.5 w-1.5 rounded-full bg-volt animate-pulse" />
          Athlete Portal
        </span>
      </div>

      {/* Title & Headline */}
      <div className="mb-6">
        <h1 className="display text-3xl leading-none text-white sm:text-4xl">
          Create Student <br />
          <span className="text-volt">Athlete</span> Account
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-mute">
          Track tournament fixtures, view live match scores, and build your
          verified athletic profile for university scouts.
        </p>
      </div>

      {/* Success notification */}
      {successMessage && (
        <div
          role="status"
          className="mb-5 rounded-xl border border-volt/50 bg-volt/15 p-4 text-xs font-medium text-white shadow-lg shadow-volt/10"
        >
          <div className="flex items-center gap-2">
            <svg
              className="h-5 w-5 text-volt shrink-0"
              viewBox="0 0 20 20"
              fill="currentColor"
            >
              <path
                fillRule="evenodd"
                d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                clipRule="evenodd"
              />
            </svg>
            <p className="leading-tight">{successMessage}</p>
          </div>
          <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-volt">
            Redirecting to sign in...
          </p>
        </div>
      )}

      {/* Error notification */}
      {errorMessage && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-red-500/40 bg-red-950/40 p-4 text-xs text-red-200"
        >
          <div className="flex items-start gap-2">
            <svg
              className="mt-0.5 h-4 w-4 text-red-400 shrink-0"
              viewBox="0 0 20 20"
              fill="currentColor"
            >
              <path
                fillRule="evenodd"
                d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
                clipRule="evenodd"
              />
            </svg>
            <div className="flex-1">
              <p className="leading-snug">{errorMessage}</p>
              {isEmailTaken && (
                <button
                  type="button"
                  onClick={onNavigateToLogin}
                  className="mt-2 inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-volt underline decoration-volt underline-offset-4 hover:text-white cursor-pointer"
                >
                  Log In to this account &rarr;
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Registration Form */}
      <form onSubmit={handleSubmit} className="space-y-4">

        {/* Email Field */}
        <label className="block">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-widest text-mute">
              Email Address
            </span>
            {isCheckingEmail ? (
              <span className="font-mono text-[10px] text-mute flex items-center gap-1">
                <span className="inline-block h-2 w-2 animate-spin rounded-full border border-volt border-t-transparent" />
                Checking...
              </span>
            ) : isEmailTaken ? (
              <span className="font-mono text-[10px] text-red-400 font-semibold">
                Already registered
              </span>
            ) : email.includes("@") && email.length >= 6 ? (
              <span className="font-mono text-[10px] text-volt">
                ✓ Available
              </span>
            ) : null}
          </div>
          <input
            type="email"
            name="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => {
              setEmail(e.target.value)
              if (errorMessage) setErrorMessage(null)
            }}
            placeholder="athlete@university.edu.eg"
            disabled={loading || Boolean(successMessage)}
            className={`w-full min-h-[46px] rounded-xl border bg-card px-4 py-3 text-base sm:text-sm text-white outline-none transition placeholder:text-mute/50 disabled:opacity-50 ${
              isEmailTaken
                ? "border-red-500 focus:border-red-500 focus:ring-1 focus:ring-red-500/40"
                : "border-line focus:border-volt focus:ring-1 focus:ring-volt/40"
            }`}
          />
          {emailError && (
            <div className="mt-1.5 flex items-center justify-between text-xs text-red-400 font-medium">
              <span>{emailError}</span>
              <button
                type="button"
                onClick={onNavigateToLogin}
                className="font-bold underline decoration-red-400 hover:text-white cursor-pointer ml-2 shrink-0"
              >
                Log In
              </button>
            </div>
          )}
        </label>

        {/* Password Field */}
        <label className="block">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-widest text-mute">
              Password
            </span>
            <span
              className={`font-mono text-[10px] ${
                password.length === 0
                  ? "text-mute"
                  : isPasswordValid
                    ? "text-volt"
                    : "text-amber-400"
              }`}
            >
              {password.length === 0
                ? "Min 8 characters"
                : isPasswordValid
                  ? "✓ 8+ chars"
                  : `${password.length}/8 chars`}
            </span>
          </div>
          <div className="relative">
            <input
              type={showPassword ? "text" : "password"}
              name="new-password"
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              disabled={loading || Boolean(successMessage)}
              className="w-full min-h-[46px] rounded-xl border border-line bg-card px-4 py-3 pr-11 text-base sm:text-sm text-white outline-none transition placeholder:text-mute/50 focus:border-volt focus:ring-1 focus:ring-volt/40 disabled:opacity-50"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-mute transition hover:text-white cursor-pointer"
            >
              {showPassword ? (
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                  <line x1="1" y1="1" x2="23" y2="23" />
                </svg>
              ) : (
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              )}
            </button>
          </div>
        </label>

        {/* Required Legal & Athlete Waiver Consents */}
        <div className="space-y-2.5 rounded-xl border border-[#1F1F24] bg-[#0B0B0D] p-3.5 text-xs">
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              required
              checked={acceptedTermsPrivacy}
              onChange={(e) => {
                setAcceptedTermsPrivacy(e.target.checked)
                if (errorMessage) setErrorMessage(null)
              }}
              disabled={loading || Boolean(successMessage)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#27272E] accent-[#A60E13] cursor-pointer"
            />
            <span className="leading-snug text-white/85">
              I agree to the{" "}
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault()
                  openLegalDocument("terms")
                }}
                className="font-semibold text-white underline decoration-[#A60E13] underline-offset-2 hover:text-[#A60E13] cursor-pointer"
              >
                Terms &amp; Conditions
              </button>{" "}
              and{" "}
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault()
                  openLegalDocument("privacy")
                }}
                className="font-semibold text-white underline decoration-[#A60E13] underline-offset-2 hover:text-[#A60E13] cursor-pointer"
              >
                Privacy Policy
              </button>
              . *
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              required
              checked={acceptedWaiver}
              onChange={(e) => {
                setAcceptedWaiver(e.target.checked)
                if (errorMessage) setErrorMessage(null)
              }}
              disabled={loading || Boolean(successMessage)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#27272E] accent-[#A60E13] cursor-pointer"
            />
            <span className="leading-snug text-white/85">
              I accept the{" "}
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault()
                  openLegalDocument("waiver")
                }}
                className="font-semibold text-white underline decoration-[#A60E13] underline-offset-2 hover:text-[#A60E13] cursor-pointer"
              >
                Athlete Participation, Media &amp; Liability Waiver
              </button>{" "}
              for collegiate competitions. *
            </span>
          </label>
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          disabled={
            loading ||
            Boolean(successMessage) ||
            isEmailTaken ||
            !allConsentsAccepted
          }
          className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#A60E13] py-3.5 text-xs font-bold uppercase tracking-widest text-white transition hover:bg-[#BF1218] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer shadow-md shadow-[#A60E13]/30"
        >
          {loading ? (
            <>
              <svg
                className="h-4 w-4 animate-spin text-white"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                />
              </svg>
              <span>Creating Account...</span>
            </>
          ) : (
            <span>Create Student Athlete Account</span>
          )}
        </button>
      </form>

      {/* Switch to login option */}
      <div className="mt-8 flex flex-col items-center gap-3 text-center text-xs pb-6">
        <p className="text-mute">
          Already registered?{" "}
          <button
            type="button"
            onClick={onNavigateToLogin}
            className="font-bold text-white underline decoration-volt decoration-2 underline-offset-4 hover:text-volt cursor-pointer py-1"
          >
            Log in to your account
          </button>
        </p>

        <p className="max-w-[280px] font-mono text-[10px] leading-normal text-mute/60">
          By signing up, you agree to official tournament participation and
          university eligibility guidelines.
        </p>
      </div>

      <LegalDocumentModal
        isOpen={legalModalOpen}
        activeTab={legalModalTab}
        onTabChange={setLegalModalTab}
        onClose={() => setLegalModalOpen(false)}
        onAccept={handleAcceptFromModal}
      />
    </div>
  )
}
