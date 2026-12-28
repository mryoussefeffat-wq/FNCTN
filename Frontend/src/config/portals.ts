/**
 * Centralized Multi-Portal Configuration Registry.
 * Drives reusable login screens, route guards, post-login redirects, and
 * future-ready onboarding for University and Scouting portals with zero auth core changes.
 */

import type { AuthUser, CanonicalRole, PortalType } from "../types/api"

export interface PortalConfig {
  id: PortalType
  enabled: boolean
  label: string
  badge: string
  subtitle: string
  description: string
  loginPath: string
  homePath: string
  allowedRoles: readonly CanonicalRole[]
  allowSelfSignup: boolean
  signupPath?: string
  emailPlaceholder: string
  submitLabel: string
  footerNote: string
}

export const PORTALS: Record<PortalType, PortalConfig> = {
  athlete: {
    id: "athlete",
    enabled: true,
    label: "Athlete Portal",
    badge: "Student-Athlete Arena",
    subtitle: "Athlete Portal",
    description:
      "Sign in to access your digital match pass, university credentials, and tournament schedule.",
    loginPath: "/login/athlete",
    homePath: "/athlete",
    allowedRoles: ["ATHLETE"],
    allowSelfSignup: true,
    signupPath: "/signup/athlete",
    emailPlaceholder: "you@university.edu.eg",
    submitLabel: "Sign In to Athlete Portal",
    footerNote: "Egyptian Collegiate Sports Network",
  },
  staff: {
    id: "staff",
    enabled: true,
    label: "Staff Portal",
    badge: "Authorized Personnel Only",
    subtitle: "Staff Portal",
    description:
      "Sign in with your authorized FNCTN Staff account to access Committee Pitch Tools.",
    loginPath: "/login/staff",
    homePath: "/staff",
    allowedRoles: ["ORGANIZER", "ADMIN"],
    allowSelfSignup: false,
    emailPlaceholder: "staff@fnctn.eg",
    submitLabel: "Sign In to Staff Portal",
    footerNote: "Protected by FNCTN Role-Based Access Control · Invite-Only",
  },
  university: {
    id: "university",
    enabled: false,
    label: "University Directorate",
    badge: "Institutional Registrar Portal",
    subtitle: "University Portal",
    description:
      "Sign in with your institutional registrar account to manage campus student-athlete clearance.",
    loginPath: "/login/university",
    homePath: "/university",
    allowedRoles: ["UNI_ADMIN", "ADMIN"],
    allowSelfSignup: false,
    emailPlaceholder: "registrar@university.edu.eg",
    submitLabel: "Sign In to University Portal",
    footerNote: "Invite-Only Institutional Access · Coming Soon",
  },
  scout: {
    id: "scout",
    enabled: false,
    label: "Scouting Portal",
    badge: "Verified Talent Scouts",
    subtitle: "Scouting Portal",
    description:
      "Sign in with your accredited scout account to browse verified collegiate athlete profiles.",
    loginPath: "/login/scout",
    homePath: "/scout",
    allowedRoles: ["SCOUT", "ADMIN"],
    allowSelfSignup: false,
    emailPlaceholder: "scout@club.eg",
    submitLabel: "Sign In to Scouting Portal",
    footerNote: "Invite-Only Scouting Network · Coming Soon",
  },
}

export function userHasAnyRole(
  user: AuthUser | null | undefined,
  allowedRoles: readonly CanonicalRole[],
): boolean {
  if (!user || !Array.isArray(user.roles)) return false
  return user.roles.some((r) => allowedRoles.includes(r))
}

export function canUserAccessPortal(
  user: AuthUser | null | undefined,
  portalId: PortalType,
): boolean {
  const cfg = PORTALS[portalId]
  return userHasAnyRole(user, cfg.allowedRoles)
}

export function getHomePathForPortal(
  portalId: PortalType,
  user?: AuthUser | null,
): string {
  if (portalId === "athlete") {
    if (user && user.roles.includes("ATHLETE") && !user.isOnboardingComplete) {
      return "/athlete/onboarding"
    }
    return PORTALS.athlete.homePath
  }
  const cfg = PORTALS[portalId]
  return cfg.enabled ? cfg.homePath : "/"
}

export function getDefaultHomeForUser(user: AuthUser | null | undefined): string {
  if (!user) return "/"
  if (user.activePortal && PORTALS[user.activePortal]) {
    return getHomePathForPortal(user.activePortal, user)
  }
  if (userHasAnyRole(user, ["ORGANIZER", "ADMIN"])) return PORTALS.staff.homePath
  if (userHasAnyRole(user, ["ATHLETE"])) {
    return user.isOnboardingComplete ? PORTALS.athlete.homePath : "/athlete/onboarding"
  }
  if (userHasAnyRole(user, ["UNI_ADMIN"]) && PORTALS.university.enabled) {
    return PORTALS.university.homePath
  }
  if (userHasAnyRole(user, ["SCOUT"]) && PORTALS.scout.enabled) {
    return PORTALS.scout.homePath
  }
  return "/"
}
