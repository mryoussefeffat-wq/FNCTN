import { useEffect, useRef, useState } from "react"
import { noirMascot, noirModelUrl } from "../data/staticAssets"

interface NoirMascotStageProps {
  className?: string
}

/**
 * Interactive 360° 3D showcase stage for Noir (#07), FNCTN's official black panther mascot.
 * Uses `@google/model-viewer` dynamically imported on client mount so it never blocks
 * initial page load, with `noirMascot` PNG as instant poster and WebGL fallback.
 */
export default function NoirMascotStage({ className = "" }: NoirMascotStageProps) {
  const viewerRef = useRef<HTMLElement | null>(null)
  const [viewerReady, setViewerReady] = useState(false)
  const [modelFailed, setModelFailed] = useState(false)

  // Dynamically load @google/model-viewer on client mount
  useEffect(() => {
    let active = true
    import("@google/model-viewer")
      .then(() => {
        if (active) setViewerReady(true)
      })
      .catch(() => {
        if (active) setModelFailed(true)
      })
    return () => {
      active = false
    }
  }, [])

  // Graceful fallback if WebGL context or GLB load fails
  useEffect(() => {
    const el = viewerRef.current
    if (!el) return
    const handleError = () => setModelFailed(true)
    el.addEventListener("error", handleError)
    return () => {
      el.removeEventListener("error", handleError)
    }
  }, [viewerReady])

  return (
    <div className={`relative mx-auto w-full max-w-[460px] select-none ${className}`}>
      <div className="relative flex h-[340px] sm:h-[420px] md:h-[480px] flex-col overflow-hidden rounded-3xl border border-[#1F1F24] bg-gradient-to-b from-[#0B0B0D] via-[#070709] to-[#000000] shadow-2xl">
        {/* Top Crimson Accent Hairline */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-10 top-0 z-20 h-px bg-gradient-to-r from-transparent via-[#A60E13]/85 to-transparent"
        />

        {/* Soft Crimson Radial Spotlight behind Noir */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0"
          style={{
            background:
              "radial-gradient(circle at 50% 45%, rgba(166, 14, 19, 0.36) 0%, rgba(166, 14, 19, 0.14) 34%, rgba(11, 11, 13, 0) 68%)",
          }}
        />

        {/* Subtle White/Gray Rim Glow Behind Silhouette so Matte Black Fur Pops */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 z-0 h-56 w-56 sm:h-72 sm:w-72 -translate-x-1/2 -translate-y-[52%] rounded-full"
          style={{
            background:
              "radial-gradient(circle, rgba(255, 255, 255, 0.13) 0%, rgba(180, 180, 192, 0.06) 44%, rgba(0, 0, 0, 0) 72%)",
          }}
        />

        {/* Subtle Arena Halo Ring */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 z-0 h-56 w-56 sm:h-64 sm:w-64 -translate-x-1/2 -translate-y-[52%] rounded-full border border-white/10"
        />

        {/* Top Minimal Label Pills */}
        <div className="pointer-events-none relative z-20 flex items-center justify-between gap-2 px-4 pt-4 sm:px-6 sm:pt-5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#A60E13]/50 bg-[#A60E13]/15 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-white backdrop-blur-md">
            <span className="h-1.5 w-1.5 rounded-full bg-[#A60E13]" />
            NOIR · #07
          </span>
          <span className="rounded-full border border-[#27272E] bg-[#0B0B0D]/90 px-2.5 py-1 font-mono text-[9px] font-bold uppercase tracking-widest text-[#8E8E93] backdrop-blur-md">
            OFFICIAL FNCTN MASCOT
          </span>
        </div>

        {/* Dark Arena Pedestal Ring (#0B0B0D / #17171B) beneath Noir */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-10 sm:bottom-11 z-0 flex flex-col items-center"
        >
          <div className="h-9 w-56 sm:w-68 rounded-[100%] border border-[#27272E] bg-gradient-to-b from-[#17171B] to-[#0B0B0D] shadow-[0_0_32px_rgba(166,14,19,0.28)] flex items-center justify-center">
            <div className="h-4 w-44 sm:w-52 rounded-[100%] border border-[#A60E13]/45 bg-[#0B0B0D]/90" />
          </div>
        </div>

        {/* 3D Interactive Model Canvas (or Graceful PNG Fallback) */}
        <div className="relative z-10 flex-1 w-full">
          {!modelFailed ? (
            <model-viewer
              ref={viewerRef as never}
              src={noirModelUrl}
              poster={noirMascot}
              alt="Noir #07 — Official FNCTN Collegiate Sports Mascot 3D Model"
              loading="eager"
              reveal="auto"
              camera-controls
              auto-rotate
              auto-rotate-delay="0"
              rotation-per-second="18deg"
              disable-zoom
              disable-pan
              touch-action="pan-y"
              min-camera-orbit="auto 70deg auto"
              max-camera-orbit="auto 95deg auto"
              camera-orbit="0deg 82deg 105%"
              environment-image="neutral"
              exposure="1.25"
              shadow-intensity="1"
              shadow-softness="0.8"
              interaction-prompt="none"
              className="h-full w-full cursor-grab active:cursor-grabbing outline-none"
              style={{
                width: "100%",
                height: "100%",
                backgroundColor: "transparent",
                "--poster-color": "transparent",
                "--progress-bar-color": "#A60E13",
                "--progress-bar-height": "2px",
                "--progress-mask": "transparent",
              }}
            >
              {/* Custom subtle crimson loading bar slot */}
              <div
                slot="progress-bar"
                className="pointer-events-none absolute inset-x-12 bottom-3 h-0.5 overflow-hidden rounded-full bg-[#1F1F24]"
              >
                <div className="h-full w-1/2 animate-pulse rounded-full bg-[#A60E13]" />
              </div>
            </model-viewer>
          ) : (
            <div className="flex h-full w-full items-center justify-center pb-8">
              <img
                src={noirMascot}
                alt="Noir #07 — Official FNCTN Collegiate Sports Mascot"
                draggable={false}
                className="h-[240px] sm:h-[320px] w-auto object-contain animate-noir-float drop-shadow-[0_20px_26px_rgba(0,0,0,0.92)] pointer-events-none"
              />
            </div>
          )}
        </div>

        {/* Subtle Custom Interaction Hint Pill */}
        <div className="pointer-events-none relative z-20 flex items-center justify-center pb-3.5 sm:pb-4">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#27272E] bg-[#0B0B0D]/90 px-3 py-1 font-mono text-[10px] font-semibold tracking-wider text-[#D1D1D6] backdrop-blur-md shadow-md">
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="text-[#A60E13]"
            >
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <polyline points="21 3 21 9 15 9" />
            </svg>
            <span>Drag to rotate 360°</span>
          </span>
        </div>
      </div>
    </div>
  )
}
