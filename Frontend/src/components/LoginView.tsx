import { useState, useEffect, type FormEvent } from "react"
import { Phone } from "./PhoneLayout"
import Logo from "./Logo"
import Field from "./Field"
import { loginUser, logoutUser } from "../services/authService"
import type { ApiProblemDetails } from "../types/api"

interface LoginViewProps {
  onLogin: (role?: "athlete" | "organizer" | "university") => void
  onNavigateToSignUpAthlete: () => void
  onBackToLanding?: () => void
  onOpenOrganizer?: () => void
  onOpenUniversity?: () => void
  signupNotice?: string | null
  defaultEmail?: string
}

export default function LoginView({
  onLogin,
  onNavigateToSignUpAthlete,
  onBackToLanding,
  onOpenOrganizer,
  onOpenUniversity,
  signupNotice,
  defaultEmail = "",
}: LoginViewProps) {
  const [email, setEmail] = useState(defaultEmail)
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    if (defaultEmail) {
      setEmail(defaultEmail)
    }
  }, [defaultEmail])

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setErrorMessage(null)
    setLoading(true)

    try {
      const response = await loginUser({ email, password })
      const userRole = response.user?.role || "participant"

      if (userRole === "organizer") {
        if (onOpenOrganizer) {
          onOpenOrganizer()
          return
        }
        onLogin("organizer")
      } else if (userRole === "university") {
        // University Directorate portal is deactivated for this release
        await logoutUser()
        setErrorMessage(
          "The University Directorate portal is currently unavailable in this release."
        )
      } else {
        onLogin("athlete")
      }
    } catch (err: unknown) {
      const problem = err as ApiProblemDetails
      setErrorMessage(
        problem?.detail || "Invalid email or password. Please verify your credentials."
      )
    } finally {
      setLoading(false)
    }
  }

  function handleQuickFillTestAccount() {
    setEmail("omar.hassan@test.cu.edu.eg")
    setPassword("Password123!")
    setErrorMessage(null)
  }

  return (
    <Phone>
      <div className="relative flex min-h-full flex-col justify-center px-6 py-10 sm:px-8 overflow-y-auto no-scrollbar">
        {onBackToLanding && (
          <button
            type="button"
            onClick={onBackToLanding}
            className="absolute left-6 top-6 inline-flex min-h-[44px] items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-mute transition hover:text-volt cursor-pointer"
          >
            ← Back to Website
          </button>
        )}

        <div className="mb-6 sm:mb-8 text-center pt-8 sm:pt-0">
          <Logo size="text-5xl sm:text-6xl" onClick={onBackToLanding} />
          <p className="mt-3 font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.2em] text-mute">
            University tournaments. Live.
          </p>
        </div>

        {signupNotice && (
          <div
            role="status"
            className="mb-5 rounded-xl border border-volt/50 bg-volt/15 p-3.5 text-xs text-white"
          >
            <div className="flex items-center gap-2">
              <svg
                className="h-4 w-4 shrink-0 text-volt"
                viewBox="0 0 20 20"
                fill="currentColor"
              >
                <path
                  fillRule="evenodd"
                  d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                  clipRule="evenodd"
                />
              </svg>
              <span>{signupNotice}</span>
            </div>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-red-500/40 bg-red-950/40 p-3.5 text-xs text-red-200"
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
              <span>{errorMessage}</span>
            </div>
          </div>
        )}

        <form className="space-y-4" onSubmit={handleSubmit}>
          <Field
            label="Email"
            type="email"
            placeholder="you@university.edu.eg"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={loading}
            required
          />
          <Field
            label="Password"
            type="password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={loading}
            required
          />
          <button
            type="submit"
            disabled={loading}
            className="mt-2 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#A60E13] py-3.5 text-xs sm:text-sm font-bold uppercase tracking-widest text-white transition hover:bg-[#BF1218] active:scale-[0.99] disabled:opacity-60 cursor-pointer shadow-md shadow-[#A60E13]/30"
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
                <span>Logging In...</span>
              </>
            ) : (
              <span>Log In</span>
            )}
          </button>
        </form>

        {/* Demo Helper Button */}
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={handleQuickFillTestAccount}
            className="text-[11px] font-mono text-[#8E8E93] hover:text-volt transition cursor-pointer underline underline-offset-4"
          >
            Fill [TEST] Athlete Credentials
          </button>
        </div>

        <div className="mt-6 flex flex-col items-center gap-3 text-xs sm:text-sm border-t border-[#1F1F24] pt-5">
          <button
            type="button"
            onClick={onNavigateToSignUpAthlete}
            className="font-bold text-white underline decoration-[#A60E13] decoration-2 underline-offset-4 hover:text-[#A60E13] cursor-pointer py-1"
          >
            Create Student Athlete Account
          </button>
        </div>
      </div>
    </Phone>
  )
}
