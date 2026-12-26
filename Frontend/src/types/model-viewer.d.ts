import type { DetailedHTMLProps, HTMLAttributes, CSSProperties } from "react"

export interface ModelViewerJSXAttributes
  extends DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> {
  src?: string
  poster?: string
  alt?: string
  loading?: "auto" | "lazy" | "eager"
  reveal?: "auto" | "manual"
  "camera-controls"?: boolean
  "auto-rotate"?: boolean
  "auto-rotate-delay"?: number | string
  "rotation-per-second"?: string
  "disable-zoom"?: boolean
  "disable-pan"?: boolean
  "touch-action"?: "pan-y" | "pan-x" | "none"
  "camera-orbit"?: string
  "min-camera-orbit"?: string
  "max-camera-orbit"?: string
  "field-of-view"?: string
  "environment-image"?: string
  "skybox-image"?: string
  exposure?: number | string
  "shadow-intensity"?: number | string
  "shadow-softness"?: number | string
  "interaction-prompt"?: "auto" | "none"
  "interaction-prompt-style"?: "wiggle" | "basic"
  ar?: boolean
  style?: CSSProperties & Record<string, string | number | undefined>
}

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "model-viewer": ModelViewerJSXAttributes
    }
  }
}

declare global {
  namespace JSX {
    interface IntrinsicElements {
      "model-viewer": ModelViewerJSXAttributes
    }
  }
}
