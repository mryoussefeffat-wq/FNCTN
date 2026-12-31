/**
 * Centralized public social links for FNCTN.
 * Override via Vite env vars `VITE_INSTAGRAM_URL` and `VITE_INSTAGRAM_HANDLE`.
 */

export const INSTAGRAM_HANDLE =
  (import.meta.env.VITE_INSTAGRAM_HANDLE as string | undefined)?.trim() || "@fnctn.eg"

export const INSTAGRAM_URL =
  (import.meta.env.VITE_INSTAGRAM_URL as string | undefined)?.trim() ||
  "https://www.instagram.com/fnctn.eg/"
