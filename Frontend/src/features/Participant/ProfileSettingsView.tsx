import { useState, useEffect } from "react"
import type { AthleteProfile, AthleteDocument, MedicalClearance } from "../../types/participant"
import {
  EGYPTIAN_UNIVERSITIES,
  ACADEMIC_YEAR_OPTIONS,
} from "../../data/egyptianUniversities"
import { STATIC_ASSETS } from "../../data/staticAssets"
import UniversityCombobox from "../../components/UniversityCombobox"
import MedicalClearanceCard from "./components/MedicalClearanceCard"

const DEFAULT_MEDICAL_CLEARANCE: MedicalClearance = {
  status: "not_submitted",
  declarationAccepted: false,
  fileName: null,
  fileType: null,
  fileSizeBytes: null,
  fileUrl: null,
  submittedAt: null,
}

interface ProfileSettingsViewProps {
  athlete: AthleteProfile
  onSaveProfile: (updated: AthleteProfile) => Promise<AthleteProfile | void> | AthleteProfile | void
  onUploadDoc?: (file: File, documentType: "student_id" | "national_id") => Promise<unknown>
  isSaving?: boolean
  isUploading?: boolean
}

const POPULAR_SPORTS = [
  "Football",
  "Basketball",
  "Padel",
  "Volleyball",
  "Handball",
  "Tennis",
  "Squash",
  "Track & Field",
]

export default function ProfileSettingsView({
  athlete,
  onSaveProfile,
  isSaving = false,
}: ProfileSettingsViewProps) {
  const [form, setForm] = useState<AthleteProfile>({
    ...athlete,
    medicalClearance: athlete.medicalClearance || DEFAULT_MEDICAL_CLEARANCE,
  })
  const [savedSuccess, setSavedSuccess] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const currentAcademicYear = form.academicYear || "None"
  const hasLegacyAcademicYear =
    Boolean(currentAcademicYear) &&
    !ACADEMIC_YEAR_OPTIONS.some((opt) => opt.value === currentAcademicYear)

  // Synchronize form when athlete ID changes or initial profile loads from empty state
  useEffect(() => {
    if (athlete.id && (form.id !== athlete.id || !form.email)) {
      setForm({
        ...athlete,
        medicalClearance: athlete.medicalClearance || DEFAULT_MEDICAL_CLEARANCE,
      })
    }
  }, [athlete, form.id, form.email])

  function handleChange(
    field: keyof AthleteProfile,
    value: string | number | null | string[] | AthleteDocument | MedicalClearance
  ) {
    setForm((prev) => ({
      ...prev,
      [field]: value,
    }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaveError(null)
    setSavedSuccess(false)
    try {
      const saved = await onSaveProfile(form)
      if (saved) {
        setForm({
          ...saved,
          medicalClearance: saved.medicalClearance || DEFAULT_MEDICAL_CLEARANCE,
        })
      }
      setSavedSuccess(true)
      setTimeout(() => setSavedSuccess(false), 3500)
      window.scrollTo({ top: 0, behavior: "smooth" })
    } catch (err) {
      console.error("Save profile error:", err)
      const msg =
        err instanceof Error && err.message
          ? err.message
          : "Failed to save profile settings. Please try again."
      setSaveError(msg)
      window.scrollTo({ top: 0, behavior: "smooth" })
    }
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[#1F1F24] pb-5 gap-4">
        <div className="flex items-center gap-4">
          <div className="relative shrink-0">
            <img
              src={STATIC_ASSETS.athleteAvatar}
              alt={`${form.firstName || "FNCTN"} ${form.lastName || "Athlete"}`.trim()}
              className="h-16 w-16 sm:h-20 sm:w-20 rounded-full object-cover border-2 border-[#A60E13]/60 ring-2 ring-[#1F1F24] bg-[#0B0B0D] shadow-lg"
            />
            <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-[#A60E13] text-[10px] font-black text-white shadow-md border-2 border-[#0A0A0A]">
              #{form.jerseyNumber || "-"}
            </span>
          </div>

          <div>
            <span className="font-mono text-xs font-bold uppercase tracking-widest text-[#A60E13]">
              Student Athlete Profile &amp; ID Verification
            </span>
            <h1 className="mt-1 font-sans font-bold text-2xl sm:text-3xl text-white">
              Profile Settings
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#8E8E93]">
              Update your collegiate eligibility credentials, National ID number, and medical clearance.
            </p>
          </div>
        </div>

        {savedSuccess && (
          <div className="flex items-center gap-2 rounded-xl bg-emerald-500/20 border border-emerald-500/40 px-3.5 py-2 text-xs font-mono text-emerald-400 font-bold animate-in fade-in shrink-0">
            <span>✓</span> Profile updated successfully!
          </div>
        )}

        {saveError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl bg-red-500/20 border border-red-500/40 px-3.5 py-2 text-xs font-mono text-red-300 font-bold shrink-0"
          >
            <span>✕</span> {saveError}
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-6 sm:space-y-8">
        {/* ---------------- SECTION 1: NATIONAL ID NUMBER (IMAGE UPLOAD DEACTIVATED) ---------------- */}
        <section className="rounded-2xl sm:rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-5 sm:p-7 shadow-xl">
          <div className="border-b border-[#1F1F24] pb-4">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#A60E13] text-white text-xs font-black">
                ID
              </span>
              <h2 className="font-sans font-bold text-lg sm:text-xl text-white">
                National ID Number
              </h2>
            </div>
            <p className="mt-1 text-xs text-white/80 leading-relaxed font-normal">
              Enter your official National ID number manually for tournament accreditation and athlete identity verification. File uploads are currently disabled.
            </p>
          </div>

          <div className="mt-5 max-w-xl">
            <label
              htmlFor="athlete-national-id-number"
              className="block font-mono text-xs text-[#8E8E93] uppercase mb-1.5"
            >
              National ID Number *
            </label>
            <input
              id="athlete-national-id-number"
              type="text"
              inputMode="numeric"
              maxLength={14}
              value={form.nationalIdNumber || ""}
              onChange={(e) =>
                handleChange("nationalIdNumber", e.target.value.replace(/[^0-9]/g, ""))
              }
              placeholder="e.g. 30209140102934"
              className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white placeholder-[#8E8E93]/60 focus:border-[#A60E13] focus:outline-none transition font-mono tracking-wider"
            />
            <p className="mt-1.5 font-mono text-[11px] text-[#8E8E93]">
              Enter your 14-digit Egyptian National ID number (digits only).
            </p>
          </div>

          {/* Privacy Guarantee Notice */}
          <div className="mt-5 flex items-start gap-3 rounded-xl border border-white/10 bg-[#000000] p-4 text-xs font-mono">
            <span className="text-base">🔒</span>
            <div className="space-y-0.5">
              <p className="font-bold text-white">Confidentiality &amp; Data Security Guarantee</p>
              <p className="text-[#8E8E93] leading-relaxed">
                Your National ID number is strictly used by the Tournament Accreditation Committee to verify athlete eligibility and is <strong>NEVER</strong> shared publicly or visible to scouting networks.
              </p>
            </div>
          </div>
        </section>

        {/* ---------------- SECTION 1B: MEDICAL FITNESS & CLEARANCE ---------------- */}
        <MedicalClearanceCard
          athleteKey={athlete.id || athlete.email || "default"}
          value={form.medicalClearance || DEFAULT_MEDICAL_CLEARANCE}
          onChange={(next) => handleChange("medicalClearance", next)}
        />

        {/* ---------------- SECTION 2: ACADEMIC DETAILS ---------------- */}
        <section className="rounded-2xl sm:rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-5 sm:p-7 shadow-xl">
          <h2 className="font-sans font-bold text-lg sm:text-xl text-white border-b border-[#1F1F24] pb-4">
            University &amp; Academic Credentials
          </h2>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
            <div>
              <label className="block font-mono text-xs text-[#8E8E93] uppercase mb-1.5">
                University Institution *
              </label>
              <UniversityCombobox
                value={form.university || ""}
                onChange={(val) => handleChange("university", val)}
                options={EGYPTIAN_UNIVERSITIES}
                placeholder="Select University"
              />
            </div>

            <div>
              <label className="block font-mono text-xs text-[#8E8E93] uppercase mb-1.5">
                Faculty / Department *
              </label>
              <input
                type="text"
                value={form.faculty}
                onChange={(e) => handleChange("faculty", e.target.value)}
                placeholder="e.g. Faculty of Engineering / Medicine"
                className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white placeholder-[#8E8E93]/60 focus:border-[#A60E13] focus:outline-none transition"
              />
            </div>

            <div>
              <label className="block font-mono text-xs text-[#8E8E93] uppercase mb-1.5">
                Academic Year *
              </label>
              <select
                value={currentAcademicYear}
                onChange={(e) => handleChange("academicYear", e.target.value)}
                className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white focus:border-[#A60E13] focus:outline-none transition cursor-pointer"
              >
                {ACADEMIC_YEAR_OPTIONS.map((opt) => (
                  <option
                    key={opt.value}
                    value={opt.value}
                    className="bg-[#000000] text-white"
                  >
                    {opt.label}
                  </option>
                ))}
                {hasLegacyAcademicYear && (
                  <option
                    value={currentAcademicYear}
                    disabled
                    className="bg-[#000000] text-[#8E8E93]"
                  >
                    {currentAcademicYear} (Legacy — select an undergraduate year)
                  </option>
                )}
              </select>
            </div>

            <div>
              <label className="block font-mono text-xs text-[#8E8E93] uppercase mb-1.5">
                Student ID Card Number
              </label>
              <input
                type="text"
                value={form.studentIdNumber}
                onChange={(e) => handleChange("studentIdNumber", e.target.value)}
                placeholder="e.g. CU-ENG-2023-4819"
                className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white placeholder-[#8E8E93]/60 focus:border-[#A60E13] focus:outline-none transition font-mono"
              />
            </div>
          </div>
        </section>

        {/* ---------------- SECTION 3: ATHLETIC PROFILE & STATS ---------------- */}
        <section className="rounded-2xl sm:rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-5 sm:p-7 shadow-xl">
          <h2 className="font-sans font-bold text-lg sm:text-xl text-white border-b border-[#1F1F24] pb-4">
            Athletic Position &amp; Scouting Attributes
          </h2>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            <div className="sm:col-span-2">
              <label className="block font-mono text-xs text-[#8E8E93] uppercase mb-1.5">
                Primary Sport *
              </label>
              <select
                value={form.sports[0] || "Football"}
                onChange={(e) => handleChange("sports", [e.target.value])}
                className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white focus:border-[#A60E13] focus:outline-none transition cursor-pointer"
              >
                {POPULAR_SPORTS.map((s) => (
                  <option key={s} value={s} className="bg-[#000000] text-white">
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-mono text-xs text-[#8E8E93] uppercase mb-1.5">
                Playing Position *
              </label>
              <input
                type="text"
                value={form.primaryPosition}
                onChange={(e) => handleChange("primaryPosition", e.target.value)}
                placeholder="e.g. Striker / Point Guard"
                className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white placeholder-[#8E8E93]/60 focus:border-[#A60E13] focus:outline-none transition"
              />
            </div>

            <div>
              <label className="block font-mono text-xs text-[#8E8E93] uppercase mb-1.5">
                Jersey Number *
              </label>
              <input
                type="number"
                min="0"
                max="99"
                value={form.jerseyNumber !== null && form.jerseyNumber !== undefined ? form.jerseyNumber : ""}
                onChange={(e) => {
                  const raw = e.target.value
                  if (raw === "") {
                    handleChange("jerseyNumber", null)
                  } else {
                    const parsed = parseInt(raw, 10)
                    handleChange("jerseyNumber", isNaN(parsed) ? null : parsed)
                  }
                }}
                placeholder="e.g. 9"
                className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white placeholder-[#8E8E93]/60 focus:border-[#A60E13] focus:outline-none transition font-mono"
              />
            </div>

            <div>
              <label className="block font-mono text-xs text-[#8E8E93] uppercase mb-1.5">
                Dominant Foot / Hand
              </label>
              <select
                value={form.dominantFoot || "None"}
                onChange={(e) =>
                  handleChange("dominantFoot", e.target.value as "Right" | "Left" | "Both" | "None")
                }
                className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white focus:border-[#A60E13] focus:outline-none transition cursor-pointer"
              >
                <option value="None">None</option>
                <option value="Right">Right</option>
                <option value="Left">Left</option>
                <option value="Both">Both (Ambidextrous)</option>
              </select>
            </div>

            <div>
              <label className="block font-mono text-xs text-[#8E8E93] uppercase mb-1.5">
                Height (cm)
              </label>
              <input
                type="number"
                min="1"
                value={form.heightCm !== null && form.heightCm !== undefined && form.heightCm > 0 ? form.heightCm : ""}
                onChange={(e) => {
                  const raw = e.target.value
                  if (raw === "") {
                    handleChange("heightCm", null)
                  } else {
                    const parsed = parseInt(raw, 10)
                    handleChange("heightCm", isNaN(parsed) || parsed <= 0 ? null : parsed)
                  }
                }}
                placeholder="e.g. 180"
                className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white placeholder-[#8E8E93]/60 focus:border-[#A60E13] focus:outline-none transition font-mono"
              />
            </div>

            <div>
              <label className="block font-mono text-xs text-[#8E8E93] uppercase mb-1.5">
                Weight (kg)
              </label>
              <input
                type="number"
                min="1"
                value={form.weightKg !== null && form.weightKg !== undefined && form.weightKg > 0 ? form.weightKg : ""}
                onChange={(e) => {
                  const raw = e.target.value
                  if (raw === "") {
                    handleChange("weightKg", null)
                  } else {
                    const parsed = parseInt(raw, 10)
                    handleChange("weightKg", isNaN(parsed) || parsed <= 0 ? null : parsed)
                  }
                }}
                placeholder="e.g. 75"
                className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white placeholder-[#8E8E93]/60 focus:border-[#A60E13] focus:outline-none transition font-mono"
              />
            </div>

            <div>
              <label className="block font-mono text-xs text-[#8E8E93] uppercase mb-1.5">
                Phone Number
              </label>
              <input
                type="tel"
                value={form.phone || ""}
                onChange={(e) => handleChange("phone", e.target.value)}
                placeholder="+20 100 554 9922"
                className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white placeholder-[#8E8E93]/60 focus:border-[#A60E13] focus:outline-none transition font-mono"
              />
            </div>
          </div>

          <div className="mt-5">
            <label className="block font-mono text-xs text-[#8E8E93] uppercase mb-1.5">
              Athlete Bio &amp; Achievements (Visible to Scouts)
            </label>
            <textarea
              rows={3}
              value={form.bio}
              onChange={(e) => handleChange("bio", e.target.value)}
              placeholder="Detail your collegiate background, high school academy awards, and playing style..."
              className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white placeholder-[#8E8E93]/60 focus:border-[#A60E13] focus:outline-none transition leading-relaxed resize-none"
            />
          </div>
        </section>

        {/* Action Controls */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
          <p className="font-mono text-xs text-[#8E8E93]">
            Changes synchronize across your official tournament team.
          </p>

          <button
            type="submit"
            disabled={isSaving}
            className="flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#A60E13] px-8 py-3 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#BF1218] active:scale-95 shadow-xl shadow-[#A60E13]/30 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isSaving ? (
              <>
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                <span>Saving Profile...</span>
              </>
            ) : (
              <>
                <span>Save Profile</span>
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                >
                  <path d="M5 13l4 4L19 7" />
                </svg>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  )
}
