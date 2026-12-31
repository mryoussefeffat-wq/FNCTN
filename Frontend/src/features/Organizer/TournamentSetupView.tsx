import { useState, useEffect, useMemo } from "react"
import type {
  BracketMatchNode,
  CommitteeTournament,
  OrganizerFanService,
  OrganizerFanTicketTier,
  OrganizerSponsor,
  TicketTierStatus,
  TournamentStatus,
} from "../../types/organizer"
import type { TournamentDropdownItem } from "../../services/organizerService"
import { mapInfoToCommitteeTournament } from "../../services/organizerService"
import { useTournamentStudio } from "../../hooks/useOrganizerPortal"
import { POPULAR_SPORTS } from "../../utils/constants"
import { getTournamentFallbackImage } from "../../data/staticAssets"
import TournamentBracketBuilder from "./components/TournamentBracketBuilder"
import TournamentOrganizationView from "./components/TournamentOrganizationView"
import GroupsAndStandingsManager from "./components/GroupsAndStandingsManager"

type StudioSection = "info" | "groups" | "setup" | "organization"

interface TournamentSetupViewProps {
  selectedTournamentId: string | null
  tournamentsList: TournamentDropdownItem[]
  tournamentsListLoading?: boolean
  canDelete?: boolean
  onSelectTournament: (id: string) => void
  onTournamentsMutated: (newSelectedId?: string) => Promise<void>
  onBackToDashboard: () => void
  onOpenManageTeams?: () => void
}

export default function TournamentSetupView({
  selectedTournamentId,
  tournamentsList,
  tournamentsListLoading = false,
  canDelete = false,
  onSelectTournament,
  onTournamentsMutated,
  onBackToDashboard,
  onOpenManageTeams,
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
  const [sport, setSport] = useState<string>("Football")
  const [status, setStatus] = useState<TournamentStatus>("upcoming")
  const [league, setLeague] = useState("")
  const [venue, setVenue] = useState("")
  const [pitchName, setPitchName] = useState("")
  const [city, setCity] = useState("")
  const [coverImageUrl, setCoverImageUrl] = useState("")
  const [publishImmediately, setPublishImmediately] = useState(false)
  const [startDate, setStartDate] = useState("")
  const [endDate, setEndDate] = useState("")
  const [maxTeams, setMaxTeams] = useState(8)
  const [entryFeeEgp, setEntryFeeEgp] = useState(0)
  const [prizePoolInput, setPrizePoolInput] = useState("")
  const [showPrizePool, setShowPrizePool] = useState(false)
  const [prizeValidationError, setPrizeValidationError] = useState<string | null>(null)
  const [showFanTickets, setShowFanTickets] = useState(false)
  const [showTicketCapacity, setShowTicketCapacity] = useState(false)
  const [fanTicketModalities, setFanTicketModalities] = useState("")
  const [fanTickets, setFanTickets] = useState<OrganizerFanTicketTier[]>([])
  const [newTicketTier, setNewTicketTier] = useState("")
  const [newTicketPrice, setNewTicketPrice] = useState("0")
  const [newTicketCapacity, setNewTicketCapacity] = useState("")
  const [newTicketStatus, setNewTicketStatus] = useState<TicketTierStatus>("AVAILABLE")
  const [newTicketDescription, setNewTicketDescription] = useState("")
  const [ticketValidationError, setTicketValidationError] = useState<string | null>(null)
  const [paymentInstructions, setPaymentInstructions] = useState("")
  const [rulesSummary, setRulesSummary] = useState("")
  const [pointsWin, setPointsWin] = useState(3)
  const [pointsDraw, setPointsDraw] = useState(1)
  const [pointsLoss, setPointsLoss] = useState(0)
  const [fanServices, setFanServices] = useState<OrganizerFanService[]>([])
  const [newFanServiceText, setNewFanServiceText] = useState("")
  const [sponsors, setSponsors] = useState<OrganizerSponsor[]>([])
  const [newSponsorName, setNewSponsorName] = useState("")
  const [newSponsorBadge, setNewSponsorBadge] = useState("")
  const [newSponsorTier, setNewSponsorTier] = useState<
    "Title" | "Presenting" | "Official Partner" | "Supporter"
  >("Official Partner")
  const [newSponsorTagline, setNewSponsorTagline] = useState("")

  const [savedSuccess, setSavedSuccess] = useState<string | null>(null)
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
    setCity(t.city || "")
    setCoverImageUrl(t.coverImageUrl || "")
    setStartDate(t.startDate ? t.startDate.slice(0, 10) : "")
    setEndDate(t.endDate ? t.endDate.slice(0, 10) : "")
    setMaxTeams(t.maxTeams)
    setEntryFeeEgp(t.entryFeeEgp)
    setPrizePoolInput(
      t.prizePoolEgp !== null && t.prizePoolEgp !== undefined ? String(t.prizePoolEgp) : "",
    )
    setShowPrizePool(Boolean(t.showPrizePool))
    setPrizeValidationError(null)
    setShowFanTickets(Boolean(t.showFanTickets))
    setShowTicketCapacity(Boolean(t.showTicketCapacity))
    setFanTicketModalities(t.fanTicketModalities || "")
    setFanTickets(
      (t.fanTickets || []).map((tk, idx) => ({
        ...tk,
        clientKey: tk.id || tk.clientKey || `tk-${idx}`,
      })),
    )
    setTicketValidationError(null)
    setPaymentInstructions(t.paymentInstructions)
    setRulesSummary(t.rules.summary)
    setPointsWin(t.pointsWin ?? 3)
    setPointsDraw(t.pointsDraw ?? 1)
    setPointsLoss(t.pointsLoss ?? 0)
    setFanServices(t.fanServices.filter((s) => s.enabled !== false))
    setSponsors(t.sponsors)
  }, [studio.info, isCreating])

  const selectedDropdownItem = useMemo(
    () => tournamentsList.find((t) => t.id === selectedTournamentId) || tournamentsList[0] || null,
    [tournamentsList, selectedTournamentId],
  )

  const currentIsPublished = studio.info?.isPublished ?? selectedDropdownItem?.isPublished ?? false
  const currentIsFeatured = studio.info?.isFeatured ?? selectedDropdownItem?.isFeatured ?? false

  const sportOptions = useMemo(() => {
    if (!sport || POPULAR_SPORTS.includes(sport)) return POPULAR_SPORTS
    return [sport, ...POPULAR_SPORTS]
  }, [sport])

  // Build CommitteeTournament adapter for TournamentBracketBuilder from live bracket API
  const bracketTournamentObj: CommitteeTournament | null = useMemo(() => {
    if (!selectedDropdownItem) return null
    return {
      id: selectedDropdownItem.id,
      title: selectedDropdownItem.title,
      sport: selectedDropdownItem.sport || "Football",
      universityLeague: "",
      status: selectedDropdownItem.status,
      startDate: null,
      endDate: null,
      venue: "",
      pitchName: "",
      isPublished: selectedDropdownItem.isPublished,
      isFeatured: selectedDropdownItem.isFeatured,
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
      includeThirdPlace: Boolean(studio.bracket?.includeThirdPlace),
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

  function flashSuccess(message: string) {
    setSavedSuccess(message)
    setTimeout(() => setSavedSuccess(null), 3000)
  }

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
    setCity("")
    setCoverImageUrl("")
    setPublishImmediately(false)
    setStartDate("")
    setEndDate("")
    setMaxTeams(8)
    setEntryFeeEgp(2500)
    setPrizePoolInput("")
    setShowPrizePool(false)
    setPrizeValidationError(null)
    setShowFanTickets(false)
    setShowTicketCapacity(false)
    setFanTicketModalities("")
    setFanTickets([])
    setNewTicketTier("")
    setNewTicketPrice("0")
    setNewTicketCapacity("")
    setNewTicketStatus("AVAILABLE")
    setNewTicketDescription("")
    setTicketValidationError(null)
    setPaymentInstructions("")
    setRulesSummary("")
    setPointsWin(3)
    setPointsDraw(1)
    setPointsLoss(0)
    setFanServices([])
    setNewFanServiceText("")
    setSponsors([])
    setNewSponsorName("")
    setNewSponsorBadge("")
    setNewSponsorTagline("")
    setSavedSuccess(null)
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
        badge: newSponsorBadge.trim() || null,
        tier: newSponsorTier,
        tagline: newSponsorTagline.trim() || null,
        description: newSponsorTagline.trim() || null,
        logoUrl: "",
      },
    ])
    setNewSponsorName("")
    setNewSponsorBadge("")
    setNewSponsorTagline("")
  }

  function handleRemoveSponsor(id: string) {
    setSponsors((prev) => prev.filter((s) => s.id !== id))
  }

  function handleShowFanTicketsToggle(nextChecked: boolean) {
    setShowFanTickets(nextChecked)
    if (!nextChecked) {
      setTicketValidationError(null)
      return
    }
    const hasTiers = fanTickets.some((t) => t.tier.trim().length > 0)
    const hasModalities = fanTicketModalities.trim().length > 0
    if (!hasTiers && !hasModalities) {
      setTicketValidationError(
        "Add at least one fan ticket tier or entry modality details before showing fan tickets on the website.",
      )
    } else {
      setTicketValidationError(null)
    }
  }

  function handleAddTicketTier() {
    const cleanName = newTicketTier.trim()
    if (!cleanName) {
      setTicketValidationError("Enter a ticket tier name (e.g. General Admission, VIP).")
      return
    }
    const parsedPrice = newTicketPrice.trim() ? Math.max(0, Math.round(Number(newTicketPrice))) : 0
    const parsedCap =
      newTicketCapacity.trim() === ""
        ? null
        : Math.max(0, Math.round(Number(newTicketCapacity)))
    if (!Number.isFinite(parsedPrice) || (parsedCap !== null && !Number.isFinite(parsedCap))) {
      setTicketValidationError("Enter valid non-negative numbers for price and capacity.")
      return
    }

    setFanTickets((prev) => [
      ...prev,
      {
        id: null,
        clientKey: `new-tk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tier: cleanName,
        priceEgp: parsedPrice,
        description: newTicketDescription.trim() || null,
        totalCapacity: parsedCap,
        soldCount: 0,
        status: newTicketStatus,
        sortOrder: prev.length,
      },
    ])
    setNewTicketTier("")
    setNewTicketPrice("0")
    setNewTicketCapacity("")
    setNewTicketStatus("AVAILABLE")
    setNewTicketDescription("")
    setTicketValidationError(null)
  }

  function handleUpdateTicketTier(
    clientKey: string,
    patch: Partial<OrganizerFanTicketTier>,
  ) {
    setFanTickets((prev) =>
      prev.map((tk) => (tk.clientKey === clientKey ? { ...tk, ...patch } : tk)),
    )
    setTicketValidationError(null)
  }

  function handleRemoveTicketTier(clientKey: string) {
    setFanTickets((prev) => {
      const target = prev.find((tk) => tk.clientKey === clientKey)
      if (target && target.soldCount > 0) {
        setTicketValidationError(
          `Cannot delete "${target.tier}" because ${target.soldCount} ticket(s) have already been sold. Mark it as Sold Out instead.`,
        )
        return prev
      }
      return prev.filter((tk) => tk.clientKey !== clientKey)
    })
  }

  function handleMoveTicketTier(index: number, direction: -1 | 1) {
    const targetIdx = index + direction
    if (targetIdx < 0 || targetIdx >= fanTickets.length) return
    setFanTickets((prev) => {
      const next = [...prev]
      const [moved] = next.splice(index, 1)
      next.splice(targetIdx, 0, moved)
      return next.map((tk, idx) => ({ ...tk, sortOrder: idx }))
    })
  }

  async function handleToggleVisibility() {
    if (!selectedTournamentId) return
    try {
      const next = !currentIsPublished
      await studio.setVisibility(selectedTournamentId, next)
      await onTournamentsMutated()
      flashSuccess(next ? "Published to website!" : "Moved to Draft (hidden from website)")
    } catch {
      // Error surfaced via studio.mutationError
    }
  }

  async function handleToggleFeatured() {
    if (!selectedTournamentId) return
    try {
      if (currentIsFeatured) {
        await studio.clearFeatured()
        await onTournamentsMutated()
        flashSuccess("Removed from website hero showcase")
      } else {
        await studio.setFeatured(selectedTournamentId)
        await onTournamentsMutated()
        flashSuccess("Pinned as Featured Website Tournament!")
      }
    } catch {
      // Error surfaced via studio.mutationError
    }
  }

  function parsePrizePoolValue(): number | null {
    const trimmed = prizePoolInput.trim()
    if (!trimmed) return null
    const parsed = Number(trimmed)
    if (!Number.isFinite(parsed) || parsed < 0) return null
    return Math.round(parsed)
  }

  function handlePrizeInputChange(raw: string) {
    setPrizePoolInput(raw)
    const parsed = raw.trim() ? Number(raw.trim()) : null
    if (showPrizePool && parsed !== null && Number.isFinite(parsed) && parsed > 0) {
      setPrizeValidationError(null)
    }
  }

  function handleShowPrizeToggle(nextChecked: boolean) {
    setShowPrizePool(nextChecked)
    if (!nextChecked) {
      setPrizeValidationError(null)
      return
    }
    const parsed = parsePrizePoolValue()
    if (parsed === null || parsed <= 0) {
      setPrizeValidationError(
        "Enter a prize money amount greater than 0 EGP to show it on the public website.",
      )
    } else {
      setPrizeValidationError(null)
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    const parsedPrize = parsePrizePoolValue()
    if (showPrizePool && (parsedPrize === null || parsedPrize <= 0)) {
      setPrizeValidationError(
        "Enter a prize money amount greater than 0 EGP before enabling website visibility.",
      )
      return
    }
    setPrizeValidationError(null)

    for (const tk of fanTickets) {
      if (!tk.tier.trim()) {
        setTicketValidationError("Every fan ticket tier must have a non-empty name.")
        return
      }
      if (tk.priceEgp < 0 || !Number.isFinite(tk.priceEgp)) {
        setTicketValidationError(`Enter a valid non-negative price for "${tk.tier}".`)
        return
      }
      if (tk.totalCapacity !== null && tk.totalCapacity < tk.soldCount) {
        setTicketValidationError(
          `Capacity for "${tk.tier}" cannot be lower than the ${tk.soldCount} already sold ticket(s).`,
        )
        return
      }
    }
    if (
      showFanTickets &&
      fanTickets.length === 0 &&
      fanTicketModalities.trim().length === 0
    ) {
      setTicketValidationError(
        "Add at least one fan ticket tier or entry modality details before showing fan tickets on the website.",
      )
      return
    }
    setTicketValidationError(null)

    const serializedFanTickets = fanTickets.map((tk, idx) => ({
      id: tk.id || null,
      tier: tk.tier.trim(),
      priceEgp: Math.max(0, Math.round(tk.priceEgp)),
      description: tk.description?.trim() || null,
      totalCapacity:
        tk.totalCapacity === null || tk.totalCapacity === undefined
          ? null
          : Math.max(0, Math.round(tk.totalCapacity)),
      status: tk.status,
      sortOrder: idx,
    }))

    try {
      if (isCreating) {
        const created = await studio.createTournament({
          title: title.trim(),
          sport,
          universityLeague: league.trim() || "Egyptian Inter-University League",
          status,
          startDate: startDate.trim() || null,
          endDate: endDate.trim() || null,
          venue: venue.trim(),
          pitchName: pitchName.trim(),
          city: city.trim() || null,
          coverImageUrl: coverImageUrl.trim() || null,
          isPublished: publishImmediately,
          maxTeams: Number(maxTeams) || 8,
          entryFeeEgp: Number(entryFeeEgp) || 0,
          prizePoolEgp: parsedPrize,
          showPrizePool,
          showFanTickets,
          showTicketCapacity,
          fanTicketModalities: fanTicketModalities.trim() || null,
          fanTickets: serializedFanTickets,
          pointsWin: Math.max(0, Math.round(Number(pointsWin) || 0)),
          pointsDraw: Math.max(0, Math.round(Number(pointsDraw) || 0)),
          pointsLoss: Math.max(0, Math.round(Number(pointsLoss) || 0)),
          paymentInstructions: paymentInstructions.trim(),
          rulesSummary: rulesSummary.trim(),
          bracketSize: Number(maxTeams) <= 4 ? 4 : Number(maxTeams) <= 8 ? 8 : 16,
          fanServices,
          sponsors,
        })
        setIsCreating(false)
        await onTournamentsMutated(created.id)
        flashSuccess(
          publishImmediately ? "Tournament created & published!" : "Tournament created as Draft!",
        )
        window.scrollTo({ top: 0, behavior: "smooth" })
        return
      }

      if (!selectedTournamentId) return
      await studio.saveInfo(selectedTournamentId, {
        title: title.trim(),
        sport,
        universityLeague: league.trim(),
        status,
        startDate: startDate.trim() || null,
        endDate: endDate.trim() || null,
        venue: venue.trim(),
        pitchName: pitchName.trim(),
        city: city.trim() || null,
        coverImageUrl: coverImageUrl.trim() || null,
        maxTeams: Number(maxTeams) || 8,
        entryFeeEgp: Number(entryFeeEgp) || 0,
        prizePoolEgp: parsedPrize,
        showPrizePool,
        showFanTickets,
        showTicketCapacity,
        fanTicketModalities: fanTicketModalities.trim() || null,
        fanTickets: serializedFanTickets,
        pointsWin: Math.max(0, Math.round(Number(pointsWin) || 0)),
        pointsDraw: Math.max(0, Math.round(Number(pointsDraw) || 0)),
        pointsLoss: Math.max(0, Math.round(Number(pointsLoss) || 0)),
        paymentInstructions: paymentInstructions.trim(),
        rulesSummary: rulesSummary.trim(),
        fanServices,
        sponsors,
      })
      await onTournamentsMutated()
      flashSuccess("Saved!")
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
    includeThirdPlace: boolean,
  ) {
    if (!selectedTournamentId) return
    await studio.saveBracket(
      selectedTournamentId,
      bracketSize,
      bracketMatches,
      includeThirdPlace,
    )
    await onTournamentsMutated()
  }

  const activeError =
    studio.mutationError ||
    (activeSection === "info"
      ? studio.infoError
      : activeSection === "groups"
        ? studio.groupsError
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
                ✓ {savedSuccess}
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
                      {t.isFeatured ? "★ " : ""}
                      {t.title} ({t.sport} · {t.status.toUpperCase()} · {t.isPublished ? "PUBLISHED" : "DRAFT"})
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
                <span
                  className={`rounded-lg border px-2.5 py-1 font-bold uppercase ${
                    currentIsPublished
                      ? "border-sky-500/40 bg-sky-950/40 text-sky-300"
                      : "border-zinc-700 bg-zinc-900 text-zinc-400"
                  }`}
                >
                  {currentIsPublished ? "🌐 Published" : "🔒 Draft"}
                </span>
                {currentIsFeatured && (
                  <span className="rounded-lg border border-amber-400/50 bg-amber-500/15 px-2.5 py-1 font-bold uppercase text-amber-300">
                    ★ Featured
                  </span>
                )}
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
                onClick={() => setActiveSection("groups")}
                className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 font-mono text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                  activeSection === "groups"
                    ? "border-[#A60E13] bg-[#A60E13] text-white shadow-md shadow-[#A60E13]/30"
                    : "border-[#1F1F24] bg-[#0A0A0A] text-[#8E8E93] hover:border-white/30 hover:text-white"
                }`}
              >
                <span>📊</span>
                <span>Groups &amp; Standings</span>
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
                <span>Knockout Bracket</span>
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

      {/* ---------------- SECTION G: GROUPS & AUTO-CALCULATED STANDINGS ---------------- */}
      {!isCreating && activeSection === "groups" && selectedTournamentId && (
        <GroupsAndStandingsManager
          data={studio.groups ?? null}
          loading={studio.groupsLoading}
          isSaving={studio.isSaving}
          error={studio.mutationError || studio.groupsError}
          onCreateGroup={async (payload) => {
            await studio.createGroup(selectedTournamentId, payload)
          }}
          onUpdateGroup={async (groupId, payload) => {
            await studio.updateGroup(selectedTournamentId, groupId, payload)
          }}
          onDeleteGroup={async (groupId) => {
            await studio.deleteGroup(selectedTournamentId, groupId)
          }}
          onRefresh={studio.refreshGroups}
          onOpenManageTeams={onOpenManageTeams}
        />
      )}

      {/* ---------------- SECTION B: TOURNAMENT SETUP (DRAG & DROP BRACKET SCHEMA) ---------------- */}
      {!isCreating && activeSection === "setup" && (
        studio.bracketLoading && !studio.bracket ? (
          <div className="rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-12 text-center font-mono text-xs text-[#8E8E93]">
            Loading tournament bracket &amp; enrolled teams...
          </div>
        ) : bracketTournamentObj ? (
          <TournamentBracketBuilder
            tournament={bracketTournamentObj}
            onSaveSchema={(sz, matches, includeTp) =>
              void handleSaveBracketSchema(sz, matches, includeTp)
            }
            onOpenManageTeams={onOpenManageTeams}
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
            {/* 0. PUBLIC WEBSITE VISIBILITY & FEATURED PLACEHOLDER CONTROLS */}
            <section className="rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-5 sm:p-7 space-y-4 shadow-xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#1F1F24] pb-3">
                <div>
                  <h2 className="font-sans font-bold text-lg text-white">
                    Public Website Visibility &amp; Hero Showcase
                  </h2>
                  <p className="mt-0.5 text-xs text-[#8E8E93]">
                    Control whether this tournament appears on the FNCTN landing page and occupies the main featured hero card.
                  </p>
                </div>
                {!isCreating && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-lg border px-2.5 py-1 font-mono text-[10px] font-bold uppercase ${
                        currentIsPublished
                          ? "border-sky-500/40 bg-sky-950/40 text-sky-300"
                          : "border-zinc-700 bg-zinc-900 text-zinc-400"
                      }`}
                    >
                      {currentIsPublished ? "🌐 Live on Website" : "🔒 Draft (Hidden)"}
                    </span>
                    {currentIsFeatured && (
                      <span className="rounded-lg border border-amber-400/50 bg-amber-500/15 px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-amber-300">
                        ★ Main Hero Showcase
                      </span>
                    )}
                  </div>
                )}
              </div>

              {isCreating ? (
                <label className="flex items-start gap-3 rounded-2xl border border-[#1F1F24] bg-[#000000] p-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={publishImmediately}
                    onChange={(e) => setPublishImmediately(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#A60E13] cursor-pointer"
                  />
                  <div className="text-xs">
                    <span className="font-bold text-white block">
                      Publish immediately on the public website
                    </span>
                    <span className="text-[#8E8E93] mt-0.5 block">
                      Leave unchecked to save as a hidden Draft first. You can publish and feature it at any time after creation.
                    </span>
                  </div>
                </label>
              ) : (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#1F1F24] bg-[#000000] p-4">
                  <div className="text-xs text-[#8E8E93]">
                    {currentIsPublished
                      ? currentIsFeatured
                        ? "This tournament is currently published and pinned as the main hero showcase on the landing page."
                        : "This tournament is visible on the public website. You can pin it to the main hero showcase."
                      : "This tournament is a hidden draft. Publish it before featuring it on the website."}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={studio.isSaving}
                      onClick={() => void handleToggleVisibility()}
                      className={`rounded-xl border px-4 py-2 font-mono text-xs font-bold transition cursor-pointer disabled:opacity-50 ${
                        currentIsPublished
                          ? "border-zinc-700 bg-[#141418] text-zinc-200 hover:border-amber-400/60 hover:text-amber-300"
                          : "border-sky-500/50 bg-sky-950/50 text-sky-300 hover:bg-sky-900/60"
                      }`}
                    >
                      {currentIsPublished ? "Move to Draft (Hide)" : "Publish to Website"}
                    </button>

                    <button
                      type="button"
                      disabled={studio.isSaving || (!currentIsPublished && !currentIsFeatured)}
                      title={
                        !currentIsPublished && !currentIsFeatured
                          ? "Publish this tournament first before featuring it on the website."
                          : currentIsFeatured
                            ? "Remove featured pin so the website falls back automatically"
                            : "Set as the single featured tournament on the website hero"
                      }
                      onClick={() => void handleToggleFeatured()}
                      className={`rounded-xl border px-4 py-2 font-mono text-xs font-bold transition ${
                        !currentIsPublished && !currentIsFeatured
                          ? "border-[#1F1F24] bg-[#0F0F12] text-[#52525B] cursor-not-allowed"
                          : currentIsFeatured
                            ? "border-amber-400/60 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 cursor-pointer"
                            : "border-[#1F1F24] bg-[#1C1C1E] text-white hover:border-amber-400/60 hover:text-amber-300 cursor-pointer"
                      } disabled:opacity-60`}
                    >
                      {currentIsFeatured ? "★ Unfeature" : "☆ Feature on Website"}
                    </button>
                  </div>
                </div>
              )}
            </section>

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
                    onChange={(e) => setSport(e.target.value)}
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-sm text-white focus:border-[#A60E13] focus:outline-none"
                  >
                    {sportOptions.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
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

                <div>
                  <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                    City (Optional)
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Cairo, Giza, Alexandria"
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-sm text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                    Cover Banner Image URL (Optional)
                  </label>
                  <input
                    type="url"
                    value={coverImageUrl}
                    onChange={(e) => setCoverImageUrl(e.target.value)}
                    placeholder="https://... (leave blank for default sport banner)"
                    className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-sm text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                  />
                </div>
              </div>

              {coverImageUrl.trim() && (
                <div className="pt-2">
                  <span className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1.5">
                    Cover Banner Preview
                  </span>
                  <div className="relative h-28 w-full max-w-md overflow-hidden rounded-xl border border-[#1F1F24] bg-[#000000]">
                    <img
                      src={coverImageUrl.trim()}
                      alt="Tournament cover preview"
                      onError={(e) => {
                        const img = e.currentTarget
                        if (img.dataset.fallbackApplied) return
                        img.dataset.fallbackApplied = "1"
                        img.src = getTournamentFallbackImage(sport)
                      }}
                      className="h-full w-full object-cover opacity-80"
                    />
                  </div>
                </div>
              )}
            </section>

            {/* 2. MATCH RULES, SCORING POINTS & REGULATIONS */}
            <section className="rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-5 sm:p-7 space-y-5 shadow-xl">
              <h2 className="font-sans font-bold text-lg text-white border-b border-[#1F1F24] pb-3">
                2. Match Rules, Scoring Points &amp; Regulations
              </h2>

              <div className="rounded-2xl border border-[#1F1F24] bg-[#000000] p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-white block">
                      Group Standings Points System
                    </span>
                    <span className="text-[11px] text-[#8E8E93]">
                      Customize Win / Draw / Loss points for this sport (e.g. Football 3/1/0, Basketball 2/0/1). Updating these values automatically recalculates all group standings.
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div>
                    <label
                      htmlFor="studio-points-win"
                      className="block font-mono text-[10px] uppercase text-emerald-400 mb-1"
                    >
                      Points per Win
                    </label>
                    <input
                      id="studio-points-win"
                      type="number"
                      min="0"
                      max="100"
                      value={pointsWin}
                      onChange={(e) => setPointsWin(Math.max(0, parseInt(e.target.value, 10) || 0))}
                      className="w-full rounded-xl border border-[#1F1F24] bg-[#0A0A0A] px-3 py-2 text-sm font-mono font-bold text-white focus:border-[#A60E13] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="studio-points-draw"
                      className="block font-mono text-[10px] uppercase text-amber-300 mb-1"
                    >
                      Points per Draw
                    </label>
                    <input
                      id="studio-points-draw"
                      type="number"
                      min="0"
                      max="100"
                      value={pointsDraw}
                      onChange={(e) => setPointsDraw(Math.max(0, parseInt(e.target.value, 10) || 0))}
                      className="w-full rounded-xl border border-[#1F1F24] bg-[#0A0A0A] px-3 py-2 text-sm font-mono font-bold text-white focus:border-[#A60E13] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="studio-points-loss"
                      className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1"
                    >
                      Points per Loss
                    </label>
                    <input
                      id="studio-points-loss"
                      type="number"
                      min="0"
                      max="100"
                      value={pointsLoss}
                      onChange={(e) => setPointsLoss(Math.max(0, parseInt(e.target.value, 10) || 0))}
                      className="w-full rounded-xl border border-[#1F1F24] bg-[#0A0A0A] px-3 py-2 text-sm font-mono font-bold text-white focus:border-[#A60E13] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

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

            {/* 3. ENTRY FEES, PRIZE MONEY & FINANCIAL INSTRUCTIONS */}
            <section className="rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-5 sm:p-7 space-y-5 shadow-xl">
              <h2 className="font-sans font-bold text-lg text-white border-b border-[#1F1F24] pb-3">
                3. Entry Fees, Prize Pool &amp; Payment Desk Settings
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

              {/* Prize Money Amount & Public Visibility Toggle */}
              <div className="rounded-2xl border border-[#1F1F24] bg-[#000000] p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-white block">
                      Tournament Prize Money (EGP)
                    </span>
                    <span className="text-[11px] text-[#8E8E93]">
                      Configure an optional prize pool and control whether it is displayed publicly on the website.
                    </span>
                  </div>
                  {showPrizePool && (parsePrizePoolValue() ?? 0) > 0 ? (
                    <span className="self-start sm:self-center rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-2.5 py-1 font-mono text-[10px] font-bold text-emerald-300">
                      🏆 Website: EGP {(parsePrizePoolValue() ?? 0).toLocaleString("en-US")}
                    </span>
                  ) : (
                    <span className="self-start sm:self-center rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 font-mono text-[10px] text-zinc-400">
                      Hidden on Website
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                  <div>
                    <label
                      htmlFor="studio-prize-pool-input"
                      className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1"
                    >
                      Prize Pool Amount (EGP)
                    </label>
                    <input
                      id="studio-prize-pool-input"
                      type="number"
                      min="0"
                      step="500"
                      value={prizePoolInput}
                      onChange={(e) => handlePrizeInputChange(e.target.value)}
                      placeholder="e.g. 250000 (leave blank if none)"
                      className="w-full rounded-xl border border-[#1F1F24] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                    />
                  </div>

                  <label className="flex items-start gap-3 rounded-xl border border-[#1F1F24] bg-[#0A0A0A] p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showPrizePool}
                      onChange={(e) => handleShowPrizeToggle(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-[#A60E13] cursor-pointer"
                    />
                    <div className="text-xs">
                      <span className="font-bold text-white block">
                        Show prize money on website
                      </span>
                      <span className="text-[11px] text-[#8E8E93] mt-0.5 block">
                        Unchecking hides the prize publicly while keeping your amount saved here.
                      </span>
                    </div>
                  </label>
                </div>

                {prizeValidationError && (
                  <p className="rounded-xl border border-[#A60E13]/60 bg-[#A60E13]/15 px-3 py-2 font-mono text-[11px] text-[#FF6B70]">
                    ⚠️ {prizeValidationError}
                  </p>
                )}
              </div>
            </section>

            {/* 4. FAN TICKETS & ENTRY MODALITIES */}
            <section className="rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-5 sm:p-7 space-y-5 shadow-xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#1F1F24] pb-3">
                <div>
                  <h2 className="font-sans font-bold text-lg text-white">
                    4. Fan Tickets &amp; Entry Modalities
                  </h2>
                  <p className="mt-0.5 text-xs text-[#8E8E93]">
                    Configure spectator ticket tiers, capacities, and gate/purchase instructions for the public website.
                  </p>
                </div>
                <span
                  className={`self-start sm:self-center rounded-lg border px-2.5 py-1 font-mono text-[10px] font-bold uppercase ${
                    showFanTickets
                      ? "border-sky-500/40 bg-sky-950/40 text-sky-300"
                      : "border-zinc-700 bg-zinc-900 text-zinc-400"
                  }`}
                >
                  {showFanTickets ? "🎟️ Visible on Website" : "Hidden on Website"}
                </span>
              </div>

              {/* Website Visibility Toggles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-start gap-3 rounded-2xl border border-[#1F1F24] bg-[#000000] p-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showFanTickets}
                    onChange={(e) => handleShowFanTicketsToggle(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#A60E13] cursor-pointer"
                  />
                  <div className="text-xs">
                    <span className="font-bold text-white block">
                      Show fan tickets &amp; entry info on website
                    </span>
                    <span className="text-[11px] text-[#8E8E93] mt-0.5 block">
                      Unchecking hides all ticket tiers and modalities publicly while preserving your setup here.
                    </span>
                  </div>
                </label>

                <label className="flex items-start gap-3 rounded-2xl border border-[#1F1F24] bg-[#000000] p-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showTicketCapacity}
                    onChange={(e) => setShowTicketCapacity(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#A60E13] cursor-pointer"
                  />
                  <div className="text-xs">
                    <span className="font-bold text-white block">
                      Show ticket capacity (places) on website
                    </span>
                    <span className="text-[11px] text-[#8E8E93] mt-0.5 block">
                      Displays e.g. &quot;100 places&quot; on each capped tier. Leave unchecked to keep capacities private.
                    </span>
                  </div>
                </label>
              </div>

              {/* Existing / Editable Ticket Tiers */}
              <div className="space-y-3">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#8E8E93] block">
                  Ticket Tiers ({fanTickets.length})
                </span>

                {fanTickets.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#1F1F24] bg-[#000000] p-4 text-center font-mono text-xs text-[#8E8E93]">
                    No ticket tiers configured yet. Add a tier below or enter open-gate modalities.
                  </div>
                ) : (
                  fanTickets.map((tk, idx) => {
                    const rowKey = tk.clientKey || tk.id || `tk-${idx}`
                    const isSold = tk.soldCount > 0
                    return (
                      <div
                        key={rowKey}
                        className="rounded-2xl border border-[#1F1F24] bg-[#000000] p-4 space-y-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1F1F24]/70 pb-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[10px] font-bold uppercase text-[#8E8E93]">
                              Tier #{idx + 1}
                            </span>
                            {tk.priceEgp === 0 && (
                              <span className="rounded bg-emerald-950/50 border border-emerald-500/40 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-emerald-300">
                                Free
                              </span>
                            )}
                            {isSold && (
                              <span className="rounded bg-amber-500/15 border border-amber-400/50 px-2 py-0.5 font-mono text-[9px] font-bold text-amber-300">
                                {tk.soldCount} sold
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveTicketTier(idx, -1)}
                              title="Move up"
                              className="rounded-lg border border-[#1F1F24] bg-[#1C1C1E] px-2 py-1 font-mono text-[10px] text-[#8E8E93] hover:text-white disabled:opacity-30 cursor-pointer"
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              disabled={idx === fanTickets.length - 1}
                              onClick={() => handleMoveTicketTier(idx, 1)}
                              title="Move down"
                              className="rounded-lg border border-[#1F1F24] bg-[#1C1C1E] px-2 py-1 font-mono text-[10px] text-[#8E8E93] hover:text-white disabled:opacity-30 cursor-pointer"
                            >
                              ↓
                            </button>
                            <button
                              type="button"
                              disabled={isSold}
                              title={
                                isSold
                                  ? `Cannot remove this tier because ${tk.soldCount} ticket(s) have already been sold. Mark it as Sold Out instead.`
                                  : "Remove ticket tier"
                              }
                              onClick={() => handleRemoveTicketTier(rowKey)}
                              className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] transition ${
                                isSold
                                  ? "border-[#1F1F24] bg-[#111114] text-[#52525B] cursor-not-allowed"
                                  : "border-[#1F1F24] bg-[#1C1C1E] text-[#8E8E93] hover:text-[#A60E13] cursor-pointer"
                              }`}
                            >
                              Remove
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                          <div className="sm:col-span-2">
                            <label className="block font-mono text-[9px] uppercase text-[#8E8E93] mb-1">
                              Tier Name *
                            </label>
                            <input
                              type="text"
                              value={tk.tier}
                              onChange={(e) =>
                                handleUpdateTicketTier(rowKey, { tier: e.target.value })
                              }
                              placeholder="e.g. General Admission, VIP, Student Pass"
                              className="w-full rounded-xl border border-[#1F1F24] bg-[#0A0A0A] px-3 py-2 text-xs text-white focus:border-[#A60E13] focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block font-mono text-[9px] uppercase text-[#8E8E93] mb-1">
                              Price (EGP · 0 = Free)
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="5"
                              value={tk.priceEgp}
                              onChange={(e) =>
                                handleUpdateTicketTier(rowKey, {
                                  priceEgp: Math.max(0, Math.round(Number(e.target.value) || 0)),
                                })
                              }
                              className="w-full rounded-xl border border-[#1F1F24] bg-[#0A0A0A] px-3 py-2 text-xs text-white focus:border-[#A60E13] focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block font-mono text-[9px] uppercase text-[#8E8E93] mb-1">
                              Capacity (Blank = Unlimited)
                            </label>
                            <input
                              type="number"
                              min={tk.soldCount}
                              placeholder="Unlimited"
                              value={tk.totalCapacity === null ? "" : tk.totalCapacity}
                              onChange={(e) => {
                                const raw = e.target.value.trim()
                                handleUpdateTicketTier(rowKey, {
                                  totalCapacity:
                                    raw === "" ? null : Math.max(0, Math.round(Number(raw) || 0)),
                                })
                              }}
                              className="w-full rounded-xl border border-[#1F1F24] bg-[#0A0A0A] px-3 py-2 text-xs text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div className="sm:col-span-2">
                            <label className="block font-mono text-[9px] uppercase text-[#8E8E93] mb-1">
                              Short Description / Perks (Optional)
                            </label>
                            <input
                              type="text"
                              value={tk.description || ""}
                              onChange={(e) =>
                                handleUpdateTicketTier(rowKey, {
                                  description: e.target.value || null,
                                })
                              }
                              placeholder="e.g. Main stand seating, or VIP lounge + complimentary drink"
                              className="w-full rounded-xl border border-[#1F1F24] bg-[#0A0A0A] px-3 py-2 text-xs text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block font-mono text-[9px] uppercase text-[#8E8E93] mb-1">
                              Status
                            </label>
                            <select
                              value={tk.status}
                              onChange={(e) =>
                                handleUpdateTicketTier(rowKey, {
                                  status: e.target.value as TicketTierStatus,
                                })
                              }
                              className="w-full rounded-xl border border-[#1F1F24] bg-[#0A0A0A] px-3 py-2 text-xs text-white focus:border-[#A60E13] focus:outline-none"
                            >
                              <option value="AVAILABLE">Available</option>
                              <option value="LIMITED">Limited</option>
                              <option value="SOLD_OUT">Sold Out</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>

              {/* Add New Ticket Tier Composer */}
              <div className="pt-3 border-t border-[#1F1F24] space-y-2.5">
                <span className="font-mono text-xs font-bold uppercase text-[#8E8E93] block">
                  Add New Ticket Tier
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <input
                    type="text"
                    placeholder="Tier Name (e.g. General Admission)"
                    value={newTicketTier}
                    onChange={(e) => setNewTicketTier(e.target.value)}
                    className="sm:col-span-2 rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-xs text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                  />
                  <input
                    type="number"
                    min="0"
                    step="5"
                    placeholder="Price EGP (0 = Free)"
                    value={newTicketPrice}
                    onChange={(e) => setNewTicketPrice(e.target.value)}
                    className="rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-xs text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                  />
                  <input
                    type="number"
                    min="0"
                    placeholder="Capacity (blank = Unlimited)"
                    value={newTicketCapacity}
                    onChange={(e) => setNewTicketCapacity(e.target.value)}
                    className="rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-xs text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                  />
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    placeholder="Short perk / access note (e.g. Shaded main stand + fan zone access)"
                    value={newTicketDescription}
                    onChange={(e) => setNewTicketDescription(e.target.value)}
                    className="flex-1 rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-xs text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                  />
                  <select
                    value={newTicketStatus}
                    onChange={(e) => setNewTicketStatus(e.target.value as TicketTierStatus)}
                    className="rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-xs text-white focus:border-[#A60E13] focus:outline-none"
                  >
                    <option value="AVAILABLE">Available</option>
                    <option value="LIMITED">Limited</option>
                    <option value="SOLD_OUT">Sold Out</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleAddTicketTier}
                    className="rounded-xl border border-[#1F1F24] bg-[#1C1C1E] px-5 py-2.5 font-mono text-xs font-bold text-white hover:border-[#A60E13] hover:text-[#A60E13] transition cursor-pointer shrink-0"
                  >
                    + Add Tier
                  </button>
                </div>
              </div>

              {/* Entry & Purchase Modalities */}
              <div className="pt-3 border-t border-[#1F1F24]">
                <label
                  htmlFor="studio-fan-ticket-modalities"
                  className="block font-mono text-[10px] font-bold uppercase text-[#8E8E93] mb-1.5"
                >
                  Entry &amp; Purchase Modalities (Spectator Instructions)
                </label>
                <textarea
                  id="studio-fan-ticket-modalities"
                  rows={3}
                  value={fanTicketModalities}
                  onChange={(e) => {
                    setFanTicketModalities(e.target.value)
                    if (e.target.value.trim()) setTicketValidationError(null)
                  }}
                  placeholder="e.g. Pay at Gate 2 or via InstaPay before matchday. Doors open 45 mins prior to kickoff. Valid University ID required for Student Pass entry."
                  className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-xs text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                />
              </div>

              {ticketValidationError && (
                <p className="rounded-xl border border-[#A60E13]/60 bg-[#A60E13]/15 px-3 py-2 font-mono text-[11px] text-[#FF6B70]">
                  ⚠️ {ticketValidationError}
                </p>
              )}
            </section>

            {/* 5. FAN SERVICES & PITCH-SIDE AMENITIES (TEXT LIST) */}
            <section className="rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-5 sm:p-7 space-y-4 shadow-xl">
              <h2 className="font-sans font-bold text-lg text-white border-b border-[#1F1F24] pb-3">
                5. Fan Services &amp; Pitch-Side Amenities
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

            {/* 6. SPONSORS MANAGER */}
            <section className="rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-5 sm:p-7 space-y-4 shadow-xl">
              <h2 className="font-sans font-bold text-lg text-white border-b border-[#1F1F24] pb-3">
                6. Corporate Sponsors &amp; Brand Partners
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
                            {sp.badge && (
                              <span className="rounded bg-[#1F1F24] border border-[#2A2A30] px-1.5 py-0.2 font-mono text-[9px] font-bold uppercase text-white">
                                {sp.badge}
                              </span>
                            )}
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
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    placeholder="Partner Name (e.g. Red Bull)"
                    value={newSponsorName}
                    onChange={(e) => setNewSponsorName(e.target.value)}
                    className="rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-xs text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                  />

                  <input
                    type="text"
                    placeholder="Short Badge (optional, e.g. REDBULL)"
                    maxLength={24}
                    value={newSponsorBadge}
                    onChange={(e) => setNewSponsorBadge(e.target.value)}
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

            {/* 6. DANGER ZONE (ADMIN ONLY) */}
            {!isCreating && selectedTournamentId && canDelete && (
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
