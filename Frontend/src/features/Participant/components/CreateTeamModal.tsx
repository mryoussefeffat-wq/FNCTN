import { useState, useEffect } from "react"
import type { ParticipantTeam } from "../../../types/participant"
import { STANDARD_ATHLETE_AVATAR, STANDARD_TEAM_LOGO } from "../../../utils/constants"

interface CreateTeamModalProps {
  isOpen: boolean
  onClose: () => void
  userUniversity: string
  userName: string
  userId: string
  athleteVerificationStatus?: "verified" | "under_review" | "action_required" | "not_uploaded"
  onCreateTeam: (team: ParticipantTeam) => void
  onCreateTeamPayload?: (payload: {
    name: string
    sport: string
    university: string
    color?: string
    logoUrl?: string
  }) => Promise<ParticipantTeam | null>
}

const SPORTS = [
  "Football",
  "Basketball",
  "Padel",
  "Volleyball",
  "Handball",
  "Tennis",
  "Squash",
]

export default function CreateTeamModal({
  isOpen,
  onClose,
  userUniversity,
  userName,
  userId,
  athleteVerificationStatus,
  onCreateTeam,
  onCreateTeamPayload,
}: CreateTeamModalProps) {
  const [teamName, setTeamName] = useState("")
  const [sport, setSport] = useState("Football")
  const [errorMsg, setErrorMsg] = useState("")
  const [submitting, setSubmitting] = useState(false)

  // Reset form when modal opens or closes
  useEffect(() => {
    if (!isOpen) {
      setTeamName("")
      setSport("Football")
      setErrorMsg("")
      setSubmitting(false)
    }
  }, [isOpen])

  if (!isOpen) return null

  function generateTeamCode(uni: string): string {
    const prefix = uni
      .split(" ")
      .map((w) => w[0])
      .join("")
      .slice(0, 3)
      .toUpperCase()
    const num = Math.floor(100 + Math.random() * 900)
    return `${prefix || "EGY"}-${num}`
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const cleanName = teamName.trim()
    if (!cleanName) {
      setErrorMsg("Please enter a valid team name.")
      return
    }
    setErrorMsg("")
    setSubmitting(true)

    if (onCreateTeamPayload) {
      try {
        const team = await onCreateTeamPayload({
          name: cleanName,
          sport,
          university: userUniversity,
          color: "#A60E13",
          logoUrl: STANDARD_TEAM_LOGO,
        })
        if (team) {
          setSubmitting(false)
          onClose()
          return
        } else {
          setSubmitting(false)
          setErrorMsg("A team with this name already exists or could not be established.")
          return
        }
      } catch (err: any) {
        setSubmitting(false)
        const msg =
          err?.detail ||
          err?.response?.data?.detail ||
          err?.message ||
          `A team named "${cleanName}" already exists. Please choose a different name.`
        setErrorMsg(msg)
        return
      }
    }

    // Fallback only if no onCreateTeamPayload prop is provided (e.g. isolated test)
    const fallbackVerification = athleteVerificationStatus || "not_uploaded"
    const newTeam: ParticipantTeam = {
      id: `team-${Date.now()}`,
      name: cleanName,
      code: generateTeamCode(userUniversity),
      sport,
      university: userUniversity,
      logoUrl: STANDARD_TEAM_LOGO,
      color: "#A60E13",
      captainId: userId,
      captainName: userName,
      createdAt: new Date().toISOString().split("T")[0],
      record: { wins: 0, losses: 0, draws: 0 },
      appliedTournaments: [],
      roster: [
        {
          id: userId,
          name: userName,
          role: "Captain",
          jerseyNumber: 9,
          position: "Captain / Forward",
          university: userUniversity,
          avatarUrl: STANDARD_ATHLETE_AVATAR,
          verificationStatus: fallbackVerification,
        },
      ],
    }

    onCreateTeam(newTeam)
    setSubmitting(false)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-4 backdrop-blur-md">
      <div className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-5 sm:p-7 shadow-2xl text-white no-scrollbar">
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
            Campus Roster Registration
          </span>
          <h2 className="mt-1 font-sans font-bold text-xl sm:text-2xl text-white">
            Create Team
          </h2>
          <p className="mt-1 text-xs text-[#8E8E93]">
            Establish a collegiate team under <strong>{userUniversity}</strong>.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {/* Error Message Alert */}
          {errorMsg && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-3.5 text-xs font-mono text-rose-300 animate-in fade-in flex items-start gap-2.5">
              <span className="text-rose-400 font-bold shrink-0">✕</span>
              <p className="leading-relaxed">{errorMsg}</p>
            </div>
          )}

          {/* Team Name */}
          <div>
            <label className="block font-mono text-xs text-[#8E8E93] uppercase mb-1.5">
              Team Name *
            </label>
            <input
              id="create-team-name-input"
              type="text"
              required
              value={teamName}
              onChange={(e) => {
                setTeamName(e.target.value)
                setErrorMsg("")
              }}
              placeholder="e.g. Cairo Wolves FC / AUC Titans"
              className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white placeholder-[#8E8E93]/60 focus:border-[#A60E13] focus:outline-none transition"
            />
          </div>

          {/* University & Sport */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-mono text-xs text-[#8E8E93] uppercase mb-1.5">
                Sport *
              </label>
              <select
                id="create-team-sport-select"
                value={sport}
                onChange={(e) => setSport(e.target.value)}
                className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white focus:border-[#A60E13] focus:outline-none transition cursor-pointer"
              >
                {SPORTS.map((s) => (
                  <option key={s} value={s} className="bg-[#000000] text-white">
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-mono text-xs text-[#8E8E93] uppercase mb-1.5">
                University *
              </label>
              <input
                type="text"
                disabled
                value={userUniversity}
                className="w-full rounded-xl border border-[#1F1F24] bg-[#1C1C1E] px-4 py-3 text-sm text-[#8E8E93] cursor-not-allowed"
              />
            </div>
          </div>

          <div className="rounded-xl border border-[#1F1F24] bg-[#000000] p-3 text-xs font-mono text-[#8E8E93]">
            <p className="text-white font-bold mb-0.5">Captain Status &amp; 6-Character Code</p>
            <p>You will be designated as <strong>Captain</strong> and receive a unique invite code to share with teammates.</p>
          </div>

          <div className="flex gap-3 pt-2">
            <button
              id="create-team-submit-btn"
              type="submit"
              disabled={submitting || !teamName.trim()}
              className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#A60E13] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#BF1218] active:scale-95 shadow-md shadow-[#A60E13]/30 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? "Establishing Team..." : "Establish Team"}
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
      </div>
    </div>
  )
}
