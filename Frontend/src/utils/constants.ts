/**
 * Shared media assets and reference constants for FNCTN frontend.
 */
import { STATIC_ASSETS } from "../data/staticAssets"
import {
  EGYPTIAN_UNIVERSITIES,
  OTHER_UNIVERSITY_OPTION,
} from "../data/egyptianUniversities"

export const STANDARD_ATHLETE_AVATAR = STATIC_ASSETS.athleteAvatar
export const STANDARD_TEAM_LOGO = "/standard-team-crest.svg"
export const STANDARD_UNIVERSITY_LOGO = "/standard-university-crest.svg"

export const PLAYER_IMAGE = STANDARD_ATHLETE_AVATAR

export const PITCH_IMAGE = STATIC_ASSETS.tournamentFootball

export const CROWD_IMAGE = STATIC_ASSETS.stadiumHero

export const POPULAR_SPORTS = [
  "Football",
  "Basketball",
  "Padel",
  "Tennis",
  "Volleyball",
  "Swimming",
  "Track & Field",
  "Handball",
  "Squash",
  "CrossFit",
]

export const UNIVERSITIES = [
  ...EGYPTIAN_UNIVERSITIES,
  OTHER_UNIVERSITY_OPTION,
]
