/**
 * FNCTN Single Source of Truth — Egyptian Universities & Academic Years
 * Consumed by AthleteOnboarding, ProfileSettingsView, ManageTeamsView, and constants.
 * All names are concise (< 150 chars) for full backend schema compatibility.
 */

export const EGYPTIAN_UNIVERSITIES: readonly string[] = [
  // Public Universities
  "Cairo University",
  "Ain Shams University",
  "Alexandria University",
  "Helwan University",
  "Mansoura University",
  "Assiut University",
  "Zagazig University",
  "Tanta University",
  "Benha University",
  "Suez Canal University",
  "Menoufia University",
  "Minia University",
  "Fayoum University",
  "Beni-Suef University",
  "South Valley University",
  "Aswan University",
  "Port Said University",
  "Kafrelsheikh University",
  "Damanhour University",
  "Sohag University",
  "Al-Azhar University",

  // Private & International Universities
  "American University in Cairo (AUC)",
  "German University in Cairo (GUC)",
  "German International University (GIU)",
  "British University in Egypt (BUE)",
  "Arab Academy for Science, Technology & Maritime Transport (AASTMT)",
  "Misr International University (MIU)",
  "Misr University for Science and Technology (MUST)",
  "Modern Sciences and Arts University (MSA)",
  "Future University in Egypt (FUE)",
  "New Giza University (NGU)",
  "Nile University",
  "Badr University in Cairo (BUC)",
  "ESLSCA University Egypt",
  "French University in Egypt (UFE)",
  "Egyptian Russian University (ERU)",
  "Pharos University in Alexandria (PUA)",
  "Delta University for Science and Technology",
  "6th of October University (O6U)",
  "Modern University for Technology and Information (MTI)",
  "Nahda University in Beni Suef (NUB)",
  "Sinai University",
  "Horus University in Egypt (HUE)",

  // National (Ahlia) & Research Universities
  "Egypt-Japan University of Science and Technology (E-JUST)",
  "Zewail City of Science and Technology",
  "Galala University",
  "King Salman International University (KSIU)",
  "Alamein International University (AIU)",
  "New Mansoura University",

  // New Administrative Capital (NAC) International Branch Campuses
  "University of Hertfordshire in Egypt (GAF)",
  "Coventry University Egypt (The Knowledge Hub)",
  "University of Prince Edward Island Cairo (UofCanada)",
  "Toronto Metropolitan University Cairo (UofCanada)",
  "European Universities in Egypt (EUE — University of London / UCLan)",
] as const

export const OTHER_UNIVERSITY_OPTION = "Other / Unlisted"

/**
 * Undergraduate Academic Years (Postgraduate intentionally excluded).
 */
export const ACADEMIC_YEAR_OPTIONS: readonly { value: string; label: string }[] = [
  { value: "None", label: "None" },
  { value: "Freshman (Year 1)", label: "Freshman (Year 1)" },
  { value: "Sophomore (Year 2)", label: "Sophomore (Year 2)" },
  { value: "Junior (Year 3)", label: "Junior (Year 3)" },
  { value: "Senior (Year 4)", label: "Senior (Year 4)" },
  { value: "Senior (Year 5)", label: "Senior (Year 5 - Eng / Pharm / Med)" },
] as const
