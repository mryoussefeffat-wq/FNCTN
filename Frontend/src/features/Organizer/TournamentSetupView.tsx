import { useState, useEffect, useMemo } from "react"
import type {
  BracketMatchNode,
  CommitteeTournament,
  OrganizerFanService,
  OrganizerSponsor,
  TournamentStatus,
} from "../../types/organizer"
import type { TournamentDropdownItem } from "../../services/organizerService"
import { mapInfoToCommitteeTournament } from "../../services/organizerService"
import { useTournamentStudio } from "../../hooks/useOrganizerPortal"
import TournamentBracketBuilder from "./components/TournamentBracketBuilder"
import TournamentOrganizationView from "./components/TournamentOrganizationView"

type StudioSection = "info" | "setup" | "organization"

interface TournamentSetupViewProps {
  selectedTournamentId: string | null
  tournamentsList: TournamentDropdownItem[]
  tournamentsListLoading?: boolean
  onSelectTournament: (id: string) => void
  onTournamentsMutated: (newSelectedId?: string) => Promise<void>
  onBackToDashboard: () => void
}

export default function TournamentSetupView({
  selectedTournamentId,
  tournamentsList,
  tournamentsListLoading = false,
  onSelectTournament,
  onTournamentsMutated,
  onBackToDashboard,
}: TournamentSetupViewProps) {
  const [activeSection, setActiveSection] = useState<StudioSection>("info")
  const [isCreating, setIsCreating] = useState(false)

  // If DB has 0 tournaments after loading, default straight into creation mode
  useEffect(() => {
    if (!tournamentsListLoading && tournamentsList.length === 0) {
      setIsCreating(true)
      setActiveSection("info")
    }
  }, [tournamentsListLoading, tournamentsList.length])

  const studio = useTournamentStudio(selectedTournamentId, activeSection, isCreating)

  // Form state for Tournament Info
  const [title, setTitle] = useState("")
  const [sport, setSport] = useState<CommitteeTournament["sport"]>("Football")
  const [status, setStatus] = useState<TournamentStatus>("upcoming")
  const [league, setLeague] = useState("")
  const [venue, setVenue] = useState("")
  const [pitchName, setPitchName] = useState("")
  const [startDate, setStartDate] = useState("")
  const [endDate, setEndDate] = useState("")
  const [maxTeams, setMaxTeams] = useState(8)
  const [entryFeeEgp, setEntryFeeEgp] = useState(0)
  const [paymentInstructions, setPaymentInstructions] = useState("")
  const [rulesSummary, setRulesSummary] = useState("")
  const [fanServices, setFanServices] = useState<OrganizerFanService[]>([])
  const [newFanServiceText, setNewFanServiceText] = useState("")
  const [sponsors, setSponsors] = useState<OrganizerSponsor[]>([])
  const [newSponsorName, setNewSponsorName] = useState("")
  const [newSponsorTier, setNewSponsorTier] = useState<
    "Title" | "Presenting" | "Official Partner" | "Supporter"
  >("Official Partner")
  const [newSponsorTagline, setNewSponsorTagline] = useState("")

  const [savedSuccess, setSavedSuccess] = useState(false)
  const [showDeleteModal, setShowDeleteModal] = useState(false)

  // Populate form when live tournament info loads
  useEffect(() => {
    if (isCreating || !studio.info) return
    const t = mapInfoToCommitteeTournament(studio.info)
    setTitle(t.title)
    setSport(t.sport)
    setStatus(t.status)
    setLeague(t.universityLeague)
    setVenue(t.venue)
    setPitchName(t.pitchName)
    setStartDate(t.startDate ? t.startDate.slice(0, 10) : "")
    setEndDate(t.endDate ? t.endDate.slice(0, 10) : "")
    setMaxTeams(t.maxTeams)
    setEntryFeeEgp(t.entryFeeEgp)
    setPaymentInstructions(t.paymentInstructions)
    setRulesSummary(t.rules.summary)
    setFanServices(t.fanServices.filter((s) => s.enabled !== false))
    setSponsors(t.sponsors)
  }, [studio.info, isCreating])

  const selectedDropdownItem = useMemo(
    () => tournamentsList.find((t) => t.id === selectedTournamentId) || tournamentsList[0] || null,
    [tournamentsList, selectedTournamentId],
  )

  // Build CommitteeTournament adapter for TournamentBracketBuilder from live bracket API
  const bracketTournamentObj: CommitteeTournament | null = useMemo(() => {
    if (!selectedDropdownItem) return null
    return {
      id: selectedDropdownItem.id,
      title: selectedDropdownItem.title,
      sport: (["Football", "Basketball", "Padel", "Track & Field"].includes(selectedDropdownItem.sport)
        ? selectedDropdownItem.sport
        : "Football") as CommitteeTournament["sport"],
      universityLeague: "",
      status: selectedDropdownItem.status,
      startDate: "",
      endDate: "",
      venue: "",
      pitchName: "",
      maxTeams: selectedDropdownItem.maxTeams,
      enrolledTeamsCount: selectedDropdownItem.enrolledTeamsCount,
      entryFeeEgp: 0,
      paymentInstructions: "",
      rules: {
        matchDurationMinutes: 90,
        extraTimeEnabled: false,
        penaltyShootoutEnabled: false,
        maxSubstitutes: 5,
        summary: "",
      },
      fanServices: [],
      sponsors: [],
      collectedFeesEgp: 0,
      totalExpectedFeesEgp: 0,
      pendingVerificationsCount: 0,
      bracketSize: studio.bracket?.bracketSize ?? selectedDropdownItem.bracketSize,
      assignedTeams: studio.bracket?.assignedTeams ?? [],
      bracketMatches: (studio.bracket?.bracketMatches ?? []).map((m) => ({
        id: m.id || `m-${m.matchNumber}`,
        matchNumber: m.matchNumber,
        label: m.label,
        teamAId: m.teamAId,
        teamBId: m.teamBId,
      })),
    }
  }, [selectedDropdownItem, studio.bracket])

  function handleStartCreateNew() {
    setIsCreating(true)
    setActiveSection("info")
    studio.clearMutationError()
    setTitle("")
    setSport("Football")
    setStatus("upcoming")
    setLeague("")
    setVenue("")
    setPitchName("")
    setStartDate("")
    setEndDate("")
    setMaxTeams(8)
    setEntryFeeEgp(2500)
    setPaymentInstructions("")
    setRulesSummary("")
    setFanServices([])
    setNewFanServiceText("")
    setSponsors([])
    setNewSponsorName("")
    setNewSponsorTagline("")
    setSavedSuccess(false)
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  function handleCancelCreate() {
    if (tournamentsList.length === 0) {
      onBackToDashboard()
      return
    }
    setIsCreating(false)
    studio.clearMutationError()
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  function handleAddFanService() {
    if (!newFanServiceText.trim()) return
    setFanServices((prev) => [
      ...prev,
      {
        id: `fs-${Date.now()}`,
        icon: "",
        label: newFanServiceText.trim(),
        enabled: true,
      },
    ])
    setNewFanServiceText("")
  }

  function handleRemoveFanService(id: string) {
    setFanServices((prev) => prev.filter((s) => s.id !== id))
  }

  function handleAddSponsor(e: React.FormEvent) {
    e.preventDefault()
    if (!newSponsorName.trim()) return
    setSponsors((prev) => [
      ...prev,
      {
        id: `sp-${Date.now()}`,
        name: newSponsorName.trim(),
        tier: newSponsorTier,
        tagline: newSponsorTagline.trim() || undefined,
        logoUrl: "",
      },
    ])
    setNewSponsorName("")
    setNewSponsorTagline("")
  }

  function handleRemoveSponsor(id: string) {
    setSponsors((prev) => prev.filter((s) => s.id !== id))
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    try {
      if (isCreating) {
        const created = await studio.createTournament({
          title: title.trim(),
          sport,
          universityLeague: league.trim() || "Egyptian Inter-University League",
          status,
          startDate: startDate.trim(),
          endDate: endDate.trim(),
          venue: venue.trim(),
          pitchName: pitchName.trim(),
          maxTeams: Number(maxTeams) || 8,
          entryFeeEgp: Number(entryFeeEgp) || 0,
          paymentInstructions: paymentInstructions.trim(),
          rulesSummary: rulesSummary.trim(),
          bracketSize: Number(maxTeams) <= 4 ? 4 : Number(maxTeams) <= 8 ? 8 : 16,
          fanServices,
          sponsors,
        })
        setIsCreating(false)
        await onTournamentsMutated(created.id)
        setSavedSuccess(true)
        setTimeout(() => setSavedSuccess(false), 3000)
        window.scrollTo({ top: 0, behavior: "smooth" })
        return
      }

      if (!selectedTournamentId) return
      await studio.saveInfo(selectedTournamentId, {
        title: title.trim(),
        sport,
        universityLeague: league.trim(),
        status,
        startDate: startDate.trim(),
        endDate: endDate.trim(),
        venue: venue.trim(),
        pitchName: pitchName.trim(),
        maxTeams: Number(maxTeams) || 8,
        entryFeeEgp: Number(entryFeeEgp) || 0,
        paymentInstructions: paymentInstructions.trim(),
        rulesSummary: rulesSummary.trim(),
        fanServices,
        sponsors,
      })
      await onTournamentsMutated()
      setSavedSuccess(true)
      setTimeout(() => setSavedSuccess(false), 3000)
    } catch {
      // Error surfaced via studio.mutationError
    }
  }

  async function handleConfirmDelete() {
    if (!selectedTournamentId) return
    try {
      await studio.deleteTournament(selectedTournamentId)
      setShowDeleteModal(false)
      await onTournamentsMutated()
      onBackToDashboard()
    } catch {
      setShowDeleteModal(false)
    }
  }

  async function handleSaveBracketSchema(
    bracketSize: 4 | 8 | 16,
    bracketMatches: BracketMatchNode[],
  ) {
    if (!selectedTournamentId) return
    await studio.saveBracket(selectedTournamentId, bracketSize, bracketMatches)
    await onTournamentsMutated()
  }

  const activeError =
    studio.mutationError ||
    (activeSection === "info"
      ? studio.infoError
      : activeSection === "setup"
        ? studio.bracketError
        : studio.scheduleError)

  return (
    <div className="space-y-6 sm:space-y-7 max-w-7xl mx-auto">
      {/* ---------------- TOP HEADER & TOURNAMENT SELECTOR FILTER ---------------- */}
      <div className="space-y-4 border-b border-[#1F1F24] pb-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <button
              type="button"
              onClick={onBackToDashboard}
              className="flex items-center gap-1.5 font-mono text-xs text-[#8E8E93] hover:text-[#A60E13] transition cursor-pointer mb-1"
            >
              ← Back to Organizers Dashboard
            </button>
            <span className="font-mono text-xs font-bold uppercase tracking-widest text-[#A60E13]">
              Tournaments Studio
            </span>
            <h1 className="mt-1 font-sans font-bold text-2xl sm:text-3xl text-white">
              {isCreating
                ? "Create New Tournament"
                : selectedDropdownItem?.title || "Tournaments Studio"}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-center">
            {savedSuccess && (
              <div className="rounded-xl border border-emerald-500/50 bg-emerald-950/40 px-3.5 py-2 font-mono text-xs text-emerald-400">
                ✓ Saved!
              </div>
            )}

            {isCreating ? (
              <button
                type="button"
                onClick={handleCancelCreate}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#1F1F24] bg-[#1C1C1E] px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider text-[#8E8E93] hover:text-white transition cursor-pointer"
              >
                ✕ Cancel Creation
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStartCreateNew}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#A60E13] px-5 py-2 font-mono text-xs font-bold uppercase tracking-wider text-white hover:bg-[#BF1218] transition cursor-pointer active:scale-95 shadow-md shadow-[#A60E13]/30"
              >
                <span>+ Create New Tournament</span>
              </button>
            )}
          </div>
        </div>

        {/* Error Banner */}
        {activeError && (
          <div className="rounded-xl border border-[#A60E13]/60 bg-[#A60E13]/15 px-4 py-3 font-mono text-xs text-[#FF6B70]">
            ⚠️ {activeError}
          </div>
        )}

        {/* Tournament Filter Bar & Section Switcher */}
        {!isCreating && selectedDropdownItem && (
          <>
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-2xl border border-[#1F1F24] bg-[#0A0A0A] p-3.5 sm:p-4">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 min-w-0">
                <label
                  htmlFor="studio-tournament-select"
                  className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#8E8E93] shrink-0"
                >
                  Select Tournament:
                </label>
                <select
                  id="studio-tournament-select"
                  value={selectedDropdownItem.id}
                  onChange={(e) => onSelectTournament(e.target.value)}
                  className="flex-1 max-w-xl rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2 text-xs sm:text-sm font-sans font-semibold text-white focus:border-[#A60E13] focus:outline-none cursor-pointer"
                >
                  {tournamentsList.map((t) => (
                    <option key={t.id} value={t.id} className="bg-black text-white">
                      {t.title} ({t.sport} · {t.status.toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                <span className="rounded-lg border border-[#1F1F24] bg-[#000000] px-2.5 py-1 text-white">
                  {selectedDropdownItem.sport}
                </span>
                <span
                  className={`rounded-lg border px-2.5 py-1 font-bold uppercase ${
                    selectedDropdownItem.status === "live"
                      ? "border-emerald-500/40 bg-emerald-950/30 text-emerald-400"
                      : selectedDropdownItem.status === "upcoming"
                        ? "border-white/15 bg-[#1C1C1E] text-white"
                        : "border-[#A60E13]/40 bg-[#A60E13]/15 text-[#A60E13]"
                  }`}
                >
                  {selectedDropdownItem.status}
                </span>
                <span className="rounded-lg border border-[#1F1F24] bg-[#000000] px-2.5 py-1 text-[#8E8E93]">
                  {selectedDropdownItem.enrolledTeamsCount} / {selectedDropdownItem.maxTeams} Teams
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setActiveSection("info")}
                className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 font-mono text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                  activeSection === "info"
                    ? "border-[#A60E13] bg-[#A60E13] text-white shadow-md shadow-[#A60E13]/30"
                    : "border-[#1F1F24] bg-[#0A0A0A] text-[#8E8E93] hover:border-white/30 hover:text-white"
                }`}
              >
                <span>📋</span>
                <span>Tournament Info</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSection("setup")}
                className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 font-mono text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                  activeSection === "setup"
                    ? "border-[#A60E13] bg-[#A60E13] text-white shadow-md shadow-[#A60E13]/30"
                    : "border-[#1F1F24] bg-[#0A0A0A] text-[#8E8E93] hover:border-white/30 hover:text-white"
                }`}
              >
                <span>🏆</span>
                <span>Tournament Setup</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSection("organization")}
                className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 font-mono text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                  activeSection === "organization"
                    ? "border-[#A60E13] bg-[#A60E13] text-white shadow-md shadow-[#A60E13]/30"
                    : "border-[#1F1F24] bg-[#0A0A0A] text-[#8E8E93] hover:border-white/30 hover:text-white"
                }`}
              >
                <span>📅</span>
                <span>Tournament Organization</span>
              </button>
            </div>
          </>
        )}

        {isCreating && (
          <div className="rounded-2xl border border-[#A60E13]/50 bg-[#A60E13]/10 p-4 text-xs font-mono text-white">
            Fill in all tournament details below (identity, rules, fees, fan services, and sponsors), then click <strong>Create Tournament</strong>.
          </div>
        )}
      </div>

      {/* ---------------- SECTION B: TOURNAMENT SETUP (DRAG & DROP BRACKET SCHEMA) ---------------- */}
      {!isCreating && activeSection === "setup" && (
        studio.bracketLoading && !studio.bracket ? (
          <div className="rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-12 text-center font-mono text-xs text-[#8E8E93]">
            Loading tournament bracket &amp; enrolled teams...
          </div>
        ) : bracketTournamentObj ? (
          <TournamentBracketBuilder
            tournament={bracketTournamentObj}
            onSaveSchema={(sz, matches) => void handleSaveBracketSchema(sz, matches)}
          />
        ) : null
      )}

      {/* ---------------- SECTION C: TOURNAMENT ORGANIZATION (MATCH SCHEDULE & VENUES) ---------------- */}
      {!isCreating && activeSection === "organization" && selectedTournamentId && (
        <TournamentOrganizationView
          tournamentId={selectedTournamentId}
          defaultVenue={studio.schedule?.defaultVenue || ""}
          matches={studio.schedule?.matches ?? []}
          loading={studio.scheduleLoading}
          isSaving={studio.isSaving}
          error={studio.scheduleError}
          onSaveSchedule={async (payload) => {
            await studio.saveSchedule(selectedTournamentId, payload)
          }}
        />
      )}

      {/* ---------------- SECTION A: TOURNAMENT INFO ---------------- */}
      {(isCreating || activeSection === "info") && (
        !isCreating && studio.infoLoading && !studio.info ? (
          <div className="rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-12 text-center font-mono text-xs text-[#8E8E93]">
            Loading tournament details...
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-8 max-w-4xl">
            {/* 1. BASIC TOURNAMENT CONFIGURATION */}
            <section className="rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-5 sm:p-7 space-y-4 shadow-xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#1F1F24] pb-3">
                <h2 className="font-sans font-bold text-lg text-white">
                  1. General Fixture Identity &amp; Venue
                </h2>

                <div className="flex items-center gap-1.5 rounded-xl border border-[#1F1F24] bg-[#000000] p-1 font-mono text-xs">
                  <span className="text-[10px] text-[#8E8E93] uppercase px-1 hidden sm:inline">Status:</span>
                  <button
                    type="button"
                    onClick={() => setStatus("upcoming")}
                    className={`rounded-lg px-2.5 py-1 transition cursor-pointer text-[11px] ${
                      status === "upcoming"
                        ? "bg-[#1C1C1E] text-white font-bold border border-white/20"
                        : "text-[#8E8E93] hover:text-white"
                    }`}
                  >
                    Upcoming
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatus("live")}
                    className={`flex items-center gap-1 rounded-lg px-2.5 py-1 transition cursor-pointer text-[11px] ${
                      status === "live"
                        ? "bg-emerald-950/80 text-emerald-300 font-bold border border-emerald-500/50"
                        : "text-[#8E8E93] hover:text-white"
                    }`}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span>Live</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatus("completed")}
                    className={`rounded-lg px-2.5 py-1 transition cursor-pointer text-[11px] ${
                      status === "completed"
                        ? "bg-[#A60E13]/20 text-[#A60E13] font-bold border border-[#A60E13]/40"
                        : "text-[#8E8E93] hover:text-white"
                    }`}
                  >
                    Completed
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                    Tournament Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Egyptian Collegiate Football Cup 2026"
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-sm text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                    Sport
                  </label>
                  <select
                    value={sport}
                    onChange={(e) => setSport(e.target.value as CommitteeTournament["sport"])}
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-sm text-white focus:border-[#A60E13] focus:outline-none"
                  >
                    <option value="Football">Football</option>
                    <option value="Basketball">Basketball</option>
                    <option value="Padel">Padel</option>
                    <option value="Track & Field">Track &amp; Field</option>
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                    University League Affiliation
                  </label>
                  <input
                    type="text"
                    value={league}
                    onChange={(e) => setLeague(e.target.value)}
                    placeholder="e.g. National Premier Collegiate League"
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-sm text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                    Max Participating Teams
                  </label>
                  <input
                    type="number"
                    min="2"
                    max="64"
                    value={maxTeams}
                    onChange={(e) => setMaxTeams(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-sm text-white focus:border-[#A60E13] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-sm text-white focus:border-[#A60E13] focus:outline-none [color-scheme:dark]"
                  />
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                    End Date
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-sm text-white focus:border-[#A60E13] focus:outline-none [color-scheme:dark]"
                  />
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                    Host Stadium / Campus Venue *
                  </label>
                  <input
                    type="text"
                    required
                    value={venue}
                    onChange={(e) => setVenue(e.target.value)}
                    placeholder="e.g. Cairo International Stadium"
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-sm text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                    Pitch Name
                  </label>
                  <input
                    type="text"
                    value={pitchName}
                    onChange={(e) => setPitchName(e.target.value)}
                    placeholder="e.g. Pitch 3"
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-sm text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                  />
                </div>
              </div>
            </section>

            {/* 2. MATCH RULES & REGULATIONS */}
            <section className="rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-5 sm:p-7 space-y-4 shadow-xl">
              <h2 className="font-sans font-bold text-lg text-white border-b border-[#1F1F24] pb-3">
                2. Match Rules &amp; Regulations
              </h2>

              <div>
                <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                  Rules Summary (Displayed to Teams &amp; Captains)
                </label>
                <textarea
                  rows={4}
                  value={rulesSummary}
                  onChange={(e) => setRulesSummary(e.target.value)}
                  placeholder="Detail official tournament rules, eligibility requirements, and match regulations..."
                  className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-xs text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                />
              </div>
            </section>

            {/* 3. ENTRY FEES & FINANCIAL INSTRUCTIONS */}
            <section className="rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-5 sm:p-7 space-y-4 shadow-xl">
              <h2 className="font-sans font-bold text-lg text-white border-b border-[#1F1F24] pb-3">
                3. Entry Fees &amp; Payment Desk Settings
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                    Entry Fee per Team (EGP) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    value={entryFeeEgp}
                    onChange={(e) => setEntryFeeEgp(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-sm text-white focus:border-[#A60E13] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                    InstaPay / Bank Deposit Instructions
                  </label>
                  <input
                    type="text"
                    value={paymentInstructions}
                    onChange={(e) => setPaymentInstructions(e.target.value)}
                    placeholder="e.g. InstaPay to fnctn@instapay"
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-sm text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                  />
                </div>
              </div>
            </section>

            {/* 4. FAN SERVICES & PITCH-SIDE AMENITIES (TEXT LIST) */}
            <section className="rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-5 sm:p-7 space-y-4 shadow-xl">
              <h2 className="font-sans font-bold text-lg text-white border-b border-[#1F1F24] pb-3">
                4. Fan Services &amp; Pitch-Side Amenities
              </h2>
              <p className="text-xs text-[#8E8E93]">
                Add spectator services and pitch-side amenities as text entries for this tournament.
              </p>

              <div className="space-y-2.5">
                {fanServices.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#1F1F24] bg-[#000000] p-4 text-center font-mono text-xs text-[#8E8E93]">
                    No fan services added yet.
                  </div>
                ) : (
                  fanServices.map((service) => (
                    <div
                      key={service.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-xs"
                    >
                      <span className="font-sans text-sm text-white">{service.label}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveFanService(service.id)}
                        className="rounded-lg border border-[#1F1F24] bg-[#1C1C1E] px-2.5 py-1 font-mono text-[11px] text-[#8E8E93] hover:text-[#A60E13] transition cursor-pointer shrink-0"
                      >
                        Remove
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="pt-3 border-t border-[#1F1F24]">
                <span className="font-mono text-xs font-bold uppercase text-[#8E8E93] block mb-2">
                  Add Fan Service
                </span>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    placeholder="e.g. Free Stadium Wi-Fi, Campus Food Village, Shuttle Bus..."
                    value={newFanServiceText}
                    onChange={(e) => setNewFanServiceText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault()
                        handleAddFanService()
                      }
                    }}
                    className="flex-1 rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-xs text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddFanService}
                    className="rounded-xl border border-[#1F1F24] bg-[#1C1C1E] px-5 py-2.5 font-mono text-xs font-bold text-white hover:border-[#A60E13] hover:text-[#A60E13] transition cursor-pointer shrink-0"
                  >
                    + Add Service
                  </button>
                </div>
              </div>
            </section>

            {/* 5. SPONSORS MANAGER */}
            <section className="rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-5 sm:p-7 space-y-4 shadow-xl">
              <h2 className="font-sans font-bold text-lg text-white border-b border-[#1F1F24] pb-3">
                5. Corporate Sponsors &amp; Brand Partners
              </h2>

              <div className="space-y-3">
                {sponsors.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#1F1F24] bg-[#000000] p-4 text-center font-mono text-xs text-[#8E8E93]">
                    No sponsors added yet.
                  </div>
                ) : (
                  sponsors.map((sp) => (
                    <div
                      key={sp.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[#1F1F24] bg-[#000000] p-3.5 text-xs"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-white/20 bg-[#1C1C1E] flex items-center justify-center font-mono font-bold text-xs">
                          {sp.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-white">{sp.name}</span>
                            <span className="rounded bg-[#A60E13]/20 border border-[#A60E13]/50 px-1.5 py-0.2 font-mono text-[9px] text-[#A60E13]">
                              {sp.tier}
                            </span>
                          </div>
                          {sp.tagline && (
                            <p className="mt-0.5 font-sans text-xs text-[#8E8E93]">{sp.tagline}</p>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveSponsor(sp.id)}
                        className="rounded-lg border border-[#1F1F24] bg-[#1C1C1E] px-2.5 py-1 font-mono text-[11px] text-[#8E8E93] hover:text-[#A60E13] transition cursor-pointer shrink-0"
                      >
                        Remove
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="pt-3 border-t border-[#1F1F24] space-y-2.5">
                <span className="font-mono text-xs font-bold uppercase text-[#8E8E93] block">
                  Add New Sponsor / Partner
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    placeholder="Partner Name (e.g. Red Bull)"
                    value={newSponsorName}
                    onChange={(e) => setNewSponsorName(e.target.value)}
                    className="rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-xs text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                  />

                  <select
                    value={newSponsorTier}
                    onChange={(e) =>
                      setNewSponsorTier(
                        e.target.value as "Title" | "Presenting" | "Official Partner" | "Supporter",
                      )
                    }
                    className="rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-xs text-white focus:border-[#A60E13] focus:outline-none"
                  >
                    <option value="Title">Title Sponsor</option>
                    <option value="Presenting">Presenting Partner</option>
                    <option value="Official Partner">Official Partner</option>
                    <option value="Supporter">Supporter</option>
                  </select>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    placeholder="Short description of what the sponsor provides (e.g. Official energy drinks & hydration stations)"
                    value={newSponsorTagline}
                    onChange={(e) => setNewSponsorTagline(e.target.value)}
                    className="flex-1 rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-xs text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                  />

                  <button
                    type="button"
                    onClick={handleAddSponsor}
                    className="rounded-xl border border-[#1F1F24] bg-[#1C1C1E] px-5 py-2.5 font-mono text-xs font-bold text-white hover:border-[#A60E13] hover:text-[#A60E13] transition cursor-pointer shrink-0"
                  >
                    + Add Sponsor
                  </button>
                </div>
              </div>
            </section>

            {/* 6. DANGER ZONE */}
            {!isCreating && selectedTournamentId && (
              <section className="rounded-3xl border border-[#A60E13]/30 bg-[#0A0A0A] p-5 sm:p-7 space-y-3">
                <h2 className="font-sans font-bold text-sm text-[#A60E13] uppercase tracking-wider">
                  Danger Zone
                </h2>
                <p className="text-xs text-[#8E8E93]">
                  Permanently remove this tournament fixture, enrolled teams, and scheduled match days.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setShowDeleteModal(true)}
                    className="rounded-xl border border-[#A60E13]/60 bg-[#A60E13]/10 px-4 py-2 font-mono text-xs font-bold text-[#A60E13] hover:bg-[#A60E13] hover:text-white transition cursor-pointer active:scale-95"
                  >
                    🗑️ Delete Tournament Fixture
                  </button>
                </div>
              </section>
            )}

            {/* Save / Create Button */}
            <div className="flex items-center justify-end gap-3 pt-3">
              <button
                type="button"
                onClick={isCreating ? handleCancelCreate : onBackToDashboard}
                className="rounded-xl border border-[#1F1F24] bg-[#1C1C1E] px-5 py-3 font-mono text-xs font-bold uppercase tracking-wider text-[#8E8E93] hover:text-white transition cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={studio.isSaving}
                className="min-h-[48px] rounded-xl bg-[#A60E13] px-8 py-3 font-mono text-xs font-bold uppercase tracking-wider text-white hover:bg-[#BF1218] transition cursor-pointer active:scale-95 shadow-lg shadow-[#A60E13]/30 disabled:opacity-60"
              >
                {studio.isSaving
                  ? "Saving..."
                  : isCreating
                    ? "Create Tournament"
                    : "Save All Tournament Changes"}
              </button>
            </div>
          </form>
        )
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteModal && selectedDropdownItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl border border-[#A60E13]/60 bg-[#0A0A0A] p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#A60E13]/20 text-xl text-[#A60E13]">
                ⚠️
              </span>
              <div>
                <h3 className="font-sans font-bold text-lg text-white">Delete Tournament?</h3>
                <p className="text-xs text-[#8E8E93]">This action cannot be undone.</p>
              </div>
            </div>

            <p className="text-xs text-white/90 leading-relaxed">
              Are you sure you want to remove{" "}
              <span className="font-bold text-white">&quot;{selectedDropdownItem.title}&quot;</span>?
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="rounded-xl border border-[#1F1F24] bg-[#1C1C1E] px-4 py-2 font-mono text-xs text-[#8E8E93] hover:text-white transition cursor-pointer"
              >
                Keep Tournament
              </button>
              <button
                type="button"
                disabled={studio.isSaving}
                onClick={() => void handleConfirmDelete()}
                className="rounded-xl bg-[#A60E13] px-5 py-2 font-mono text-xs font-bold text-white hover:bg-[#BF1218] transition cursor-pointer active:scale-95 shadow-md shadow-[#A60E13]/40 disabled:opacity-60"
              >
                {studio.isSaving ? "Deleting..." : "Yes, Delete Fixture"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
