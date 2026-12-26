import { useEffect } from "react"

export type LegalDocumentTab = "terms" | "privacy" | "waiver"

interface LegalDocumentModalProps {
  isOpen: boolean
  activeTab: LegalDocumentTab
  onTabChange: (tab: LegalDocumentTab) => void
  onClose: () => void
  onAccept?: (tab: LegalDocumentTab) => void
}

const LEGAL_TABS: { id: LegalDocumentTab; label: string; shortLabel: string }[] = [
  { id: "terms", label: "Terms & Conditions", shortLabel: "Terms" },
  { id: "privacy", label: "Privacy Policy", shortLabel: "Privacy" },
  { id: "waiver", label: "Athlete Liability & Media Waiver", shortLabel: "Waiver" },
]

export default function LegalDocumentModal({
  isOpen,
  activeTab,
  onTabChange,
  onClose,
  onAccept,
}: LegalDocumentModalProps) {
  useEffect(() => {
    if (!isOpen) return
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-5 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#1F1F24] bg-[#0B0B0D] text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#1F1F24] bg-[#070709] px-5 py-4 sm:px-7 sm:py-5">
          <div>
            <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#A60E13]">
              FNCTN Compliance &amp; Legal Center · v1.0
            </span>
            <h2
              id="legal-modal-title"
              className="mt-1 font-sans text-lg sm:text-xl font-bold text-white"
            >
              {activeTab === "terms"
                ? "Terms & Conditions"
                : activeTab === "privacy"
                  ? "Privacy Policy"
                  : "Athlete Participation, Media & Liability Waiver"}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close legal document"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#1F1F24] bg-[#000000] text-sm text-[#8E8E93] transition hover:border-[#A60E13]/60 hover:text-white cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Document Switcher Tabs */}
        <div className="grid grid-cols-3 gap-1.5 border-b border-[#1F1F24] bg-[#000000] px-4 py-2.5 sm:px-7">
          {LEGAL_TABS.map((tab) => {
            const selected = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`rounded-xl px-2.5 py-2 font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider transition cursor-pointer ${
                  selected
                    ? "bg-[#A60E13] text-white shadow-sm shadow-[#A60E13]/30"
                    : "bg-[#0B0B0D] text-[#8E8E93] hover:text-white"
                }`}
              >
                <span className="hidden sm:inline">{tab.label}</span>
                <span className="sm:hidden">{tab.shortLabel}</span>
              </button>
            )
          })}
        </div>

        {/* Scrollable Legal Content */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-7 sm:py-6 space-y-5 text-xs sm:text-sm leading-relaxed text-white/80">
          {activeTab === "terms" && (
            <>
              <p className="font-mono text-[11px] text-[#8E8E93]">
                Effective Date: January 1, 2026 · Version 1.0 · Jurisdiction: Arab Republic of Egypt
              </p>

              <section className="space-y-1.5">
                <h3 className="font-sans text-sm font-bold text-white">
                  1. Collegiate Eligibility &amp; Account Integrity
                </h3>
                <p>
                  Participation in FNCTN inter-university tournaments is restricted to
                  currently enrolled undergraduate students at recognized Egyptian public,
                  private, national, or international branch universities. Athletes must
                  provide accurate academic affiliation, Student ID, and National ID
                  information for tournament committee accreditation.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-sans text-sm font-bold text-white">
                  2. Code of Conduct &amp; Fair Play
                </h3>
                <p>
                  All athletes, captains, and spectators must uphold sportsmanship,
                  respect match officials, and follow venue safety protocols. Falsifying
                  university enrollment, impersonating another player, or unsporting
                  conduct may result in immediate disqualification and suspension from
                  FNCTN competitions.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-sans text-sm font-bold text-white">
                  3. Fixtures, Scheduling &amp; Official Scoring
                </h3>
                <p>
                  FNCTN tournament organizers reserve the right to adjust fixture times,
                  venues, or bracket assignments due to weather, venue availability, or
                  safety conditions. Scores recorded through official pitch-side committee
                  tools constitute the official match record.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-sans text-sm font-bold text-white">
                  4. Platform Content &amp; Brand Rights
                </h3>
                <p>
                  All FNCTN branding, tournament formats, live statistics interfaces, and
                  mascot artwork remain the intellectual property of FNCTN. Unauthorized
                  commercial scraping or redistribution of match data is prohibited.
                </p>
              </section>
            </>
          )}

          {activeTab === "privacy" && (
            <>
              <p className="font-mono text-[11px] text-[#8E8E93]">
                Effective Date: January 1, 2026 · Version 1.0 · Data Protection Notice
              </p>

              <section className="space-y-1.5">
                <h3 className="font-sans text-sm font-bold text-white">
                  1. Information We Collect
                </h3>
                <p>
                  We collect account credentials (email), athlete profile details (name,
                  university, faculty, academic year, sports, position, jersey number),
                  identity verification details (Student ID number, National ID number),
                  and optional medical clearance records submitted for tournament
                  eligibility.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-sans text-sm font-bold text-white">
                  2. Strict Confidentiality of Identity &amp; Medical Data
                </h3>
                <p>
                  Your National ID number, phone number, and medical clearance documents
                  are used exclusively by authorized FNCTN accreditation and medical
                  review staff to verify competition eligibility. These private records
                  are <strong>never</strong> displayed publicly or exposed to fans or
                  external scouts.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-sans text-sm font-bold text-white">
                  3. Public Tournament &amp; Scouting Visibility
                </h3>
                <p>
                  Non-sensitive athletic details—such as your name, university, team
                  roster membership, playing position, jersey number, and verified match
                  statistics—may appear on public tournament pages, live scoreboards, and
                  scouting reports.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-sans text-sm font-bold text-white">
                  4. Your Rights &amp; Data Requests
                </h3>
                <p>
                  You may update your profile details at any time in Profile Settings or
                  request correction or deletion of your account data by contacting the
                  FNCTN Tournament Coordination Desk via the Contact Us section.
                </p>
              </section>
            </>
          )}

          {activeTab === "waiver" && (
            <>
              <p className="font-mono text-[11px] text-[#8E8E93]">
                Effective Date: January 1, 2026 · Version 1.0 · Mandatory Competition Consent
              </p>

              <section className="space-y-1.5">
                <h3 className="font-sans text-sm font-bold text-white">
                  1. Assumption of Athletic Risk &amp; Medical Fitness
                </h3>
                <p>
                  I acknowledge that competitive collegiate sports (including Football,
                  Basketball, Padel, and Track &amp; Field) carry inherent physical risks.
                  I confirm that I am physically fit to compete, have no undisclosed
                  medical condition that would endanger myself or others, and will submit
                  accurate medical clearance information when required.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-sans text-sm font-bold text-white">
                  2. Emergency First Aid Authorization
                </h3>
                <p>
                  In the event of an injury or medical emergency during an official FNCTN
                  fixture or fan-zone event, I authorize on-site medical staff and
                  tournament officials to administer standard first aid and coordinate
                  emergency transport if needed.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-sans text-sm font-bold text-white">
                  3. Media, Broadcast &amp; Scouting Release
                </h3>
                <p>
                  I grant FNCTN and its official tournament sponsors and broadcast
                  partners permission to capture and publish photographs, match highlights,
                  livestreams, and performance statistics featuring my likeness during
                  official FNCTN events for promotional, editorial, and scouting purposes.
                </p>
              </section>
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-t border-[#1F1F24] bg-[#070709] px-5 py-4 sm:px-7">
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#8E8E93]">
            FNCTN Official Collegiate Compliance
          </span>
          <div className="flex items-center justify-end gap-2.5">
            {onAccept && (
              <button
                type="button"
                onClick={() => {
                  onAccept(activeTab)
                  onClose()
                }}
                className="min-h-[42px] rounded-xl bg-[#A60E13] px-5 py-2 font-mono text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#BF1218] active:scale-95 cursor-pointer"
              >
                I Agree &amp; Continue
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] rounded-xl border border-[#1F1F24] bg-[#000000] px-5 py-2 font-mono text-xs font-bold uppercase tracking-wider text-white transition hover:border-white/30 cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
