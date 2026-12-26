/**
 * FNCTN Static Local Asset Registry
 * All placeholder, fallback, and shared images are statically ES-imported from
 * `Frontend/src/assets/` so Vite validates file casing at build time and bundles
 * them cleanly for Vercel deployments.
 */

import stadiumHeroImg from "../assets/placeholders/stadium-hero.jpg"
import athleteAvatarImg from "../assets/placeholders/athlete-avatar.jpg"
import tournamentFootballImg from "../assets/placeholders/tournament-football.svg"
import tournamentPadelImg from "../assets/placeholders/tournament-padel.svg"
import tournamentBasketballImg from "../assets/placeholders/tournament-basketball.svg"
import tournamentDefaultImg from "../assets/placeholders/tournament-default.svg"
import noirMascotImg from "../assets/mascot/noir-3d-render.png"
import noirModelFile from "../assets/mascot/noir-3d.glb"

export const noirMascot = noirMascotImg
export const noirModelUrl = noirModelFile

export const STATIC_ASSETS = {
  stadiumHero: stadiumHeroImg,
  athleteAvatar: athleteAvatarImg,
  tournamentFootball: tournamentFootballImg,
  tournamentPadel: tournamentPadelImg,
  tournamentBasketball: tournamentBasketballImg,
  tournamentDefault: tournamentDefaultImg,
  noirMascot: noirMascotImg,
  noirModelUrl: noirModelFile,
} as const

/**
 * Returns the appropriate bundled local fallback banner for a tournament sport.
 */
export function getTournamentFallbackImage(sport?: string): string {
  const s = (sport || "").toLowerCase()
  if (s.includes("football") || s.includes("soccer") || s.includes("futsal")) {
    return STATIC_ASSETS.tournamentFootball
  }
  if (s.includes("padel") || s.includes("tennis") || s.includes("squash")) {
    return STATIC_ASSETS.tournamentPadel
  }
  if (s.includes("basketball")) {
    return STATIC_ASSETS.tournamentBasketball
  }
  return STATIC_ASSETS.tournamentDefault
}

/**
 * Centralized landing page platform stats displayed in the About FNCTN section.
 */
export interface PlatformStatItem {
  value: string
  label: string
  sublabel: string
}

export const LANDING_PLATFORM_STATS: PlatformStatItem[] = [
  {
    value: "16+",
    label: "Universities",
    sublabel: "Unified league standings",
  },
  {
    value: "1,500+",
    label: "Athletes",
    sublabel: "Verified competition IDs",
  },
  {
    value: "45+",
    label: "Scouts",
    sublabel: "Direct scouting trials",
  },
]
