import { useState, useEffect } from "react"
import Logo from "../../../components/Logo"
import {
  fetchUniversityDirectory,
  submitUniversityOnboarding,
} from "../../../services/universityService"
import type {
  AuthUser,
  UniversityDirectoryItem,
  UniversityOnboardingRequest,
} from "../../../types/api"

interface UniversityAdminOnboardingProps {
  user: AuthUser | null
  onBackToLanding: () => void
  onComplete: (updatedUser: AuthUser) => void
  onLogout?: () => void
}

const COMMON_TITLES = [
  "Dean of Student Affairs",
  "Director of Athletic Affairs",
  "Chief Sports Registrar",
  "General Director of Youth Care",
  "Head of Student Activities",
  "Faculty Athletics Coordinator",
]

const COMMON_DEPARTMENTS = [
  "General Directorate of Youth Care (رعاية الشباب)",
  "Department of Athletic & Sports Affairs",
  "Student Affairs & Welfare Administration",
  "Faculty of Physical Education & Sports Sciences",
  "Campus Sports & Recreational Facilities Directorate",
]

export default function UniversityAdminOnboarding({
  user,
  onBackToLanding,
  onComplete,
  onLogout,
}: UniversityAdminOnboardingProps) {
  const [universities, setUniversities] = useState<UniversityDirectoryItem[]>([])
  const [isLoadingDirectory, setIsLoadingDirectory] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // Form Fields
  const [selectedUniversityId, setSelectedUniversityId] = useState("")
  const [officialTitle, setOfficialTitle] = useState("Director of Athletic Affairs")
  const [customTitle, setCustomTitle] = useState("")
  const [department, setDepartment] = useState("General Directorate of Youth Care (رعاية الشباب)")
  const [customDepartment, setCustomDepartment] = useState("")
  const [officePhone, setOfficePhone] = useState("+20 2 3567 6100")
  const [officeLocation, setOfficeLocation] = useState("Central Administration Building, 3rd Floor, Room 304")

  // Fetch accredited universities directory on mount
  useEffect(() => {
    let isMounted = true
    setIsLoadingDirectory(true)
    fetchUniversityDirectory()
      .then((res) => {
        if (isMounted) {
          setUniversities(res.universities || [])
          if (res.universities && res.universities.length > 0) {
            setSelectedUniversityId(res.universities[0].id)
          }
        }
      })
      .catch((err) => {
        console.error("Failed to load university directory:", err)
      })
      .finally(() => {
        if (isMounted) setIsLoadingDirectory(false)
      })

    return () => {
      isMounted = false
    }
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErrorMessage(null)

    if (!selectedUniversityId) {
      setErrorMessage("Please select your university affiliation.")
      return
    }

    const finalTitle = officialTitle === "custom" ? customTitle.trim() : officialTitle.trim()
    if (!finalTitle) {
      setErrorMessage("Please specify your official administrative title.")
      return
    }

    const finalDepartment =
      department === "custom" ? customDepartment.trim() : department.trim()
    if (!finalDepartment) {
      setErrorMessage("Please specify your campus department or directorate.")
      return
    }

    if (!officePhone.trim()) {
      setErrorMessage("Please enter an official office contact phone or extension.")
      return
    }

    if (!officeLocation.trim()) {
      setErrorMessage("Please enter your campus office location.")
      return
    }

    const selectedUni = universities.find((u) => u.id === selectedUniversityId)
    const universityName = selectedUni ? selectedUni.name : "Cairo University"

    setIsSubmitting(true)
    try {
      const payload: UniversityOnboardingRequest = {
        universityId: selectedUniversityId,
        universityName,
        officialTitle: finalTitle,
        department: finalDepartment,
        officePhone: officePhone.trim(),
        officeLocation: officeLocation.trim(),
      }

      const response = await submitUniversityOnboarding(payload)

      // Rehydrate user state from backend response (no localStorage auth writes)
      const updatedUser: AuthUser = {
        id: user?.id || `usr-${Date.now()}`,
        email: user?.email || "dean@university.edu.eg",
        firstName: user?.firstName || finalTitle,
        lastName: user?.lastName || "",
        fullName: user?.fullName || finalTitle,
        roles: user?.roles?.length ? user.roles : ["UNI_ADMIN"],
        role: "university",
        universityId: response.universityId,
        isActive: true,
        isOnboardingComplete: true,
        emailVerified: user?.emailVerified ?? true,
      }

      onComplete(updatedUser)
    } catch (err: unknown) {
      const error = err as Error
      setErrorMessage(error.message || "Failed to submit onboarding profile. Please try again.")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center bg-[#000000] px-4 py-12 font-sans text-white selection:bg-[#A60E13] selection:text-white">
      {/* Background glow and subtle collegiate grid */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_-20%,rgba(166,14,19,0.2),transparent)] pointer-events-none" />
      <div className="absolute inset-0 bg-[radial-gradient(#1f1f24_1px,transparent_1px)] [background-size:24px_24px] opacity-25 pointer-events-none" />

      {/* Top Navigation */}
      <div className="fixed left-6 top-6 z-50 flex items-center gap-3">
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

        {onLogout && (
          <button
            type="button"
            onClick={onLogout}
            className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#1F1F24] bg-[#0A0A0A]/90 px-3 py-2 font-mono text-xs text-[#8E8E93] hover:text-red-400 hover:border-red-500/50 transition cursor-pointer"
          >
            <span>Sign Out</span>
          </button>
        )}
      </div>

      <div className="relative z-10 w-full max-w-2xl">
        {/* Step indicator & Title */}
        <div className="mb-6 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/40 bg-amber-500/10 px-3.5 py-1.5 backdrop-blur-md mb-4 shadow-sm shadow-amber-500/20">
            <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-amber-300">
              Step 2 of 2: Institutional Directorate Accreditation
            </span>
          </div>

          <div className="flex justify-center mb-2">
            <Logo size="text-2xl sm:text-3xl" subtitle="Campus Accreditation Registry" />
          </div>

          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            Complete Your University Administrative Profile
          </h1>
          <p className="mx-auto mt-1.5 max-w-lg text-xs sm:text-sm text-[#8E8E93] leading-relaxed">
            Specify your campus delegation credentials to lock your dashboard strictly to your university.
          </p>
        </div>

        {/* Card Form */}
        <div className="rounded-2xl border border-[#1F1F24] bg-[#0A0A0A]/95 p-6 sm:p-8 backdrop-blur-xl shadow-2xl shadow-black/80">
          {/* User Preview Banner */}
          <div className="mb-6 flex items-center justify-between rounded-xl border border-[#1F1F24] bg-[#000000] p-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#A60E13]/20 font-mono text-sm font-bold text-[#A60E13] border border-[#A60E13]/30">
                🏛️
              </div>
              <div>
                <p className="text-sm font-semibold text-white">
                  {user?.fullName || "University Staff"}
                </p>
                <p className="text-xs font-mono text-[#8E8E93]">
                  {user?.email || "dean@university.edu.eg"}
                </p>
              </div>
            </div>
            <span className="rounded-full bg-[#1F1F24] px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-amber-400 font-bold border border-amber-500/30">
              Pending Binding
            </span>
          </div>

          {errorMessage && (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-200">
              <svg className="h-4 w-4 shrink-0 text-red-400 mt-0.5" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
              </svg>
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* FIELD 1: University Affiliation */}
            <div>
              <label className="block text-xs font-mono text-[#8E8E93] uppercase tracking-wider mb-1.5">
                1. University Affiliation (Institution)
              </label>
              {isLoadingDirectory ? (
                <div className="flex items-center gap-2 rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-xs text-[#8E8E93]">
                  <span className="h-3 w-3 rounded-full border-2 border-[#A60E13] border-t-transparent animate-spin" />
                  <span>Loading accredited Egyptian universities directory...</span>
                </div>
              ) : (
                <select
                  value={selectedUniversityId}
                  onChange={(e) => setSelectedUniversityId(e.target.value)}
                  required
                  className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white focus:border-[#A60E13] focus:outline-none focus:ring-1 focus:ring-[#A60E13] transition font-sans cursor-pointer"
                >
                  {universities.map((uni) => (
                    <option key={uni.id} value={uni.id} className="bg-[#0A0A0A] text-white">
                      {uni.name} {uni.city ? `(${uni.city})` : ""}
                    </option>
                  ))}
                </select>
              )}
              <p className="mt-1 text-[11px] text-[#8E8E93] font-mono">
                Your dashboard will be strictly scoped to this institution's student reviews and team permits.
              </p>
            </div>

            {/* FIELD 2: Official Administrative Title */}
            <div>
              <label className="block text-xs font-mono text-[#8E8E93] uppercase tracking-wider mb-1.5">
                2. Official Administrative Title
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-2">
                {COMMON_TITLES.map((title) => (
                  <button
                    key={title}
                    type="button"
                    onClick={() => {
                      setOfficialTitle(title)
                      setCustomTitle("")
                    }}
                    className={`p-2.5 rounded-xl border text-left text-xs font-sans transition cursor-pointer ${
                      officialTitle === title
                        ? "border-[#A60E13] bg-[#A60E13]/15 text-white font-semibold"
                        : "border-[#1F1F24] bg-[#000000]/60 text-[#8E8E93] hover:border-[#8E8E93]/40"
                    }`}
                  >
                    {title}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setOfficialTitle("custom")}
                className={`w-full p-2.5 rounded-xl border text-center text-xs font-sans transition cursor-pointer mb-2 ${
                  officialTitle === "custom"
                    ? "border-[#A60E13] bg-[#A60E13]/15 text-white font-semibold"
                    : "border-[#1F1F24] bg-[#000000]/60 text-[#8E8E93] hover:border-[#8E8E93]/40"
                }`}
              >
                + Enter Custom Administrative Title
              </button>

              {officialTitle === "custom" && (
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="e.g. Vice Dean of Education & Student Affairs"
                  required
                  className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-2.5 text-sm text-white placeholder-[#8E8E93]/50 focus:border-[#A60E13] focus:outline-none focus:ring-1 focus:ring-[#A60E13] transition font-sans"
                />
              )}
            </div>

            {/* FIELD 3: Department / Directorate */}
            <div>
              <label className="block text-xs font-mono text-[#8E8E93] uppercase tracking-wider mb-1.5">
                3. Campus Department / Directorate
              </label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-3 text-sm text-white focus:border-[#A60E13] focus:outline-none focus:ring-1 focus:ring-[#A60E13] transition font-sans cursor-pointer mb-2"
              >
                {COMMON_DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept} className="bg-[#0A0A0A] text-white">
                    {dept}
                  </option>
                ))}
                <option value="custom" className="bg-[#0A0A0A] text-white">
                  + Other / Custom Department...
                </option>
              </select>

              {department === "custom" && (
                <input
                  type="text"
                  value={customDepartment}
                  onChange={(e) => setCustomDepartment(e.target.value)}
                  placeholder="e.g. Higher Institute for Sports Sciences Directorate"
                  required
                  className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-2.5 text-sm text-white placeholder-[#8E8E93]/50 focus:border-[#A60E13] focus:outline-none focus:ring-1 focus:ring-[#A60E13] transition font-sans"
                />
              )}
            </div>

            {/* FIELD 4 & 5: Contact Phone & Campus Office Location */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-mono text-[#8E8E93] uppercase tracking-wider mb-1.5">
                  4. Office Phone / Extension
                </label>
                <input
                  type="text"
                  value={officePhone}
                  onChange={(e) => setOfficePhone(e.target.value)}
                  placeholder="+20 2 3567 6100 ext. 402"
                  required
                  className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-2.5 text-sm text-white placeholder-[#8E8E93]/50 focus:border-[#A60E13] focus:outline-none focus:ring-1 focus:ring-[#A60E13] transition font-sans"
                />
              </div>

              <div>
                <label className="block text-xs font-mono text-[#8E8E93] uppercase tracking-wider mb-1.5">
                  5. Campus Office Location
                </label>
                <input
                  type="text"
                  value={officeLocation}
                  onChange={(e) => setOfficeLocation(e.target.value)}
                  placeholder="Main Admin Bldg, 3rd Floor"
                  required
                  className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-2.5 text-sm text-white placeholder-[#8E8E93]/50 focus:border-[#A60E13] focus:outline-none focus:ring-1 focus:ring-[#A60E13] transition font-sans"
                />
              </div>
            </div>

            {/* Submit CTA */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={isSubmitting || isLoadingDirectory}
                className="w-full min-h-[48px] rounded-xl bg-[#A60E13] py-3 text-center text-xs font-mono font-bold uppercase tracking-wider text-white shadow-lg shadow-[#A60E13]/30 transition hover:bg-[#BF1218] active:scale-[0.99] disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? "Validating & Scoping Directorate..." : "Authorize Credentials & Open Directorate Dashboard →"}
              </button>
            </div>
          </form>
        </div>

        {/* Security watermark */}
        <p className="mt-4 text-center text-[11px] font-mono text-[#8E8E93]/70">
          Official Accreditation Record · Governed by Egyptian University Sports Regulations
        </p>
      </div>
    </div>
  )
}
