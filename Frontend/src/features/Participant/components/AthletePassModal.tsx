import { useState } from "react"
import type { AthleteProfile, UpcomingMatch } from "../../../types/participant"
import { STATIC_ASSETS } from "../../../data/staticAssets"

interface AthletePassModalProps {
  isOpen: boolean
  onClose: () => void
  athlete: AthleteProfile
  match?: UpcomingMatch
  teamName: string
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.lineTo(x + width - radius, y)
  ctx.arcTo(x + width, y, x + width, y + radius, radius)
  ctx.lineTo(x + width, y + height - radius)
  ctx.arcTo(x + width, y + height, x + width - radius, y + height, radius)
  ctx.lineTo(x + radius, y + height)
  ctx.arcTo(x, y + height, x, y + height - radius, radius)
  ctx.lineTo(x, y + radius)
  ctx.arcTo(x, y, x + radius, y, radius)
  ctx.closePath()
}

function loadImageSafe(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!url) return resolve(null)
    const img = new Image()
    img.crossOrigin = "anonymous"
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = url
  })
}

export default function AthletePassModal({
  isOpen,
  onClose,
  athlete,
  teamName,
}: AthletePassModalProps) {
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle")

  if (!isOpen) return null

  const vStatus = athlete.overallVerificationStatus || "not_uploaded"
  const isVerified = vStatus === "verified"

  const verificationConfig = {
    verified: {
      badgeBg: "bg-emerald-500/20",
      badgeBorder: "border-emerald-500/40",
      badgeText: "text-emerald-400",
      icon: "✓",
      label: "IDs Verified & Cleared",
      subLabel: "Official Pitch Clearance · Referee Roll Call Ready",
      cardBorder: "border-emerald-500/60",
      badgeHeader: "Official Collegiate Accreditation",
      headerColor: "text-emerald-400",
      headerBg: "bg-emerald-500/10 border-emerald-500/30",
      canvasBorder: "#10B981",
      canvasBadgeText: "#34D399",
      canvasBadgeBg: "rgba(16, 185, 129, 0.2)",
    },
    under_review: {
      badgeBg: "bg-amber-500/20",
      badgeBorder: "border-amber-500/40",
      badgeText: "text-amber-400",
      icon: "⏳",
      label: "Verification Pending Review",
      subLabel: "Provisional Pass · Academic Office Reviewing ID",
      cardBorder: "border-amber-500/60",
      badgeHeader: "Provisional Accreditation",
      headerColor: "text-amber-400",
      headerBg: "bg-amber-500/10 border-amber-500/30",
      canvasBorder: "#F59E0B",
      canvasBadgeText: "#FBBF24",
      canvasBadgeBg: "rgba(245, 158, 11, 0.2)",
    },
    action_required: {
      badgeBg: "bg-rose-500/20",
      badgeBorder: "border-rose-500/40",
      badgeText: "text-rose-400",
      icon: "⚠️",
      label: "Action Required (Resubmit ID)",
      subLabel: "Pitch Clearance Withheld · Update Documents",
      cardBorder: "border-rose-500/60",
      badgeHeader: "Clearance Pending",
      headerColor: "text-rose-400",
      headerBg: "bg-rose-500/10 border-rose-500/30",
      canvasBorder: "#E11D48",
      canvasBadgeText: "#FDA4AF",
      canvasBadgeBg: "rgba(225, 29, 72, 0.2)",
    },
    not_uploaded: {
      badgeBg: "bg-zinc-500/20",
      badgeBorder: "border-zinc-500/40",
      badgeText: "text-zinc-400",
      icon: "○",
      label: "IDs Not Uploaded",
      subLabel: "Unverified Student Profile · Upload IDs in Settings",
      cardBorder: "border-[#1F1F24]",
      badgeHeader: "Unverified Pass",
      headerColor: "text-zinc-400",
      headerBg: "bg-zinc-500/10 border-zinc-500/30",
      canvasBorder: "#3F3F46",
      canvasBadgeText: "#A1A1AA",
      canvasBadgeBg: "rgba(63, 63, 70, 0.2)",
    },
  }[vStatus] || {
    badgeBg: "bg-zinc-500/20",
    badgeBorder: "border-zinc-500/40",
    badgeText: "text-zinc-400",
    icon: "○",
    label: "IDs Not Uploaded",
    subLabel: "Unverified Student Profile",
    cardBorder: "border-[#1F1F24]",
    badgeHeader: "Unverified Pass",
    headerColor: "text-zinc-400",
    headerBg: "bg-zinc-500/10 border-zinc-500/30",
    canvasBorder: "#3F3F46",
    canvasBadgeText: "#A1A1AA",
    canvasBadgeBg: "rgba(63, 63, 70, 0.2)",
  }

  // QR Code Data Payload for pitch-side roll call check
  const qrDataPayload = JSON.stringify({
    app: "FNCTN",
    athleteId: athlete.id,
    name: `${athlete.firstName} ${athlete.lastName}`,
    university: athlete.university,
    team: teamName,
    jersey: athlete.jerseyNumber,
    pos: athlete.primaryPosition,
    studentId: athlete.studentIdNumber || "EGY-CU-94812",
    status: vStatus,
  })

  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&margin=4&data=${encodeURIComponent(
    qrDataPayload
  )}`

  // Handle saving offline pass: renders high-res PNG and caches in localStorage
  const handleSaveOfflinePass = async () => {
    if (!isVerified) return
    setSaveStatus("saving")

    try {
      // 1. Cache offline athlete pass data in localStorage
      try {
        localStorage.setItem(
          "fnctn_offline_pass",
          JSON.stringify({
            savedAt: new Date().toISOString(),
            athleteId: athlete.id,
            fullName: `${athlete.firstName} ${athlete.lastName}`,
            university: athlete.university,
            team: teamName,
            jerseyNumber: athlete.jerseyNumber,
            primaryPosition: athlete.primaryPosition,
            studentIdNumber: athlete.studentIdNumber || "EGY-2026-0941",
            overallVerificationStatus: vStatus,
            qrPayload: qrDataPayload,
          })
        )
      } catch (storageErr) {
        console.warn("Could not save pass to localStorage:", storageErr)
      }

      // 2. Preload QR code image and standard athlete photo
      const [qrImg, athleteImg] = await Promise.all([
        loadImageSafe(qrImageUrl),
        loadImageSafe(STATIC_ASSETS.athleteAvatar),
      ])

      // 3. Render offscreen high-resolution Canvas (Retina 2x scale: 1040 x 1280)
      const canvas = document.createElement("canvas")
      const width = 520
      const height = 640
      const scale = 2
      canvas.width = width * scale
      canvas.height = height * scale
      const ctx = canvas.getContext("2d")

      if (!ctx) {
        throw new Error("Canvas context not available")
      }

      ctx.scale(scale, scale)

      // Background - Dark Matte
      ctx.fillStyle = "#0A0A0A"
      drawRoundedRect(ctx, 0, 0, width, height, 24)
      ctx.fill()

      // Card outer border with verification status glow
      ctx.strokeStyle = verificationConfig.canvasBorder
      ctx.lineWidth = 3
      drawRoundedRect(ctx, 1.5, 1.5, width - 3, height - 3, 24)
      ctx.stroke()

      // Top Security Ribbon
      const ribbonGrad = ctx.createLinearGradient(0, 0, width, 0)
      ribbonGrad.addColorStop(0, "#A60E13")
      ribbonGrad.addColorStop(0.5, "#FFFFFF")
      ribbonGrad.addColorStop(1, "#A60E13")
      ctx.fillStyle = ribbonGrad
      ctx.fillRect(24, 8, width - 48, 4)

      // Header Badge Pill
      ctx.fillStyle = verificationConfig.canvasBadgeBg
      drawRoundedRect(ctx, (width - 240) / 2, 24, 240, 24, 12)
      ctx.fill()
      ctx.strokeStyle = verificationConfig.canvasBorder
      ctx.lineWidth = 1
      drawRoundedRect(ctx, (width - 240) / 2, 24, 240, 24, 12)
      ctx.stroke()

      ctx.fillStyle = verificationConfig.canvasBadgeText
      ctx.font = "bold 9px monospace"
      ctx.textAlign = "center"
      ctx.fillText(verificationConfig.badgeHeader.toUpperCase(), width / 2, 39)

      // Title
      ctx.fillStyle = "#FFFFFF"
      ctx.font = "bold 20px sans-serif"
      ctx.fillText("ATHLETE MATCH DAY PASS", width / 2, 74)

      // Subtitle
      ctx.fillStyle = "#8E8E93"
      ctx.font = "11px monospace"
      ctx.fillText(
        `License #${athlete.studentIdNumber || "EGY-2026-0941"} · ${verificationConfig.subLabel}`,
        width / 2,
        92
      )

      // Inner Card Box
      const cardY = 110
      const cardH = 210
      ctx.fillStyle = "#141416"
      drawRoundedRect(ctx, 24, cardY, width - 48, cardH, 18)
      ctx.fill()
      ctx.strokeStyle = "#1F1F24"
      ctx.lineWidth = 1.5
      drawRoundedRect(ctx, 24, cardY, width - 48, cardH, 18)
      ctx.stroke()

      // Athlete Photo / Avatar
      const photoX = 42
      const photoY = cardY + 20
      const photoSize = 100

      if (athleteImg) {
        ctx.save()
        ctx.beginPath()
        ctx.arc(photoX + photoSize / 2, photoY + photoSize / 2, photoSize / 2, 0, Math.PI * 2)
        ctx.closePath()
        ctx.clip()
        ctx.drawImage(athleteImg, photoX, photoY, photoSize, photoSize)
        ctx.restore()
        ctx.strokeStyle = "rgba(166, 14, 19, 0.75)"
        ctx.lineWidth = 2.5
        ctx.beginPath()
        ctx.arc(photoX + photoSize / 2, photoY + photoSize / 2, photoSize / 2, 0, Math.PI * 2)
        ctx.stroke()
      } else {
        // Fallback initials box
        ctx.fillStyle = "#1F1F24"
        drawRoundedRect(ctx, photoX, photoY, photoSize, photoSize, 16)
        ctx.fill()
        ctx.fillStyle = "#A60E13"
        ctx.font = "bold 32px sans-serif"
        ctx.textAlign = "center"
        ctx.fillText(
          `${athlete.firstName[0] || "A"}${athlete.lastName[0] || "P"}`,
          photoX + photoSize / 2,
          photoY + 62
        )
      }

      // Jersey number badge on photo
      ctx.fillStyle = "#A60E13"
      ctx.beginPath()
      ctx.arc(photoX + photoSize - 6, photoY + photoSize - 6, 16, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = "#0A0A0A"
      ctx.lineWidth = 2
      ctx.stroke()
      ctx.fillStyle = "#FFFFFF"
      ctx.font = "bold 11px sans-serif"
      ctx.textAlign = "center"
      ctx.fillText(`#${athlete.jerseyNumber}`, photoX + photoSize - 6, photoY + photoSize - 2)

      // Athlete Details (Right of Photo)
      const textX = photoX + photoSize + 18
      ctx.textAlign = "left"

      // Position pill
      ctx.fillStyle = "rgba(0, 0, 0, 0.8)"
      drawRoundedRect(ctx, textX, photoY + 2, 110, 18, 4)
      ctx.fill()
      ctx.fillStyle = "#A60E13"
      ctx.font = "bold 9px monospace"
      ctx.fillText(athlete.primaryPosition.toUpperCase(), textX + 8, photoY + 14)

      // Full Name
      ctx.fillStyle = "#FFFFFF"
      ctx.font = "bold 19px sans-serif"
      ctx.fillText(`${athlete.firstName} ${athlete.lastName}`, textX, photoY + 44)

      // University
      ctx.fillStyle = "rgba(255, 255, 255, 0.85)"
      ctx.font = "12px sans-serif"
      ctx.fillText(athlete.university, textX, photoY + 64)

      // Team Name
      ctx.fillStyle = "#8E8E93"
      ctx.font = "12px monospace"
      ctx.fillText("Team: ", textX, photoY + 84)
      ctx.fillStyle = "#FFFFFF"
      ctx.font = "bold 12px monospace"
      ctx.fillText(teamName, textX + 46, photoY + 84)

      // Verification Status Pill in card
      ctx.fillStyle = verificationConfig.canvasBadgeBg
      drawRoundedRect(ctx, textX, photoY + 98, 180, 22, 6)
      ctx.fill()
      ctx.strokeStyle = verificationConfig.canvasBorder
      ctx.lineWidth = 1
      drawRoundedRect(ctx, textX, photoY + 98, 180, 22, 6)
      ctx.stroke()

      ctx.fillStyle = verificationConfig.canvasBadgeText
      ctx.font = "bold 9px monospace"
      ctx.fillText(
        `${verificationConfig.icon} ${verificationConfig.label.toUpperCase()}`,
        textX + 8,
        photoY + 112
      )

      // White QR Code & Barcode Box
      const qrBoxY = cardY + cardH + 18
      const qrBoxH = 220
      ctx.fillStyle = "#FFFFFF"
      drawRoundedRect(ctx, 24, qrBoxY, width - 48, qrBoxH, 18)
      ctx.fill()

      // Draw QR Image
      const qrImgSize = 120
      const qrImgX = 42
      const qrImgY = qrBoxY + 18
      if (qrImg) {
        ctx.drawImage(qrImg, qrImgX, qrImgY, qrImgSize, qrImgSize)
      } else {
        ctx.fillStyle = "#000000"
        ctx.fillRect(qrImgX, qrImgY, qrImgSize, qrImgSize)
      }

      // QR Text Info (Right of QR)
      const qrTextX = qrImgX + qrImgSize + 18
      ctx.fillStyle = "rgba(0, 0, 0, 0.6)"
      ctx.font = "bold 9px monospace"
      ctx.fillText("REF SCAN FOR PITCH ENTRY", qrTextX, qrImgY + 22)

      ctx.fillStyle = "#000000"
      ctx.font = "bold 16px monospace"
      ctx.fillText(`${athlete.firstName} ${athlete.lastName}`, qrTextX, qrImgY + 48)

      // Status Pill on White Card
      const isCleared = vStatus === "verified"
      ctx.fillStyle = isCleared ? "#D1FAE5" : "#FEF3C7"
      drawRoundedRect(ctx, qrTextX, qrImgY + 62, 105, 20, 4)
      ctx.fill()
      ctx.fillStyle = isCleared ? "#065F46" : "#92400E"
      ctx.font = "bold 10px monospace"
      ctx.fillText(isCleared ? "✓ CLEARED" : vStatus.toUpperCase(), qrTextX + 8, qrImgY + 76)

      ctx.fillStyle = "rgba(0, 0, 0, 0.65)"
      ctx.font = "10px monospace"
      ctx.fillText(`ID: #${athlete.studentIdNumber || "EGY-94812"}`, qrTextX, qrImgY + 104)

      // Barcode lines
      const barcodeY = qrBoxY + 154
      const barcodeStartX = 42
      const barcodeWidth = width - 84
      const barPattern = [3, 1, 4, 2, 1, 3, 2, 4, 1, 2, 3, 1, 4, 2, 1, 3, 1, 4, 2, 3, 1, 2, 4, 1, 3, 2, 1, 4, 3, 1, 2, 4, 1, 3, 2, 4, 1, 2, 3, 1, 4]
      let curBx = barcodeStartX
      ctx.fillStyle = "#000000"
      for (let i = 0; i < barPattern.length && curBx < barcodeStartX + barcodeWidth; i++) {
        const w = barPattern[i] * 2
        if (i % 2 === 0) {
          ctx.fillRect(curBx, barcodeY, w, 28)
        }
        curBx += w + 2
      }

      // Barcode caption
      ctx.fillStyle = "rgba(0, 0, 0, 0.75)"
      ctx.font = "bold 8px monospace"
      ctx.textAlign = "center"
      ctx.fillText(
        `OFFICIAL ROLL CALL BARCODE · #${athlete.studentIdNumber || "EGY-2026-0941"}`,
        width / 2,
        barcodeY + 42
      )

      // Bottom Federation Watermark
      ctx.fillStyle = "#52525B"
      ctx.font = "8px monospace"
      ctx.fillText(
        "FNCTN EGYPTIAN UNIVERSITY SPORTS FEDERATION · OFFICIAL DIGITAL PASS",
        width / 2,
        height - 18
      )

      // 4. Download file as PNG
      canvas.toBlob(
        (blob) => {
          if (blob) {
            const blobUrl = URL.createObjectURL(blob)
            const a = document.createElement("a")
            a.href = blobUrl
            a.download = `FNCTN_Pass_${athlete.firstName}_${athlete.lastName}.png`
            document.body.appendChild(a)
            a.click()
            document.body.removeChild(a)
            setTimeout(() => URL.revokeObjectURL(blobUrl), 4000)
            setSaveStatus("saved")
          } else {
            const dataUrl = canvas.toDataURL("image/png")
            const a = document.createElement("a")
            a.href = dataUrl
            a.download = `FNCTN_Pass_${athlete.firstName}_${athlete.lastName}.png`
            document.body.appendChild(a)
            a.click()
            document.body.removeChild(a)
            setSaveStatus("saved")
          }
        },
        "image/png"
      )
    } catch (err) {
      console.error("Failed to generate offline pass image:", err)
      setSaveStatus("error")
    } finally {
      setTimeout(() => {
        setSaveStatus("idle")
      }, 4000)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-4 backdrop-blur-md">
      <div className="relative max-h-[94vh] w-full max-w-md overflow-y-auto rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-5 sm:p-7 shadow-2xl text-white no-scrollbar">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full border border-[#1F1F24] bg-[#000000] text-[#8E8E93] hover:text-white transition cursor-pointer active:scale-95 z-10"
          aria-label="Close match pass"
        >
          ✕
        </button>

        {/* Digital Accreditation Header */}
        <div className="text-center border-b border-[#1F1F24] pb-4">
          <div
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-mono font-bold uppercase tracking-widest ${verificationConfig.headerBg} ${verificationConfig.headerColor}`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                vStatus === "verified" ? "bg-emerald-400 animate-ping" : "bg-[#A60E13]"
              }`}
            />
            {verificationConfig.badgeHeader}
          </div>
          <h2 className="mt-2 text-xl font-bold font-sans tracking-tight text-white">
            ATHLETE MATCH DAY PASS
          </h2>
          <p className="mt-0.5 text-xs text-[#8E8E93] font-mono">
            License #{athlete.studentIdNumber || "EGY-2026-0941"} · {verificationConfig.subLabel}
          </p>
        </div>

        {/* Main Accreditation ID Card */}
        <div
          className={`mt-5 relative overflow-hidden rounded-2xl border-2 ${verificationConfig.cardBorder} bg-gradient-to-b from-[#1C1C1E] to-[#0A0A0A] p-4 sm:p-5 shadow-2xl`}
        >
          {/* Hologram security ribbon */}
          <div className="absolute top-0 right-0 left-0 h-1.5 bg-gradient-to-r from-[#A60E13] via-white/80 to-[#A60E13]" />

          <div className="flex items-start gap-4">
            <div className="relative shrink-0">
              <img
                src={STATIC_ASSETS.athleteAvatar}
                alt={`${athlete.firstName} ${athlete.lastName}`}
                className="h-20 w-20 sm:h-24 sm:w-24 rounded-full object-cover border-2 border-[#A60E13]/60 ring-2 ring-[#1F1F24] bg-[#0B0B0D] shadow-lg"
              />
              <span className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-[#A60E13] text-[11px] font-black text-white shadow-md border-2 border-[#0A0A0A]">
                #{athlete.jerseyNumber}
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <span className="inline-block rounded bg-[#000000]/70 px-2 py-0.5 font-mono text-[9px] font-bold text-[#A60E13] uppercase">
                {athlete.primaryPosition}
              </span>
              <h3 className="mt-1 font-sans text-lg sm:text-xl font-bold text-white truncate">
                {athlete.firstName} {athlete.lastName}
              </h3>
              <p className="text-xs font-semibold text-white/90 truncate">
                {athlete.university}
              </p>
              <p className="font-mono text-[11px] text-[#8E8E93] truncate">
                Team: <span className="text-white font-bold">{teamName}</span>
              </p>

              {/* Dynamic Verification Status Badge */}
              <div className="mt-2 flex items-center gap-1.5">
                <span
                  className={`flex h-4 w-4 items-center justify-center rounded-full ${verificationConfig.badgeBg} ${verificationConfig.badgeText} text-[10px] font-bold`}
                >
                  {verificationConfig.icon}
                </span>
                <span
                  className={`font-mono text-[10px] font-bold uppercase tracking-wider ${verificationConfig.badgeText}`}
                >
                  {verificationConfig.label}
                </span>
              </div>
            </div>
          </div>

          {/* Scannable 2D QR Code & Barcode for Match Referee Roll Call */}
          <div className="mt-4 rounded-xl bg-white p-3.5 text-black">
            <div className="flex items-center gap-3">
              <img
                src={qrImageUrl}
                alt="Referee Roll Call QR"
                className="h-20 w-20 shrink-0 rounded-lg border border-black/10 bg-white"
                loading="eager"
              />
              <div className="min-w-0 flex-1">
                <span className="block font-mono text-[9px] font-bold uppercase tracking-wider text-black/60">
                  REF SCAN FOR PITCH ENTRY
                </span>
                <p className="font-mono text-xs font-black tracking-tight text-black mt-0.5 truncate">
                  {athlete.firstName} {athlete.lastName}
                </p>
                <div className="mt-1 flex items-center gap-1.5">
                  <span
                    className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase ${
                      vStatus === "verified"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {vStatus === "verified" ? "✓ CLEARED" : vStatus.toUpperCase()}
                  </span>
                  <span className="font-mono text-[9px] text-black/60">
                    #{athlete.studentIdNumber || "EGY-94812"}
                  </span>
                </div>
              </div>
            </div>

            {/* High-contrast pitch check-in barcode */}
            <div className="mt-3 pt-2.5 border-t border-black/10">
              <div className="h-7 w-full bg-[repeating-linear-gradient(90deg,#000_0px,#000_2px,transparent_2px,transparent_4px,#000_4px,#000_7px,transparent_7px,transparent_9px,#000_9px,#000_13px,transparent_13px,transparent_15px)] rounded" />
              <div className="mt-1 flex w-full items-center justify-between font-mono text-[8px] font-bold tracking-widest text-black/80">
                <span>OFFICIAL ROLL CALL BARCODE</span>
                <span>{athlete.studentIdNumber || "EGY-2026-0941"}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
          {isVerified ? (
            <button
              type="button"
              onClick={handleSaveOfflinePass}
              disabled={saveStatus === "saving"}
              className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white transition active:scale-95 shadow-md cursor-pointer disabled:opacity-75 ${
                saveStatus === "saved"
                  ? "bg-emerald-600 hover:bg-emerald-500 shadow-emerald-900/30"
                  : saveStatus === "error"
                  ? "bg-amber-600 hover:bg-amber-500 shadow-amber-900/30"
                  : "bg-[#A60E13] hover:bg-[#BF1218] shadow-[#A60E13]/30"
              }`}
            >
              {saveStatus === "saving" ? (
                <>
                  <span className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Generating Pass...</span>
                </>
              ) : saveStatus === "saved" ? (
                <>
                  <span>✓ Pass Saved &amp; Downloaded!</span>
                </>
              ) : saveStatus === "error" ? (
                <>
                  <span>⚠️ Saved to Offline Storage</span>
                </>
              ) : (
                <>
                  <span>Save Offline Pass</span>
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                  >
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
                  </svg>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              disabled
              className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#27272A] bg-[#141416] px-4 py-2.5 text-xs font-mono font-bold uppercase tracking-wider text-[#71717A] cursor-not-allowed select-none"
              title="Official pitch pass download is locked until your university ID documents are verified."
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
              <span>Download Locked (Unverified)</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] items-center justify-center rounded-xl border border-[#1F1F24] bg-[#000000] px-5 py-2.5 font-mono text-xs text-white hover:border-[#A60E13] hover:text-[#A60E13] transition cursor-pointer"
          >
            Close
          </button>
        </div>
        {!isVerified && (
          <p className="mt-2 text-center font-mono text-[10px] text-[#8E8E93]">
            🔒 Pass download is restricted to athletes with approved ID verification.
          </p>
        )}
      </div>
    </div>
  )
}

