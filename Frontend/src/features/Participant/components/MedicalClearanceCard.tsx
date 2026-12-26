import { useState, useEffect, useRef } from "react"

type MedicalStatus = "not_submitted" | "pending_review"

interface StoredMedicalClearance {
  status: MedicalStatus
  declarationAccepted: boolean
  fileName: string | null
  fileType: string | null
  fileSizeBytes: number | null
  previewDataUrl: string | null
  submittedAt: string | null
}

interface MedicalClearanceCardProps {
  athleteKey: string
}

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024 // 5 MB
const ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]

const EMPTY_CLEARANCE: StoredMedicalClearance = {
  status: "not_submitted",
  declarationAccepted: false,
  fileName: null,
  fileType: null,
  fileSizeBytes: null,
  previewDataUrl: null,
  submittedAt: null,
}

function formatFileSize(bytes: number | null): string {
  if (!bytes || bytes <= 0) return ""
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function getStorageKey(athleteKey: string): string {
  return `fnctn_medical_clearance_${athleteKey || "default"}`
}

function readStoredClearance(athleteKey: string): StoredMedicalClearance {
  try {
    const raw = localStorage.getItem(getStorageKey(athleteKey))
    if (!raw) return EMPTY_CLEARANCE
    const parsed = JSON.parse(raw) as Partial<StoredMedicalClearance>
    return {
      status: parsed.status === "pending_review" ? "pending_review" : "not_submitted",
      declarationAccepted: Boolean(parsed.declarationAccepted),
      fileName: typeof parsed.fileName === "string" ? parsed.fileName : null,
      fileType: typeof parsed.fileType === "string" ? parsed.fileType : null,
      fileSizeBytes: typeof parsed.fileSizeBytes === "number" ? parsed.fileSizeBytes : null,
      previewDataUrl:
        typeof parsed.previewDataUrl === "string" ? parsed.previewDataUrl : null,
      submittedAt: typeof parsed.submittedAt === "string" ? parsed.submittedAt : null,
    }
  } catch {
    return EMPTY_CLEARANCE
  }
}

function persistClearance(athleteKey: string, data: StoredMedicalClearance) {
  const key = getStorageKey(athleteKey)
  try {
    localStorage.setItem(key, JSON.stringify(data))
  } catch {
    // If large base64 preview exceeds localStorage quota, persist metadata without preview
    try {
      localStorage.setItem(
        key,
        JSON.stringify({ ...data, previewDataUrl: null }),
      )
    } catch {
      // Ignore storage failures in private browsing mode
    }
  }
}

export default function MedicalClearanceCard({
  athleteKey,
}: MedicalClearanceCardProps) {
  const [clearance, setClearance] = useState<StoredMedicalClearance>(() =>
    readStoredClearance(athleteKey),
  )
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setClearance(readStoredClearance(athleteKey))
  }, [athleteKey])

  function updateClearance(next: StoredMedicalClearance) {
    setClearance(next)
    persistClearance(athleteKey, next)
  }

  function handleFileSelected(file: File | undefined) {
    setError(null)
    setFeedback(null)
    if (!file) return

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      setError("Please select a valid JPEG, PNG, WebP image, or PDF document.")
      return
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setError("File exceeds the 5 MB limit. Please upload a smaller scan or photo.")
      return
    }

    if (file.type.startsWith("image/")) {
      const reader = new FileReader()
      reader.onload = () => {
        const result = typeof reader.result === "string" ? reader.result : null
        updateClearance({
          ...clearance,
          fileName: file.name,
          fileType: file.type,
          fileSizeBytes: file.size,
          previewDataUrl: result,
        })
      }
      reader.readAsDataURL(file)
    } else {
      updateClearance({
        ...clearance,
        fileName: file.name,
        fileType: file.type,
        fileSizeBytes: file.size,
        previewDataUrl: null,
      })
    }
  }

  function handleRemoveFile() {
    setError(null)
    setFeedback(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ""
    }
    updateClearance({
      ...clearance,
      fileName: null,
      fileType: null,
      fileSizeBytes: null,
      previewDataUrl: null,
    })
  }

  function handleSubmitClearance() {
    setError(null)
    if (!clearance.declarationAccepted) {
      setError("Please confirm the Medical Fitness Declaration before submitting.")
      return
    }
    const submitted: StoredMedicalClearance = {
      ...clearance,
      status: "pending_review",
      submittedAt: new Date().toISOString(),
    }
    updateClearance(submitted)
    setFeedback("Medical clearance saved locally and marked as Pending Review.")
    setTimeout(() => setFeedback(null), 4000)
  }

  function handleResetToDraft() {
    setError(null)
    setFeedback(null)
    updateClearance({
      ...clearance,
      status: "not_submitted",
      submittedAt: null,
    })
  }

  const isPending = clearance.status === "pending_review"
  const isImagePreview =
    Boolean(clearance.previewDataUrl) &&
    Boolean(clearance.fileType?.startsWith("image/"))

  return (
    <section className="rounded-2xl sm:rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-5 sm:p-7 shadow-xl">
      {/* Section Header & Status Badge */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#1F1F24] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#A60E13] text-white text-xs font-black">
              +
            </span>
            <h2 className="font-sans font-bold text-lg sm:text-xl text-white">
              Medical Fitness &amp; Clearance
            </h2>
          </div>
          <p className="mt-1 text-xs text-white/80 leading-relaxed font-normal">
            Confirm your athletic medical fitness declaration and attach an optional
            medical clearance certificate for tournament eligibility review.
          </p>
        </div>

        <span
          className={`inline-flex shrink-0 items-center gap-1.5 self-start sm:self-center rounded-full border px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-wider ${
            isPending
              ? "border-amber-500/40 bg-amber-500/15 text-amber-400"
              : "border-[#27272E] bg-[#141418] text-[#8E8E93]"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              isPending ? "bg-amber-400 animate-pulse" : "bg-[#71717A]"
            }`}
          />
          {isPending ? "Pending Review" : "Not Submitted"}
        </span>
      </div>

      {/* Validation / Feedback Alerts */}
      {error && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-500/40 bg-red-950/40 px-4 py-3 text-xs text-red-200"
        >
          {error}
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className="mt-4 rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-4 py-3 font-mono text-xs text-emerald-400"
        >
          ✓ {feedback}
        </div>
      )}

      <div className="mt-5 space-y-5">
        {/* 1. Medical Fitness Declaration Checkbox */}
        <label className="flex items-start gap-3 rounded-2xl border border-[#1F1F24] bg-[#000000] p-4 cursor-pointer transition hover:border-[#A60E13]/50">
          <input
            type="checkbox"
            checked={clearance.declarationAccepted}
            onChange={(e) => {
              setError(null)
              updateClearance({
                ...clearance,
                declarationAccepted: e.target.checked,
              })
            }}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#27272E] accent-[#A60E13] cursor-pointer"
          />
          <div className="space-y-1">
            <span className="block font-sans text-xs sm:text-sm font-semibold text-white">
              Athlete Medical Fitness Declaration *
            </span>
            <p className="text-xs leading-relaxed text-[#8E8E93]">
              I declare that I am medically fit to participate in competitive collegiate
              tournaments organized on FNCTN, have no undisclosed cardiovascular or
              physical restriction, and will promptly notify tournament medical staff of
              any change in health status.
            </p>
          </div>
        </label>

        {/* 2. Local Medical Clearance File Upload & Preview */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs uppercase text-[#8E8E93]">
              Medical Clearance Certificate (Local Preview)
            </span>
            <span className="font-mono text-[10px] text-[#8E8E93]">
              JPEG, PNG, WebP or PDF · Max 5 MB
            </span>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            onChange={(e) => handleFileSelected(e.target.files?.[0])}
            className="hidden"
          />

          {!clearance.fileName ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[#27272E] bg-[#000000] px-4 py-6 text-center transition hover:border-[#A60E13]/70 hover:bg-[#0B0B0D] cursor-pointer"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#1F1F24] bg-[#0B0B0D] text-lg text-[#A60E13]">
                📄
              </span>
              <div>
                <p className="font-sans text-xs sm:text-sm font-semibold text-white">
                  Choose Medical Clearance Document
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-[#8E8E93]">
                  Tap to attach a signed doctor&apos;s note or university clinic clearance
                </p>
              </div>
            </button>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-[#1F1F24] bg-[#000000] p-4">
              <div className="flex items-center gap-3.5 min-w-0">
                {isImagePreview && clearance.previewDataUrl ? (
                  <img
                    src={clearance.previewDataUrl}
                    alt="Medical clearance preview"
                    className="h-16 w-16 shrink-0 rounded-xl object-cover border border-[#27272E] bg-[#0B0B0D]"
                  />
                ) : (
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-[#A60E13]/40 bg-[#A60E13]/10 font-mono text-xs font-bold uppercase text-[#A60E13]">
                    {clearance.fileType === "application/pdf" ? "PDF" : "DOC"}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate font-sans text-sm font-semibold text-white">
                    {clearance.fileName}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-[#8E8E93]">
                    {formatFileSize(clearance.fileSizeBytes)} · Attached for local preview
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-xl border border-[#1F1F24] bg-[#0B0B0D] px-3 py-2 font-mono text-[11px] font-bold text-white transition hover:border-white/30 cursor-pointer"
                >
                  Replace
                </button>
                <button
                  type="button"
                  onClick={handleRemoveFile}
                  className="rounded-xl border border-[#A60E13]/40 bg-[#A60E13]/10 px-3 py-2 font-mono text-[11px] font-bold text-[#A60E13] transition hover:bg-[#A60E13] hover:text-white cursor-pointer"
                >
                  Remove
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 3. Submission Action Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-[#1F1F24] pt-4">
          <div className="font-mono text-[11px] text-[#8E8E93]">
            {isPending && clearance.submittedAt ? (
              <span>
                Submitted on{" "}
                <strong className="text-white">
                  {new Date(clearance.submittedAt).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </strong>{" "}
                · Awaiting committee medical review
              </span>
            ) : (
              <span>
                Complete the declaration above to submit your clearance status.
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {isPending && (
              <button
                type="button"
                onClick={handleResetToDraft}
                className="min-h-[40px] rounded-xl border border-[#1F1F24] bg-[#000000] px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#8E8E93] transition hover:text-white cursor-pointer"
              >
                Reset Status
              </button>
            )}
            <button
              type="button"
              onClick={handleSubmitClearance}
              className="min-h-[40px] rounded-xl bg-[#A60E13] px-5 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-white transition hover:bg-[#BF1218] active:scale-95 shadow-md shadow-[#A60E13]/30 cursor-pointer"
            >
              {isPending ? "Update Clearance" : "Submit Medical Clearance"}
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
