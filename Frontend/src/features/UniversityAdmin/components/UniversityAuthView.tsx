import { useState, useEffect } from "react"
import Logo from "../../../components/Logo"
import { useAuth } from "../../../hooks/useAuth"
import { checkEmailAvailability } from "../../../services/authService"
import type { AuthUser, LoginRequest, RegisterRequest } from "../../../types/api"

interface UniversityAuthViewProps {
  onBackToLanding: () => void
  onLoginSuccess: (user: AuthUser) => void
  onRegisterSuccess: (user: AuthUser) => void
}

export default function UniversityAuthView({
  onBackToLanding,
  onLoginSuccess,
  onRegisterSuccess,
}: UniversityAuthViewProps) {
  const { login, register, logout, isLoading } = useAuth()
  const [tab, setTab] = useState<"signin" | "signup">("signin")
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // Login form state
  const [loginEmail, setLoginEmail] = useState("")
  const [loginPassword, setLoginPassword] = useState("")

  // Sign up form state
  const [fullName, setFullName] = useState("")
  const [registerEmail, setRegisterEmail] = useState("")
  const [registerPassword, setRegisterPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [isEmailTaken, setIsEmailTaken] = useState(false)
  const [isCheckingEmail, setIsCheckingEmail] = useState(false)
  const [emailCheckMessage, setEmailCheckMessage] = useState<string | null>(null)

  // Debounced check for institutional email availability
  useEffect(() => {
    const clean = registerEmail.trim().toLowerCase()
    if (!clean || !clean.includes("@") || clean.length < 5) {
      setIsEmailTaken(false)
      setIsCheckingEmail(false)
      setEmailCheckMessage(null)
      return
    }

    const timer = setTimeout(async () => {
      setIsCheckingEmail(true)
      try {
        const res = await checkEmailAvailability(clean)
        if (res.exists) {
          setIsEmailTaken(true)
          setEmailCheckMessage("This institutional email is already registered. Please sign in.")
        } else {
          setIsEmailTaken(false)
          setEmailCheckMessage(null)
        }
      } catch {
        // Fall back gracefully
      } finally {
        setIsCheckingEmail(false)
      }
    }, 350)

    return () => clearTimeout(timer)
  }, [registerEmail])

  // Quick-fill credentials for demo
  function handleQuickFill(email: string) {
    setTab("signin")
    setLoginEmail(email)
    setLoginPassword("Password123!")
    setErrorMessage(null)
  }

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErrorMessage(null)

    if (!loginEmail.trim() || !loginPassword) {
      setErrorMessage("Please enter both institutional email and password.")
      return
    }

    try {
      const payload: LoginRequest = {
        email: loginEmail.trim(),
        password: loginPassword,
      }
      const response = await login(payload)
      if (response.user) {
        if (response.user.role !== "university") {
          await logout()
          setErrorMessage(
            "Access Restricted: This account is registered as a Student Athlete. Please sign in via the Athlete Portal."
          )
          return
        }
        onLoginSuccess(response.user)
      }
    } catch (err: unknown) {
      const error = err as Error
      setErrorMessage(error.message || "Failed to sign in. Verify your credentials.")
    }
  }

  async function handleRegisterSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErrorMessage(null)

    if (!fullName.trim()) {
      setErrorMessage("Please enter your official full name.")
      return
    }
    if (!registerEmail.trim() || !registerEmail.includes("@")) {
      setErrorMessage("Please enter a valid official institutional email.")
      return
    }
    if (registerPassword.length < 8) {
      setErrorMessage("Password must be at least 8 characters long.")
      return
    }
    if (registerPassword !== confirmPassword) {
      setErrorMessage("Passwords do not match.")
      return
    }

    if (isEmailTaken) {
      setErrorMessage("This institutional email is already registered. Please sign in.")
      return
    }

    try {
      const payload: RegisterRequest = {
        email: registerEmail.trim(),
        password: registerPassword,
        fullName: fullName.trim(),
        role: "university",
      }
      const response = await register(payload)
      const newUser: AuthUser = {
        id: response.userId,
        email: response.email,
        fullName: fullName.trim(),
        role: "university",
        isOnboardingComplete: false,
      }
      onRegisterSuccess(newUser)
    } catch (err: unknown) {
      const error = err as Error
      const msg = error.message || "Account creation failed. Please try again."
      setErrorMessage(msg)
      if (
        msg.toLowerCase().includes("already registered") ||
        msg.toLowerCase().includes("already used") ||
        msg.toLowerCase().includes("already taken")
      ) {
        setIsEmailTaken(true)
        setEmailCheckMessage("This institutional email is already registered. Please sign in.")
      }
    }
  }

  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center bg-[#000000] px-4 py-12 font-sans text-white selection:bg-[#A60E13] selection:text-white">
      {/* Background glow and subtle collegiate grid */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_-20%,rgba(166,14,19,0.22),transparent)] pointer-events-none" />
      <div className="absolute inset-0 bg-[radial-gradient(#1f1f24_1px,transparent_1px)] [background-size:24px_24px] opacity-25 pointer-events-none" />

      {/* Top back button */}
      <div className="fixed left-6 top-6 z-50">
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

      <div className="relative z-10 w-full max-w-lg">
        {/* Accreditation Seal Header */}
        <div className="mb-6 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#A60E13]/40 bg-[#A60E13]/15 px-3.5 py-1.5 backdrop-blur-md mb-4 shadow-sm shadow-[#A60E13]/20">
            <span className="h-2 w-2 rounded-full bg-[#A60E13] animate-pulse" />
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-white">
              EUSF Official Directorate Portal
            </span>
          </div>

          <div className="flex justify-center mb-2">
            <Logo size="text-2xl sm:text-3xl" subtitle="Collegiate Athletic Directorate" />
          </div>

          <p className="mx-auto max-w-md text-xs sm:text-sm text-[#8E8E93] leading-relaxed">
            Authorized administrative gateway for Egyptian university athletic deans, sports registrars, and delegation directors.
          </p>
        </div>

        {/* Card Container */}
        <div className="rounded-2xl border border-[#1F1F24] bg-[#0A0A0A]/95 p-6 sm:p-8 backdrop-blur-xl shadow-2xl shadow-black/80">
          {/* Tab Selector */}
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#000000] p-1 border border-[#1F1F24] mb-6">
            <button
              type="button"
              onClick={() => {
                setTab("signin")
                setErrorMessage(null)
              }}
              className={`flex items-center justify-center gap-1.5 py-2.5 rounded-lg text-xs font-mono font-bold transition cursor-pointer ${
                tab === "signin"
                  ? "bg-[#1F1F24] text-white shadow-sm"
                  : "text-[#8E8E93] hover:text-white"
              }`}
            >
              <span>🏛️ Sign In</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setTab("signup")
                setErrorMessage(null)
              }}
              className={`flex items-center justify-center gap-1.5 py-2.5 rounded-lg text-xs font-mono font-bold transition cursor-pointer ${
                tab === "signup"
                  ? "bg-[#A60E13] text-white shadow-sm"
                  : "text-[#8E8E93] hover:text-white"
              }`}
            >
              <span>✨ Register Staff</span>
            </button>
          </div>

          {/* Error Banner */}
          {errorMessage && (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-200">
              <svg className="h-4 w-4 shrink-0 text-red-400 mt-0.5" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
              </svg>
              <span>{errorMessage}</span>
            </div>
          )}

          {/* TAB 1: SIGN IN */}
          {tab === "signin" && (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-mono text-[#8E8E93] uppercase tracking-wider mb-1.5">
                  Official Staff Email
                </label>
                <input
                  type="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="dean.cairo@cu.edu.eg"
                  required
                  className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white placeholder-[#8E8E93]/50 focus:border-[#A60E13] focus:outline-none focus:ring-1 focus:ring-[#A60E13] transition font-sans"
                />
              </div>

              <div>
                <label className="block text-xs font-mono text-[#8E8E93] uppercase tracking-wider mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••••••"
                  required
                  className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white placeholder-[#8E8E93]/50 focus:border-[#A60E13] focus:outline-none focus:ring-1 focus:ring-[#A60E13] transition font-sans"
                />
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full min-h-[46px] rounded-xl bg-[#A60E13] py-3 text-center text-xs font-mono font-bold uppercase tracking-wider text-white shadow-lg shadow-[#A60E13]/30 transition hover:bg-[#BF1218] active:scale-[0.99] disabled:opacity-50 cursor-pointer"
              >
                {isLoading ? "Authenticating Directorate Access..." : "Access Directorate Dashboard →"}
              </button>

              {/* Quick Demo Login Credentials */}
              <div className="mt-6 pt-5 border-t border-[#1F1F24]">
                <p className="text-[11px] font-mono text-[#8E8E93] uppercase tracking-wider mb-2.5 text-center">
                  Quick Demo Accounts (Instant Fill)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleQuickFill("dean.cairo@cu.edu.eg")}
                    className="flex flex-col items-start p-2.5 rounded-xl border border-[#1F1F24] bg-[#000000]/60 hover:border-[#A60E13]/60 hover:bg-[#1F1F24]/40 transition text-left cursor-pointer group"
                  >
                    <span className="text-xs font-bold text-white group-hover:text-[#A60E13] transition">
                      🏛️ Cairo University
                    </span>
                    <span className="text-[10px] font-mono text-[#8E8E93]">
                      dean.cairo@cu.edu.eg
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleQuickFill("athletics@aucegypt.edu")}
                    className="flex flex-col items-start p-2.5 rounded-xl border border-[#1F1F24] bg-[#000000]/60 hover:border-[#A60E13]/60 hover:bg-[#1F1F24]/40 transition text-left cursor-pointer group"
                  >
                    <span className="text-xs font-bold text-white group-hover:text-[#A60E13] transition">
                      🦅 AUC Athletics
                    </span>
                    <span className="text-[10px] font-mono text-[#8E8E93]">
                      athletics@aucegypt.edu
                    </span>
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* TAB 2: REGISTER (SELF SIGN-UP) */}
          {tab === "signup" && (
            <form onSubmit={handleRegisterSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-mono text-[#8E8E93] uppercase tracking-wider mb-1.5">
                  Official Full Name
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Dr. Sherif Soliman"
                  required
                  className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white placeholder-[#8E8E93]/50 focus:border-[#A60E13] focus:outline-none focus:ring-1 focus:ring-[#A60E13] transition font-sans"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-mono text-[#8E8E93] uppercase tracking-wider">
                    Institutional Staff Email
                  </label>
                  {isCheckingEmail ? (
                    <span className="font-mono text-[10px] text-[#8E8E93] flex items-center gap-1">
                      <span className="inline-block h-2 w-2 animate-spin rounded-full border border-[#A60E13] border-t-transparent" />
                      Checking...
                    </span>
                  ) : isEmailTaken ? (
                    <span className="font-mono text-[10px] text-red-400 font-semibold">
                      Already registered
                    </span>
                  ) : registerEmail.includes("@") && registerEmail.length >= 6 ? (
                    <span className="font-mono text-[10px] text-volt">
                      ✓ Available
                    </span>
                  ) : null}
                </div>
                <input
                  type="email"
                  value={registerEmail}
                  onChange={(e) => {
                    setRegisterEmail(e.target.value)
                    if (errorMessage) setErrorMessage(null)
                  }}
                  placeholder="sports.affairs@cu.edu.eg"
                  required
                  className={`w-full rounded-xl border bg-[#000000] px-4 py-3 text-sm text-white placeholder-[#8E8E93]/50 focus:outline-none transition font-sans ${
                    isEmailTaken
                      ? "border-red-500 focus:border-red-500 focus:ring-1 focus:ring-red-500"
                      : "border-[#1F1F24] focus:border-[#A60E13] focus:ring-1 focus:ring-[#A60E13]"
                  }`}
                />
                {emailCheckMessage ? (
                  <div className="mt-1 flex items-center justify-between text-xs text-red-400 font-medium">
                    <span>{emailCheckMessage}</span>
                    <button
                      type="button"
                      onClick={() => setTab("signin")}
                      className="font-bold underline decoration-red-400 hover:text-white cursor-pointer ml-2 shrink-0 font-mono text-[11px]"
                    >
                      Sign In
                    </button>
                  </div>
                ) : (
                  <p className="mt-1 text-[10px] text-[#8E8E93] font-mono">
                    Official university or collegiate sports council email address.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-mono text-[#8E8E93] uppercase tracking-wider mb-1.5">
                    Password
                  </label>
                  <input
                    type="password"
                    value={registerPassword}
                    onChange={(e) => setRegisterPassword(e.target.value)}
                    placeholder="Min. 8 chars"
                    required
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white placeholder-[#8E8E93]/50 focus:border-[#A60E13] focus:outline-none focus:ring-1 focus:ring-[#A60E13] transition font-sans"
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono text-[#8E8E93] uppercase tracking-wider mb-1.5">
                    Confirm Password
                  </label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat password"
                    required
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white placeholder-[#8E8E93]/50 focus:border-[#A60E13] focus:outline-none focus:ring-1 focus:ring-[#A60E13] transition font-sans"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-[#1F1F24] bg-[#000000]/60 p-3 text-xs text-[#8E8E93] flex items-start gap-2">
                <span className="text-amber-500 font-bold shrink-0">ℹ️</span>
                <span>
                  After creating your staff account, you will immediately proceed to the institutional verification step to bind your profile to your university.
                </span>
              </div>

              <button
                type="submit"
                disabled={isLoading || isEmailTaken}
                className="w-full min-h-[46px] rounded-xl bg-[#A60E13] py-3 text-center text-xs font-mono font-bold uppercase tracking-wider text-white shadow-lg shadow-[#A60E13]/30 transition hover:bg-[#BF1218] active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {isLoading ? "Creating Staff Account..." : "Create Account & Proceed to Onboarding →"}
              </button>
            </form>
          )}
        </div>

        {/* Footer info badge */}
        <div className="mt-6 text-center text-xs text-[#8E8E93]/80 font-mono">
          <span>Egyptian Universities Sports Federation (EUSF)</span>
          <span className="mx-2">·</span>
          <span>Security Clearance Level 2</span>
        </div>
      </div>
    </div>
  )
}
