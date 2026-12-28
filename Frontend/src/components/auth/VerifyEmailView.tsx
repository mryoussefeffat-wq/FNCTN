import { useEffect, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import Logo from "../Logo"
import { verifyEmail } from "../../services/authService"
import { useAuth } from "../../context/AuthContext"
import { getDefaultHomeForUser } from "../../config/portals"
import type { ApiProblemDetails } from "../../types/api"

export default function VerifyEmailView() {
  const [searchParams] = useSearchParams()
  const token = (searchParams.get("token") || "").trim()
  const { user, refreshUser } = useAuth()

  const [state, setState] = useState<"verifying" | "success" | "error">("verifying")
  const [message, setMessage] = useState("Verifying your email address...")

  useEffect(() => {
    let active = true
    if (!token) {
      setState("error")
      setMessage("Missing verification token.")
      return
    }

    verifyEmail({ token })
      .then(async (res) => {
        if (!active) return
        setState("success")
        setMessage(res.message || "Email address verified successfully.")
        await refreshUser()
      })
      .catch((err: unknown) => {
        if (!active) return
        const problem = err as ApiProblemDetails
        setState("error")
        setMessage(problem?.detail || "Verification link is invalid or has expired.")
      })

    return () => {
      active = false
    }
  }, [token, refreshUser])

  const destination = user ? getDefaultHomeForUser(user) : "/login/athlete"

  return (
    <main className="flex min-h-[100dvh] w-full flex-col items-center justify-center bg-[#000000] px-4 py-10 text-white">
      <div className="w-full max-w-md rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-7 text-center shadow-2xl space-y-5">
        <div className="flex justify-center">
          <Logo size="text-2xl sm:text-3xl" />
        </div>

        {state === "verifying" ? (
          <div className="py-6 space-y-3">
            <span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-[#A60E13] border-t-transparent" />
            <p className="font-mono text-xs text-[#8E8E93]">{message}</p>
          </div>
        ) : state === "success" ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-4 text-xs text-emerald-300">
              ✓ {message}
            </div>
            <Link
              to={destination}
              className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#A60E13] px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-white hover:bg-[#BF1218]"
            >
              Continue to FNCTN
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#A60E13]/60 bg-[#A60E13]/15 p-4 font-mono text-xs text-[#FF6B70]">
              ⚠️ {message}
            </div>
            <Link
              to="/"
              className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#1F1F24] bg-[#000000] px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-white"
            >
              Return to Home
            </Link>
          </div>
        )}
      </div>
    </main>
  )
}
