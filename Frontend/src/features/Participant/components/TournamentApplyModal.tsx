import { useState, useEffect } from "react"
import type { ParticipantTeam, TeamTournamentApplication } from "../../../types/participant"
import type { OpenTournamentItem } from "../../../types/api"

interface TournamentApplyModalProps {
  isOpen: boolean
  onClose: () => void
  team: ParticipantTeam
  tournaments?: OpenTournamentItem[]
  onApplyTournament: (application: TeamTournamentApplication) => void
  onApplyTournamentPayload?: (tournamentId: string, teamId: string) => Promise<boolean>
}

const FALLBACK_DB_TOURNAMENTS: OpenTournamentItem[] = [
  {
    id: "c1f7a049-9231-4821-b1e9-918237461920",
    title: "[TEST] Upcoming Universities Padel Masters 2026",
    sport: "Padel",
    dates: "2026-11-05 - 2026-11-08",
    venue: "[TEST] New Cairo Athletic Club",
    entryFee: "EGP 1,000 / Team",
    minTeamSize: 2,
    status: "UPCOMING",
  },
]

export default function TournamentApplyModal({
  isOpen,
  onClose,
  team,
  tournaments,
  onApplyTournament,
  onApplyTournamentPayload,
}: TournamentApplyModalProps) {
  // Only UPCOMING tournaments are open for new team registration
  const rawTournaments =
    tournaments && tournaments.length > 0 ? tournaments : FALLBACK_DB_TOURNAMENTS
  const availableTournaments = rawTournaments.filter(
    (t) => (t.status || "UPCOMING").toUpperCase() === "UPCOMING"
  )

  const matchingTourney =
    availableTournaments.find(
      (t) => t.sport.toLowerCase() === team.sport.toLowerCase()
    ) || availableTournaments[0]

  const [selectedTournamentId, setSelectedTournamentId] = useState<string>(
    matchingTourney?.id || ""
  )
  const [confirmedByCaptain, setConfirmedByCaptain] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState("")

  useEffect(() => {
    if (isOpen) {
      const match =
        availableTournaments.find(
          (t) => t.sport.toLowerCase() === team.sport.toLowerCase()
        ) || availableTournaments[0]
      setSelectedTournamentId(match?.id || "")
      setConfirmedByCaptain(false)
      setIsSubmitting(false)
      setErrorMsg("")
    }
  }, [isOpen, team.id, team.sport])

  if (!isOpen) return null

  const selectedTourney =
    availableTournaments.find((t) => t.id === selectedTournamentId) ||
    availableTournaments[0]

  // Single Eligibility Check: Team Members Number
  const totalRoster = team.roster.length
  const minRequired = selectedTourney?.minTeamSize ?? 1
  const meetsMinRoster = totalRoster >= minRequired
  const isEligibleToApply = meetsMinRoster && confirmedByCaptain

  const alreadyApplied = team.appliedTournaments.some(
    (app) => app.tournamentId === selectedTourney?.id
  )

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!isEligibleToApply || alreadyApplied || isSubmitting || !selectedTourney) return

    setErrorMsg("")
    setIsSubmitting(true)

    if (onApplyTournamentPayload) {
      try {
        const success = await onApplyTournamentPayload(selectedTourney.id, team.id)
        if (success) {
          setIsSubmitting(false)
          onClose()
          return
        }
      } catch (err: any) {
        setIsSubmitting(false)
        setErrorMsg(err?.message || "Failed to submit tournament application.")
        return
      }
    }

    onApplyTournament({
      tournamentId: selectedTourney.id,
      tournamentTitle: selectedTourney.title,
      appliedAt: new Date().toISOString().split("T")[0],
      status: "applied",
      seedGroup: "Group Stage Qualification",
    })
    setIsSubmitting(false)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-4 backdrop-blur-md">
      <div className="relative max-h-[94vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-5 sm:p-7 shadow-2xl text-white no-scrollbar">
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
            Collegiate League Application
          </span>
          <h2 className="mt-1 font-sans font-bold text-xl sm:text-2xl text-white">
            Apply Team to Tournament
          </h2>
          <p className="mt-1 text-xs text-[#8E8E93]">
            Applying registers <strong className="text-white">{team.name}</strong> ({team.sport}) for official bracket seeding in upcoming collegiate championships.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          {errorMsg && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-3 text-xs font-mono text-rose-300">
              ✕ {errorMsg}
            </div>
          )}

          {/* Tournament Selector */}
          <div>
            <label className="block font-mono text-xs text-[#8E8E93] uppercase mb-1.5">
              Select Upcoming Collegiate Tournament
            </label>
            {availableTournaments.length === 0 ? (
              <div className="rounded-2xl border border-[#1F1F24] bg-[#000000] p-6 text-center">
                <p className="font-mono text-xs text-[#8E8E93]">
                  No upcoming tournaments currently accepting applications for {team.sport}.
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {availableTournaments.map((t) => {
                  const isSelected = t.id === selectedTournamentId
                  const isAlreadyIn = team.appliedTournaments.some((a) => a.tournamentId === t.id)
                  return (
                    <div
                      key={t.id}
                      onClick={() => setSelectedTournamentId(t.id)}
                      className={`flex items-start justify-between p-3.5 rounded-2xl border transition cursor-pointer ${
                        isSelected
                          ? "border-[#A60E13] bg-[#A60E13]/10"
                          : "border-[#1F1F24] bg-[#000000] hover:border-white/20"
                      }`}
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-sans font-bold text-sm text-white">
                            {t.title}
                          </span>
                          <span className="font-mono text-[10px] text-[#A60E13] uppercase font-bold border border-[#A60E13]/30 px-1.5 py-0.5 rounded">
                            {t.sport}
                          </span>
                          <span className="font-mono text-[9px] font-bold text-sky-400 bg-sky-500/10 border border-sky-500/30 px-1.5 py-0.5 rounded uppercase">
                            Upcoming
                          </span>
                          {isAlreadyIn && (
                            <span className="font-mono text-[9px] font-bold text-emerald-400 bg-emerald-500/20 px-2 py-0.5 rounded">
                              Application Active
                            </span>
                          )}
                        </div>
                        <p className="font-mono text-[11px] text-[#8E8E93] mt-1">
                          📅 {t.dates} · 📍 {t.venue}
                        </p>
                        <p className="font-mono text-[10px] text-white/70 mt-1">
                          Entry Fee: {t.entryFee} · Squad: Min {t.minTeamSize} {t.minTeamSize === 1 ? "Player" : "Players"}
                        </p>
                      </div>

                      <span
                        className={`h-5 w-5 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 ${
                          isSelected
                            ? "border-[#A60E13] bg-[#A60E13]"
                            : "border-[#1F1F24] bg-transparent"
                        }`}
                      >
                        {isSelected && <span className="h-2 w-2 rounded-full bg-white" />}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Team Eligibility Checklist - ONLY ONE METRIC: Team Members Number */}
          <div className="rounded-2xl border border-[#1F1F24] bg-[#000000] p-4 text-xs font-mono">
            <h4 className="font-bold text-white uppercase text-[11px] border-b border-[#1F1F24] pb-2 mb-3">
              Team Eligibility Status
            </h4>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span>Team Members Count (Min {minRequired} {minRequired === 1 ? "Player" : "Players"} Required):</span>
                <span className={meetsMinRoster ? "text-emerald-400 font-bold" : "text-[#A60E13] font-bold"}>
                  {meetsMinRoster ? `✓ ${totalRoster} / ${minRequired} Registered` : `⚠️ ${totalRoster} / ${minRequired} Registered`}
                </span>
              </div>
            </div>
          </div>

          {/* Captain Confirmation */}
          <div
            id="captain-certify-container"
            onClick={() => setConfirmedByCaptain((prev) => !prev)}
            className="flex items-start gap-2.5 cursor-pointer text-xs text-white/90 p-2.5 rounded-xl border border-transparent hover:border-[#1F1F24] hover:bg-white/5 transition select-none"
          >
            <input
              id="captain-certify-checkbox"
              type="checkbox"
              checked={confirmedByCaptain}
              onChange={(e) => {
                e.stopPropagation()
                setConfirmedByCaptain(e.target.checked)
              }}
              className="mt-0.5 h-4 w-4 rounded border-[#1F1F24] bg-black text-[#A60E13] accent-[#A60E13] focus:ring-[#A60E13] cursor-pointer shrink-0"
            />
            <span className="cursor-pointer">
              I certify as Team Captain that all team players are actively enrolled collegiate students representing {team.university}.
            </span>
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-2">
            <button
              id="submit-tournament-app-btn"
              type="submit"
              disabled={!isEligibleToApply || alreadyApplied || isSubmitting}
              className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#A60E13] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#BF1218] active:scale-95 shadow-md shadow-[#A60E13]/30 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting
                ? "Submitting..."
                : alreadyApplied
                ? "Already Registered"
                : "Submit Tournament Application"}
            </button>
            <button
              id="cancel-tournament-app-btn"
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
