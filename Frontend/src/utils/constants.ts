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

export const UPCOMING_GAMES = [
  { sport: "Basketball", a: "AUC", b: "GUC", time: "18:30", day: "Today" },
  { sport: "Padel", a: "BUE", b: "Ain Shams", time: "10:00", day: "Tomorrow" },
  { sport: "Football", a: "Helwan", b: "MSA", time: "16:00", day: "Sat 11" },
]

export const LEAGUE_TABLES: Record<string, [string, number, number, number][]> =
  {
    Football: [
      ["Cairo University", 24, 8, 1],
      ["AUC", 21, 7, 2],
      ["Ain Shams", 17, 5, 4],
      ["GUC", 15, 4, 4],
      ["MSA", 12, 3, 6],
      ["Helwan", 9, 2, 7],
      ["BUE", 4, 1, 8],
    ],
    Basketball: [
      ["AUC", 18, 9, 1],
      ["GUC", 16, 8, 2],
      ["Cairo University", 12, 6, 4],
      ["BUE", 10, 5, 5],
      ["Ain Shams", 8, 4, 6],
      ["MSA", 4, 2, 8],
      ["Helwan", 2, 1, 9],
    ],
    Padel: [
      ["GUC", 15, 5, 0],
      ["MSA", 12, 4, 1],
      ["AUC", 9, 3, 2],
      ["BUE", 6, 2, 3],
      ["Cairo University", 3, 1, 4],
      ["Ain Shams", 3, 1, 4],
      ["Helwan", 0, 0, 5],
    ],
  }
