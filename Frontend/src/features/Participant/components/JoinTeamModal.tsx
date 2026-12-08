import { useState, useEffect } from "react"
import type { ParticipantTeam } from "../../../types/participant"
import type { TeamPreview } from "../../../types/api"
import { fetchTeamPreview } from "../../../services/teamService"
import { STANDARD_ATHLETE_AVATAR, STANDARD_TEAM_LOGO } from "../../../utils/constants"

interface JoinTeamModalProps {
  isOpen: boolean
  onClose: () => void
  userUniversity: string
  userName: string
  userId: string
  athleteVerificationStatus?: "verified" | "under_review" | "action_required" | "not_uploaded"
  onJoinTeam: (team: ParticipantTeam) => void
  onJoinTeamCode?: (code: string) => Promise<ParticipantTeam | null>
}

function isMatchingUniversity(userUni?: string, teamUni?: string): boolean {
  if (!userUni || !teamUni) return true
  const u = userUni.replace(/\[TEST\]/gi, "").trim().toLowerCase()
  const t = teamUni.replace(/\[TEST\]/gi, "").trim().toLowerCase()
  return u === t || u.includes(t) || t.includes(u)
}

export default function JoinTeamModal({
  isOpen,
  onClose,
  userUniversity,
  userName,
  userId,
  athleteVerificationStatus,
  onJoinTeam,
  onJoinTeamCode,
}: JoinTeamModalProps) {
  const [activeTab, setActiveTab] = useState<"code" | "qr">("code")
  const [code, setCode] = useState("")
  const [previewTeam, setPreviewTeam] = useState<TeamPreview | null>(null)
  const [isCheckingCode, setIsCheckingCode] = useState(false)
  const [notFoundCode, setNotFoundCode] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState("")
  const [scanning, setScanning] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const cleanCode = code.replace(/[- ]/g, "").toUpperCase()
  const isUniversityMismatch =
    !!previewTeam && !isMatchingUniversity(userUniversity, previewTeam.university)

  // Reset state when modal is opened/closed
  useEffect(() => {
    if (!isOpen) {
      setCode("")
      setPreviewTeam(null)
      setIsCheckingCode(false)
      setNotFoundCode(null)
      setErrorMsg("")
      setSubmitting(false)
    }
  }, [isOpen])

  // Live debounced preview of the team code - strictly when exactly 6 characters
  useEffect(() => {
    if (cleanCode.length !== 6) {
      setPreviewTeam(null)
      setIsCheckingCode(false)
      setNotFoundCode(null)
      return
    }

    let isMounted = true
    setIsCheckingCode(true)
    setNotFoundCode(null)

    const timer = setTimeout(async () => {
      try {
        const team = await fetchTeamPreview(cleanCode)
        if (!isMounted) return
        if (team) {
          setPreviewTeam(team)
          setNotFoundCode(null)
        } else {
          setPreviewTeam(null)
          setNotFoundCode(cleanCode)
        }
      } catch {
        if (!isMounted) return
        setPreviewTeam(null)
        setNotFoundCode(cleanCode)
      } finally {
        if (isMounted) {
          setIsCheckingCode(false)
        }
      }
    }, 350)

    return () => {
      isMounted = false
      clearTimeout(timer)
    }
  }, [cleanCode])

  if (!isOpen) return null

  function handleSimulateScan(scannedCode: string) {
    setScanning(true)
    setTimeout(() => {
      setScanning(false)
      setCode(scannedCode)
      setActiveTab("code")
    }, 800)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (cleanCode.length !== 6) {
      setErrorMsg("Please enter a valid 6-character team invite code (e.g. BCD123).")
      return
    }
    if (previewTeam && isUniversityMismatch) {
      setErrorMsg(
        `University restriction: You are registered at ${userUniversity}, but ${previewTeam.name} represents ${previewTeam.university}. Athletes may only join teams from their enrolled university.`
      )
      return
    }
    setErrorMsg("")
    setSubmitting(true)

    if (onJoinTeamCode) {
      try {
        const team = await onJoinTeamCode(cleanCode)
        if (team) {
          setSubmitting(false)
          onClose()
          return
        } else {
          setSubmitting(false)
          setErrorMsg("Team code not found or you are already a member of this team.")
          return
        }
      } catch (err: any) {
        setSubmitting(false)
        const msg =
          err?.response?.data?.detail ||
          err?.message ||
          "Team code not found. Please verify the code and try again."
        setErrorMsg(msg)
        return
      }
    }

    // Fallback only if no onJoinTeamCode prop and previewTeam was resolved
    if (!previewTeam) {
      setSubmitting(false)
      setErrorMsg("Please enter a valid team invite code.")
      return
    }

    const fallbackVerification = athleteVerificationStatus || "not_uploaded"
    const joinedTeam: ParticipantTeam = {
      id: previewTeam.id,
      name: previewTeam.name,
      code: previewTeam.code,
      sport: previewTeam.sport,
      university: previewTeam.university,
      logoUrl: previewTeam.logoUrl || STANDARD_TEAM_LOGO,
      color: previewTeam.color || "#A60E13",
      captainId: "capt-1",
      captainName: previewTeam.captainName || "Team Captain",
      createdAt: new Date().toISOString(),
      record: { wins: 0, losses: 0, draws: 0 },
      appliedTournaments: [],
      roster: [
        {
          id: userId,
          name: userName,
          role: "Player",
          jerseyNumber: 9,
          position: "Forward",
          university: userUniversity,
          avatarUrl: STANDARD_ATHLETE_AVATAR,
          verificationStatus: fallbackVerification,
        },
      ],
    }

    onJoinTeam(joinedTeam)
    setSubmitting(false)
    onClose()
  }


  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-4 backdrop-blur-md">
      <div className="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-5 sm:p-7 shadow-2xl text-white no-scrollbar">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full border border-[#1F1F24] bg-[#000000] text-[#8E8E93] hover:text-white transition cursor-pointer active:scale-95 z-10"
        >
          ✕
        </button>

        <div className="border-b border-[#1F1F24] pb-4">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#A60E13]">
            Team Invitation
          </span>
          <h2 className="mt-1 font-sans font-bold text-xl sm:text-2xl text-white">
            Join Campus Team
          </h2>
          <p className="mt-1 text-xs text-[#8E8E93]">
            Scan your team&apos;s accreditation QR code or enter their 6-character code.
          </p>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="mt-4 grid grid-cols-2 rounded-xl border border-[#1F1F24] bg-[#000000] p-1 font-mono text-xs">
          <button
            type="button"
            onClick={() => setActiveTab("code")}
            className={`flex min-h-[36px] items-center justify-center rounded-lg font-bold transition cursor-pointer ${
              activeTab === "code"
                ? "bg-[#A60E13] text-white shadow-md shadow-[#A60E13]/30"
                : "text-[#8E8E93] hover:text-white"
            }`}
          >
            6-Char Code
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("qr")}
            className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg font-bold transition cursor-pointer ${
              activeTab === "qr"
                ? "bg-[#A60E13] text-white shadow-md shadow-[#A60E13]/30"
                : "text-[#8E8E93] hover:text-white"
            }`}
          >
            <span>📷 QR Scanner</span>
          </button>
        </div>

        {/* ---------------- TAB 1: QR SCANNER TOOL ---------------- */}
        {activeTab === "qr" ? (
          <div className="mt-5 space-y-4 text-center">
            {/* Viewfinder simulation */}
            <div className="relative mx-auto h-48 w-48 overflow-hidden rounded-2xl border-2 border-dashed border-[#A60E13] bg-[#000000] flex flex-col items-center justify-center">
              {/* Corner indicators */}
              <div className="absolute top-2 left-2 h-4 w-4 border-t-2 border-l-2 border-white" />
              <div className="absolute top-2 right-2 h-4 w-4 border-t-2 border-r-2 border-white" />
              <div className="absolute bottom-2 left-2 h-4 w-4 border-b-2 border-l-2 border-white" />
              <div className="absolute bottom-2 right-2 h-4 w-4 border-b-2 border-r-2 border-white" />

              {/* Laser scan animation line */}
              <div className="absolute inset-x-2 h-0.5 bg-[#A60E13] shadow-[0_0_8px_#A60E13] animate-pulse" />

              <span className="text-3xl">📷</span>
              <p className="mt-2 font-mono text-[11px] text-[#8E8E93]">
                {scanning ? "Reading Team QR..." : "Align Team QR Code"}
              </p>
            </div>

            <p className="text-xs text-[#8E8E93]">
              Point your camera at the captain&apos;s team invite QR card on their phone.
            </p>

            {/* Quick Demo Scan Triggers */}
            <div className="pt-2">
              <span className="block font-mono text-[10px] text-[#8E8E93] uppercase mb-2">
                Simulate Camera Scan with Sample Teams:
              </span>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSimulateScan("TST782")}
                  className="rounded-lg border border-[#1F1F24] bg-[#000000] px-3 py-1 font-mono text-xs text-white hover:border-[#A60E13] transition cursor-pointer"
                >
                  Scan Wolves (TST782)
                </button>
                <button
                  type="button"
                  onClick={() => handleSimulateScan("AUCTST")}
                  className="rounded-lg border border-[#1F1F24] bg-[#000000] px-3 py-1 font-mono text-xs text-white hover:border-[#A60E13] transition cursor-pointer"
                >
                  Scan AUC Titans (AUCTST)
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* ---------------- TAB 2: 6-CHAR CODE INPUT ---------------- */
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="block font-mono text-xs text-[#8E8E93] uppercase mb-1.5">
                Type 6-Character Invite Code *
              </label>
              <input
                id="team-invite-code-input"
                type="text"
                required
                maxLength={8}
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.toUpperCase())
                  setErrorMsg("")
                }}
                placeholder="e.g. TST782"
                className="w-full text-center font-mono tracking-widest uppercase text-xl font-bold rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-white placeholder-[#8E8E93]/40 focus:border-[#A60E13] focus:outline-none transition"
              />
            </div>

            {errorMsg && (
              <p className="text-xs text-[#A60E13] font-mono">{errorMsg}</p>
            )}

            {isCheckingCode && (
              <div className="flex items-center gap-2 rounded-xl border border-[#1F1F24] bg-[#000000] p-3 text-xs font-mono text-[#8E8E93]">
                <div className="h-3 w-3 animate-spin rounded-full border-2 border-[#A60E13] border-t-transparent" />
                <span>Checking invite code with university registry...</span>
              </div>
            )}

            {!isCheckingCode && previewTeam && isUniversityMismatch && (
              <div className="rounded-2xl border border-rose-500/40 bg-rose-950/25 p-4 text-xs font-mono animate-in fade-in">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-rose-400 font-bold flex items-center gap-1.5">
                    <span className="inline-block h-2 w-2 rounded-full bg-rose-400" />
                    University Mismatch (Ineligible)
                  </span>
                  <span className="text-[10px] text-rose-300 font-mono px-2 py-0.5 rounded bg-rose-900/50 border border-rose-700/40">
                    {previewTeam.code}
                  </span>
                </div>
                <p className="text-white font-bold font-sans text-base">
                  {previewTeam.name}
                </p>
                <div className="mt-1 space-y-0.5 text-[11px]">
                  <p className="text-[#8E8E93]">
                    Team University: <span className="text-rose-300 font-bold">{previewTeam.university}</span>
                  </p>
                  <p className="text-[#8E8E93]">
                    Your University: <span className="text-emerald-400 font-bold">{userUniversity}</span>
                  </p>
                </div>
                <p className="text-rose-300 text-[10px] mt-2.5 border-t border-rose-800/40 pt-2 leading-relaxed">
                  ⚠️ Collegiate League Rule: You can only join teams representing your enrolled university ({userUniversity}).
                </p>
              </div>
            )}

            {!isCheckingCode && previewTeam && !isUniversityMismatch && (
              <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/20 p-4 text-xs font-mono animate-in fade-in">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-emerald-400 font-bold flex items-center gap-1.5">
                    <span className="inline-block h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                    Team Found &amp; Verified
                  </span>
                  <span className="text-[10px] text-emerald-300 font-mono px-2 py-0.5 rounded bg-emerald-900/50 border border-emerald-700/40">
                    {previewTeam.code}
                  </span>
                </div>
                <p className="text-white font-bold font-sans text-base">
                  {previewTeam.name}
                </p>
                <p className="text-[#8E8E93] text-[11px] mt-0.5">
                  University: <span className="text-white font-medium">{previewTeam.university}</span> · Sport: <span className="text-white font-medium">{previewTeam.sport}</span>
                </p>
                {previewTeam.captainName && (
                  <p className="text-[#8E8E93] text-[11px] mt-0.5">
                    Captain: <span className="text-white font-medium">{previewTeam.captainName}</span>
                    {typeof previewTeam.membersCount === "number" && (
                      <span> · Squad: <span className="text-white font-medium">{previewTeam.membersCount} athletes</span></span>
                    )}
                  </p>
                )}
                <p className="text-emerald-300 text-[10px] mt-2 border-t border-emerald-800/30 pt-2">
                  Joining will add your verified student profile to this team.
                </p>
              </div>
            )}

            {!isCheckingCode && !previewTeam && notFoundCode && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-3 text-xs font-mono text-rose-300">
                No active team found with code &quot;{notFoundCode}&quot;. Please verify the code with your captain.
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <button
                type="submit"
                disabled={cleanCode.length !== 6 || submitting || isCheckingCode || !previewTeam || isUniversityMismatch}
                className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#A60E13] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#BF1218] active:scale-95 shadow-md shadow-[#A60E13]/30 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting
                  ? "Joining Team..."
                  : isCheckingCode
                    ? "Verifying Code..."
                    : isUniversityMismatch
                      ? "Ineligible (Different University)"
                      : previewTeam
                        ? `Join ${previewTeam.name}`
                        : "Confirm Join Team"}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[46px] rounded-xl border border-[#1F1F24] bg-[#000000] px-5 py-2.5 font-mono text-xs text-white hover:border-[#A60E13] transition cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
