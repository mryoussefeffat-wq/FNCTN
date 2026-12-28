import { useState, useEffect, useRef } from "react"
import type { MedicalClearance } from "../../../types/participant"

interface MedicalClearanceCardProps {
  athleteKey: string
  value: MedicalClearance
  onChange: (next: MedicalClearance) => void
}

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024 // 5 MB
const ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]

function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return ""
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function getPreviewStorageKey(athleteKey: string): string {
  return `fnctn_medical_clearance_preview_${athleteKey || "default"}`
}

function readCachedPreview(
  athleteKey: string,
  expectedFileName: string | null | undefined,
): string | null {
  if (!expectedFileName) return null
  try {
    const raw = localStorage.getItem(getPreviewStorageKey(athleteKey))
    if (!raw) return null
    const parsed = JSON.parse(raw) as { fileName?: string; previewDataUrl?: string }
    if (parsed.fileName === expectedFileName && typeof parsed.previewDataUrl === "string") {
      return parsed.previewDataUrl
    }
    return null
  } catch {
    return null
  }
}

function persistCachedPreview(
  athleteKey: string,
  fileName: string | null,
  previewDataUrl: string | null,
) {
  const key = getPreviewStorageKey(athleteKey)
  try {
    if (!fileName || !previewDataUrl) {
      localStorage.removeItem(key)
      return
    }
    localStorage.setItem(key, JSON.stringify({ fileName, previewDataUrl }))
  } catch {
    // Ignore storage quota / private browsing errors
  }
}

export default function MedicalClearanceCard({
  athleteKey,
  value,
  onChange,
}: MedicalClearanceCardProps) {
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(() =>
    readCachedPreview(athleteKey, value.fileName),
  )
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setPreviewDataUrl(readCachedPreview(athleteKey, value.fileName))
  }, [athleteKey, value.fileName])

  function handleFileSelected(file: File | undefined) {
    setError(null)
    if (!file) return

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      setError("Please select a valid JPEG, PNG, WebP image, or PDF document.")
      return
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setError("File exceeds the 5 MB limit. Please upload a smaller scan or photo.")
      return
    }

    const updatedBase: MedicalClearance = {
      ...value,
      fileName: file.name,
      fileType: file.type,
      fileSizeBytes: file.size,
    }

    if (file.type.startsWith("image/")) {
      const reader = new FileReader()
      reader.onload = () => {
        const result = typeof reader.result === "string" ? reader.result : null
        setPreviewDataUrl(result)
        persistCachedPreview(athleteKey, file.name, result)
        onChange(updatedBase)
      }
      reader.readAsDataURL(file)
    } else {
      setPreviewDataUrl(null)
      persistCachedPreview(athleteKey, null, null)
      onChange(updatedBase)
    }
  }

  function handleRemoveFile() {
    setError(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ""
    }
    setPreviewDataUrl(null)
    persistCachedPreview(athleteKey, null, null)
    onChange({
      ...value,
      fileName: null,
      fileType: null,
      fileSizeBytes: null,
      fileUrl: null,
    })
  }

  const isPending = value.status === "pending_review"
  const isApproved = value.status === "approved"
  const displayPreviewUrl = value.fileUrl || previewDataUrl
  const isImagePreview =
    Boolean(displayPreviewUrl) && Boolean(value.fileType?.startsWith("image/"))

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
            isApproved
              ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-400"
              : isPending
                ? "border-amber-500/40 bg-amber-500/15 text-amber-400"
                : "border-[#27272E] bg-[#141418] text-[#8E8E93]"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              isApproved
                ? "bg-emerald-400"
                : isPending
                  ? "bg-amber-400 animate-pulse"
                  : "bg-[#71717A]"
            }`}
          />
          {isApproved ? "Approved" : isPending ? "Pending Review" : "Not Submitted"}
        </span>
      </div>

      {/* Validation Alert */}
      {error && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-500/40 bg-red-950/40 px-4 py-3 text-xs text-red-200"
        >
          {error}
        </div>
      )}

      <div className="mt-5 space-y-5">
        {/* 1. Medical Fitness Declaration Checkbox */}
        <label className="flex items-start gap-3 rounded-2xl border border-[#1F1F24] bg-[#000000] p-4 cursor-pointer transition hover:border-[#A60E13]/50">
          <input
            type="checkbox"
            checked={Boolean(value.declarationAccepted)}
            onChange={(e) => {
              setError(null)
              onChange({
                ...value,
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

        {/* 2. Medical Clearance File Attachment & Preview */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs uppercase text-[#8E8E93]">
              Medical Clearance Certificate (Optional)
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

          {!value.fileName ? (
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
                {isImagePreview && displayPreviewUrl ? (
                  <img
                    src={displayPreviewUrl}
                    alt="Medical clearance preview"
                    className="h-16 w-16 shrink-0 rounded-xl object-cover border border-[#27272E] bg-[#0B0B0D]"
                  />
                ) : (
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-[#A60E13]/40 bg-[#A60E13]/10 font-mono text-xs font-bold uppercase text-[#A60E13]">
                    {value.fileType === "application/pdf" ? "PDF" : "DOC"}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate font-sans text-sm font-semibold text-white">
                    {value.fileName}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-[#8E8E93]">
                    {formatFileSize(value.fileSizeBytes)} · Attached to profile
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

        {/* Status Note (Saved together via Save Profile) */}
        <div className="border-t border-[#1F1F24] pt-3 font-mono text-[11px] text-[#8E8E93]">
          {isPending && value.submittedAt ? (
            <span>
              Submitted on{" "}
              <strong className="text-white">
                {new Date(value.submittedAt).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
              </strong>{" "}
              · Changes will be sent when you click <strong className="text-white">Save Profile</strong>.
            </span>
          ) : (
            <span>
              Your medical clearance declaration and attached document will be sent when you click{" "}
              <strong className="text-white">Save Profile</strong> below.
            </span>
          )}
        </div>
      </div>
    </section>
  )
}
