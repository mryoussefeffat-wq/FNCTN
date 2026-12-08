# FNCTN: Complete API Endpoint Specifications & Performance Guide

This specification defines the complete REST API contract for the FNCTN Egyptian Collegiate Sports Platform. It bridges the frontend interface requirements documented in [`frontend-data-models.md`](file:///c:/Users/user/Desktop/Freelancing/FNCTN/FNCTN/Docs/Technical/frontend-data-models.md), the performance and caching tiers in [`api_design_perf.md`](file:///c:/Users/user/Desktop/Freelancing/FNCTN/FNCTN/Docs/Technical/api_design_perf.md), and the backend database schema in [`db.sql`](file:///c:/Users/user/Desktop/Freelancing/FNCTN/FNCTN/Backend/src/database/db.sql).

---

## Architecture & Design Principles

1. **Standardized Response Envelope**:
   - Success: Direct resource payload or object with standard pagination metadata (`page`, `limit`, `totalCount`).
   - Error: Standardized RFC 7807 problem details: `{ "detail": "Human readable error", "code": "ERROR_CODE", "errors": [] }`.
2. **Freshness Tiers & Caching**:
   - **Tier A (Real-Time / 0–5s / No-Cache)**: Live match scores, controller clock, roll calls. Uses optimistic UI and cache bypass / short polling / SSE.
   - **Tier B (Short Cache / 1–2 min)**: Team rosters, tournament queues, student IDs, talent directory. Invalidated on mutation actions.
   - **Tier C (Long Cache / 10 min)**: Landing showcase, university directories, static rules and sponsor metadata.
3. **Data Types & Enventions**:
   - Standard ISO 8601 UTC timestamps (`YYYY-MM-DDTHH:mm:ssZ`).
   - Primary identifiers formatted as UUID strings (`gen_random_uuid()`).
   - Monetary amounts in Egyptian Pounds (EGP).
   - Strict `camelCase` keys across JSON contracts.

---

## Table of Contents

1. [Domain 1: Public & Showcase Service](#domain-1-public--showcase-service)
2. [Domain 2: Authentication & Onboarding Service](#domain-2-authentication--onboarding-service)
3. [Domain 3: Participant (Athlete) & Teams Service](#domain-3-participant-athlete--teams-service)
4. [Domain 4: Tournament Organizer Service](#domain-4-tournament-organizer-service)
5. [Domain 5: University Admin & Scouting Service](#domain-5-university-admin--scouting-service)
6. [Domain 6: Platform Admin Service](#domain-6-platform-admin-service)
7. [Frontend Data-Fetching & Mutation Implementation Plan](#frontend-data-fetching--mutation-implementation-plan)

---

## Domain 1: Public & Showcase Service

### 1.1 `GET /api/public/landing`
Fetches featured collegiate championships, partner brand sponsors, and fan amenities displayed on the landing page (`/`).

- **Auth & Role**: Public (Unauthenticated)
- **Database Tables**: `tournaments`, `tournament_sponsors`, `tournament_fan_services`
- **Trigger**: Page Mount
- **Frequency & Caching**: **Tier C (Cache 10 min)**. Cache shared globally on CDN/Edge or React Query `staleTime: 10 * 60 * 1000`.
- **Optimization Strategy**: Server-side cache; small aggregated payload trimming (omits full brackets, schedules, and rosters).
- **Request Parameters**: None.
- **Response (`200 OK`)**:
  ```json
  {
    "featuredTournaments": [
      {
        "id": "e4b2d184-7c98-4c01-a1b7-d1a293849102",
        "title": "Egyptian Collegiate Football Cup 2026",
        "sport": "Football",
        "statusCategory": "live",
        "startDate": "2026-10-15T09:00:00Z",
        "endDate": "2026-10-28T21:00:00Z",
        "venue": "Cairo University Stadium",
        "city": "Giza",
        "coverImageUrl": "https://images.unsplash.com/photo-1508098682722-e99c43a406b2",
        "teamsCount": 16,
        "sponsor": {
          "name": "Red Bull Egypt",
          "badge": "REDBULL",
          "logoUrl": "https://cdn.fnctn.eg/sponsors/redbull.png"
        },
        "fanServices": [
          { "icon": "🍔", "label": "Food Trucks" },
          { "icon": "🎧", "label": "Live DJ Sets" }
        ]
      }
    ]
  }
  ```

> *Note: Fan Hub endpoints (`/hub`, `/hub/tournament/:id`, `/hub/tournament/:id/match/:matchId`) are marked DEACTIVATED for current MVP release and will be introduced in spectator phases.*

---

## Domain 2: Authentication & Onboarding Service

### 2.1 `POST /api/auth/register`
Step 1 of registration: creates credential identity and returns temporary session token for the onboarding questionnaire.

- **Auth & Role**: Public (Unauthenticated)
- **Database Tables**: `users`
- **Trigger**: User Action (Submit Step 1 Sign Up Form)
- **Frequency & Caching**: No Cache. Single-shot mutation.
- **Optimization Strategy**: Client-side form pre-validation (RFC email regex, 8+ character password check).
- **Request Body**:
  ```json
  {
    "email": "omar.hassan@eng.cu.edu.eg",
    "password": "SecurePassword2026!"
  }
  ```
- **Response (`201 Created`)**:
  ```json
  {
    "userId": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
    "email": "omar.hassan@eng.cu.edu.eg",
    "tempToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "nextStep": "onboarding"
  }
  ```

### 2.2 `POST /api/athlete/onboarding`
Step 2 of registration: creates athlete profile, associates chosen university and sport disciplines, and issues full session tokens.

- **Auth & Role**: Authenticated (`tempToken` or `Bearer accessToken`)
- **Database Tables**: `athlete_profiles`, `users`
- **Trigger**: User Action (Submit Onboarding Questionnaire)
- **Frequency & Caching**: No Cache. Single-shot mutation.
- **Optimization Strategy**: Optimistic UI transition into Dashboard; update local user auth state.
- **Request Body**:
  ```json
  {
    "firstName": "Omar",
    "lastName": "Hassan",
    "phoneNumber": "+20 100 123 4567",
    "gender": "Male",
    "age": 21,
    "sports": ["Football"],
    "university": "Cairo University",
    "bio": "Sophomore forward. Focused on collegiate tournaments."
  }
  ```
- **Response (`200 OK`)**:
  ```json
  {
    "profileId": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
    "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "refreshToken": "dGhpcy1pcy1hLXZhbGlkLXJlZnJlc2g...",
    "profile": {
      "firstName": "Omar",
      "lastName": "Hassan",
      "email": "omar.hassan@eng.cu.edu.eg",
      "phoneNumber": "+20 100 123 4567",
      "gender": "Male",
      "age": 21,
      "sports": ["Football"],
      "university": "Cairo University",
      "bio": "Sophomore forward. Focused on collegiate tournaments."
    }
  }
  ```

### 2.3 `POST /api/auth/login`
Authenticates user credentials and returns JWT bearer tokens and profile role flags.

- **Auth & Role**: Public (Unauthenticated)
- **Database Tables**: `users`
- **Trigger**: User Action (Submit Login Form)
- **Frequency & Caching**: No Cache. Single-shot mutation.
- **Optimization Strategy**: Store tokens in secure storage (cookie / localStorage) and sync user context state.
- **Request Body**:
  ```json
  {
    "email": "omar.hassan@eng.cu.edu.eg",
    "password": "Password123!"
  }
  ```
- **Response (`200 OK`)**:
  ```json
  {
    "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "refreshToken": "dGhpcy1pcy1hLXZhbGlkLXJlZnJlc2g...",
    "user": {
      "id": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
      "email": "omar.hassan@eng.cu.edu.eg",
      "fullName": "Omar Hassan",
      "role": "participant",
      "universityId": "uni-cairo-uuid",
      "isOnboardingComplete": true
    }
  }
  ```

### 2.4 `GET /api/auth/me`
Retrieves current authenticated user's session profile and active roles.

- **Auth & Role**: Authenticated (`Bearer accessToken`)
- **Database Tables**: `users`
- **Trigger**: App Initialization / Page Refresh
- **Frequency & Caching**: **Tier B (Cache 2 min)**. Validated in memory.
- **Optimization Strategy**: Cache in global AuthProvider state; re-fetch on window focus or token refresh.
- **Response (`200 OK`)**: Matches `user` object in 2.3.

### 2.5 `POST /api/auth/forgot-password` & `POST /api/auth/reset-password`
Handles self-service password recovery.

- **Auth & Role**: Public
- **Trigger**: User Action
- **Frequency & Caching**: No Cache. Rate-limited to prevent abuse (max 5 requests per IP per hour).
- **Optimization Strategy**: Immediate user feedback with generic success message (avoids account enumeration).

---

## Domain 3: Participant (Athlete) & Teams Service

### 3.1 `GET /api/athlete/dashboard`
Personalized command center for the student-athlete displaying upcoming match schedules, active team summary, and urgent verification alerts.

- **Auth & Role**: Authenticated (`ATHLETE` / `participant`)
- **Database Tables**: `users`, `athlete_profiles`, `matches`, `teams`, `team_members`
- **Trigger**: Page Mount
- **Frequency & Caching**: **Tier B (Cache 1–2 min)**. Auto re-fetch on window focus.
- **Optimization Strategy**: Aggregated single-query endpoint; returns relative countdown strings and only the athlete's next upcoming fixtures (capped at 5).
- **Response (`200 OK`)**:
  ```json
  {
    "athlete": {
      "id": "usr-omar-hassan",
      "fullName": "Omar Hassan",
      "university": "Cairo University",
      "verificationStatus": "verified"
    },
    "upcomingMatches": [
      {
        "id": "match-semis-01",
        "tournamentTitle": "Egyptian Collegiate Football Cup 2026",
        "round": "Semi-Final",
        "dateTime": "2026-10-27T16:00:00Z",
        "countdownText": "Tomorrow in 18 hrs",
        "venue": "Cairo University Stadium",
        "pitch": "Pitch 1",
        "rollCallTime": "15:15",
        "opponentTeam": "AUC Titans",
        "opponentUniversity": "American University in Cairo",
        "opponentLogo": "https://cdn.fnctn.eg/teams/auc-titans.png",
        "jerseyColor": "Red / Home Kit"
      }
    ],
    "activeTeamSummary": {
      "id": "tm-cairo-wolves",
      "name": "Cairo Wolves",
      "code": "CAI-782",
      "membersCount": 11,
      "verifiedCount": 11
    },
    "alerts": [
      {
        "id": "alt-01",
        "type": "match_roll_call",
        "title": "Mandatory Match Roll Call",
        "message": "Bring your physical National ID to Pitch 1 check-in desk at 15:15.",
        "severity": "urgent",
        "actionTarget": "profile"
      }
    ]
  }
  ```

### 3.2 `GET /api/athlete/profile`
Fetches complete athlete profile including academic credentials, physical parameters, and document verification status.

- **Auth & Role**: Authenticated (`ATHLETE`)
- **Database Tables**: `users`, `athlete_profiles`
- **Trigger**: Page Mount
- **Frequency & Caching**: **Tier B (Cache 2 min)**.
- **Optimization Strategy**: Excludes sensitive full raw image binary data (serves pre-signed CDN preview URLs).

### 3.3 `PUT /api/athlete/profile`
Updates athlete's editable biometric and academic parameters.

- **Auth & Role**: Authenticated (`ATHLETE`)
- **Trigger**: User Action (Save Profile Changes)
- **Frequency & Caching**: No Cache. Invalidate `['athlete', 'profile']` and `['athlete', 'dashboard']`.
- **Optimization Strategy**: Optimistic UI update in the React form.
- **Request Body**:
  ```json
  {
    "faculty": "Faculty of Engineering",
    "academicYear": "Year 2 (Sophomore)",
    "studentIdNumber": "ENG-2024-0891",
    "nationalIdNumber": "30309150102938",
    "primaryPosition": "Striker (ST)",
    "jerseyNumber": 9,
    "dominantFoot": "Right",
    "heightCm": 182,
    "weightKg": 76,
    "bio": "Focused striker with collegiate championship goals."
  }
  ```
- **Response (`200 OK`)**: Updated profile object.

### 3.4 `POST /api/athlete/documents`
Uploads official student accreditation card or National ID scans.

- **Auth & Role**: Authenticated (`ATHLETE`)
- **Database Tables**: `users` (updates `student_id_card_url`, `national_id_front_url`, `national_id_back_url`, `verification_status`)
- **Trigger**: User Action (Select/Upload File)
- **Frequency & Caching**: No Cache. Mutation triggers status change to `"under_review"` / `"PENDING"`.
- **Optimization Strategy**: Client-side image compression prior to upload (max 10MB limit); upload directly to Supabase storage bucket via pre-signed URL or multipart stream.
- **Request Body**: `multipart/form-data` with `documentType` (`"student_id"` | `"national_id_front"` | `"national_id_back"`) and `file`.
- **Response (`200 OK`)**:
  ```json
  {
    "documentType": "student_id",
    "fileUrl": "https://cdn.fnctn.eg/docs/student-id-omar.jpg",
    "verificationStatus": "under_review"
  }
  ```

### 3.5 `GET /api/teams`
Fetches all teams the athlete belongs to (with squad rosters and tournament applications) plus a list of open tournaments accepting registrations.

- **Auth & Role**: Authenticated (`ATHLETE`)
- **Database Tables**: `teams`, `team_members`, `users`, `tournaments`, `tournament_teams`
- **Trigger**: Page Mount
- **Frequency & Caching**: **Tier B (Cache 1–2 min)**. Invalidate immediately on team create/join/leave.
- **Optimization Strategy**: Load team member list in unified payload to avoid N+1 requests per squad.
- **Response (`200 OK`)**: Contains `teams` array and `openTournaments` array (per section 3.3 in `frontend-data-models.md`).

### 3.6 `POST /api/teams`
Creates a new team squad and automatically assigns the creator as `Captain`.

- **Auth & Role**: Authenticated (`ATHLETE`)
- **Database Tables**: `teams`, `team_members`
- **Trigger**: User Action (Submit Create Team Modal)
- **Frequency & Caching**: No Cache. Invalidate `['teams']` and `['athlete', 'dashboard']`.
- **Optimization Strategy**: Generates a guaranteed-unique 6-character invitation code (e.g., `"CAI-782"`).
- **Request Body**:
  ```json
  {
    "name": "Cairo Wolves FC",
    "sport": "Football",
    "university": "Cairo University",
    "color": "#A60E13"
  }
  ```
- **Response (`201 Created`)**: Created team object with member list containing the captain.

### 3.7 `POST /api/teams/join`
Enrolls an athlete into an existing team squad using the 6-character invite code.

- **Auth & Role**: Authenticated (`ATHLETE`)
- **Database Tables**: `team_members`, `teams`
- **Trigger**: User Action (Submit Join Code)
- **Frequency & Caching**: No Cache. Invalidate `['teams']`.
- **Optimization Strategy**: Atomic verification ensuring team is not at maximum capacity and user is not already enrolled.
- **Request Body**: `{ "code": "CAI-782" }`
- **Response (`200 OK`)**: Joined team details.

### 3.8 `POST /api/teams/:id/leave`
Removes the athlete from a team.

- **Auth & Role**: Authenticated (`ATHLETE` member of team; non-captains or captains with successor)
- **Database Tables**: `team_members` (sets `status = 'FORMER'`, `left_at = NOW()`)
- **Trigger**: User Action (Confirm Leave Modal)
- **Frequency & Caching**: No Cache. Invalidate `['teams']`.

### 3.9 `POST /api/tournaments/:id/apply`
Registers a team delegation into a collegiate championship.

- **Auth & Role**: Authenticated (`ATHLETE` with `Captain` role on selected team)
- **Database Tables**: `tournament_teams`, `tournament_rosters`
- **Trigger**: User Action (Confirm Application & Legal Disclaimer)
- **Frequency & Caching**: No Cache. Invalidate `['teams']`.
- **Optimization Strategy**: Validates team eligibility criteria (minimum roster size, university match, verified members).
- **Request Body**:
  ```json
  {
    "teamId": "tm-cairo-wolves",
    "captainCertified": true
  }
  ```
- **Response (`201 Created`)**:
  ```json
  {
    "applicationId": "app-8192-uuid",
    "tournamentId": "e4b2d184-7c98-4c01-a1b7-d1a293849102",
    "teamId": "tm-cairo-wolves",
    "status": "applied",
    "submittedAt": "2026-10-13T23:45:00Z"
  }
  ```

---

## Domain 4: Tournament Organizer Service

### 4.1 `GET /api/organizer/dashboard`
Director command center: lists all tournaments owned by the organizer, registered squads, revenue statistics, and pending accreditation review tasks.

- **Auth & Role**: Authenticated (`ORGANIZER` or `ADMIN`)
- **Database Tables**: `tournaments`, `tournament_teams`, `payments`, `users`
- **Trigger**: Page Mount
- **Frequency & Caching**: **Tier B (Cache 1–2 min)**.
- **Optimization Strategy**: Aggregates pending verification counts and financial sum metrics in a single query.
- **Response (`200 OK`)**:
  ```json
  {
    "organizerCommittee": "Cairo Collegiate Sports Federation",
    "tournaments": [
      {
        "id": "tourn-giza-spring-2026",
        "title": "Giza Universities Spring Cup 2026",
        "sport": "Football",
        "status": "upcoming",
        "startDate": "2026-11-01T09:00:00Z",
        "endDate": "2026-11-15T21:00:00Z",
        "venue": "Cairo University Stadium Complex",
        "enrolledTeamsCount": 8,
        "maxTeams": 16,
        "entryFeeEgp": 1500,
        "collectedFeesEgp": 12000,
        "totalExpectedFeesEgp": 24000,
        "pendingVerificationsCount": 3
      }
    ]
  }
  ```

### 4.2 `POST /api/organizer/tournaments`
Creates a brand new tournament.

- **Auth & Role**: Authenticated (`ORGANIZER` or `ADMIN`)
- **Database Tables**: `tournaments`, `venues`, `pitches`
- **Trigger**: User Action (Submit Create Tournament Form)
- **Frequency & Caching**: No Cache. Invalidate `['organizer', 'tournaments']`.
- **Request Body**:
  ```json
  {
    "title": "Giza Universities Spring Cup 2026",
    "sport": "Football",
    "universityLeague": "Egyptian Collegiate Athletic League (ECAL)",
    "startDate": "2026-11-01T09:00:00Z",
    "endDate": "2026-11-15T21:00:00Z",
    "venue": "Cairo University Stadium Complex",
    "pitchName": "Main Stadium Pitch",
    "maxTeams": 16,
    "entryFeeEgp": 1500,
    "paymentInstructions": "InstaPay transfer to 01012345678 (Cairo Uni Athletic Dept)."
  }
  ```
- **Response (`201 Created`)**: Created tournament object.

### 4.3 `GET /api/organizer/tournaments/:id/setup` & `PUT /api/organizer/tournaments/:id/setup`
Inspects and modifies match rules, presenting sponsor branding, and fan amenities.

- **Auth & Role**: Authenticated (`ORGANIZER` owner of tournament)
- **Database Tables**: `tournaments`, `tournament_sponsors`, `tournament_fan_services`
- **Trigger**: Page Mount (GET), User Action (PUT)
- **Frequency & Caching**: **Tier B (Cache 2 min)**. Invalidate `['tournament', id, 'setup']` on PUT.
- **Optimization Strategy**: Nested atomic update for sponsors and fan services within a single database transaction.

### 4.4 `GET /api/organizer/tournaments/:id/review`
Verification Desk queue: pending entry fee payment receipts and individual athlete student cards awaiting match clearance.

- **Auth & Role**: Authenticated (`ORGANIZER` owner of tournament)
- **Database Tables**: `payments`, `tournament_teams`, `teams`, `users`, `athlete_profiles`
- **Trigger**: Page Mount
- **Frequency & Caching**: **Tier B (Cache 1–2 min)**.
- **Optimization Strategy**: Return lightweight image thumbnails in the queue; load high-res scans on-demand in modal view.

### 4.5 `PUT /api/organizer/payments/:id/review`
Approves or rejects team entry fee payment proof slips.

- **Auth & Role**: Authenticated (`ORGANIZER`)
- **Database Tables**: `payments` (updates `status`, `rejection_reason`), `tournament_teams` (updates `approval_status`)
- **Trigger**: User Action (Approve / Reject Button)
- **Frequency & Caching**: No Cache. Invalidate `['organizer', 'review', tournamentId]`.
- **Optimization Strategy**: Optimistic removal of the reviewed item from the queue list.
- **Request Body**:
  ```json
  {
    "status": "paid",
    "rejectionReason": null
  }
  ```

### 4.6 `PUT /api/organizer/player-reviews/:id/review`
Approves or rejects athlete ID cards at tournament level.

- **Auth & Role**: Authenticated (`ORGANIZER`)
- **Trigger**: User Action (Approve / Reject Button)
- **Frequency & Caching**: No Cache. Invalidate `['organizer', 'review', tournamentId]`.

### 4.7 `GET /api/organizer/matches/:id/live`
Match Day Controller state: pitch-side check-in roster, active stopwatch clock, current score, and logged match events.

- **Auth & Role**: Authenticated (`ORGANIZER` / Match Official)
- **Database Tables**: `matches`, `match_rosters`, `match_events`, `teams`, `users`
- **Trigger**: Page Mount + Continuous Polling/SSE (Interval every 3–5 seconds)
- **Frequency & Caching**: **Tier A (No Cache / Real-Time)**. Must always return fresh state.
- **Optimization Strategy**: If tab is hidden (`document.visibilityState === 'hidden'`), pause polling; use lightweight payload containing only delta seconds and events.

### 4.8 `PUT /api/organizer/matches/:id/roll-call`
Pitch-side roll call check-in: mark player present or no-show.

- **Auth & Role**: Authenticated (`ORGANIZER` / Match Official)
- **Database Tables**: `match_rosters`
- **Trigger**: User Action (Toggle check-in switch / button)
- **Frequency & Caching**: **Tier A (No Cache)**.
- **Optimization Strategy**: Optimistic UI toggle immediately on click; rollback if request fails.
- **Request Body**: `{ "playerId": "usr-omar-hassan", "status": "present" }`

### 4.9 `POST /api/organizer/matches/:id/events`
Logs a goal, yellow card, red card, or player substitution.

- **Auth & Role**: Authenticated (`ORGANIZER` / Match Official)
- **Database Tables**: `match_events`, `matches` (updates score atomically if type is `"goal"`)
- **Trigger**: User Action (Submit Event Modal)
- **Frequency & Caching**: **Tier A (No Cache)**.
- **Optimization Strategy**: Instant score recalculation in Controller; returns new scores and event record ID.
- **Request Body**:
  ```json
  {
    "type": "goal",
    "team": "teamA",
    "playerName": "Omar Hassan (#9)",
    "minute": 74,
    "details": "Header into top-right corner"
  }
  ```
- **Response (`200 OK`)**:
  ```json
  {
    "matchId": "7a3e9c11-1254-46f9-b883-82a17019f2a9",
    "scoreA": 2,
    "scoreB": 1,
    "eventLoggedId": "evt-goal-74"
  }
  ```

### 4.10 `PUT /api/organizer/matches/:id/clock` & `POST /api/organizer/matches/:id/end`
Controls the official pitch clock (start, pause, reset, switch half) and concludes the fixture.

- **Auth & Role**: Authenticated (`ORGANIZER` / Match Official)
- **Database Tables**: `matches` (updates `clock_base_seconds`, `clock_started_at`, `status = 'FULLTIME'`, `winner_team_id`)
- **Trigger**: User Action
- **Frequency & Caching**: **Tier A (No Cache)**.
- **Optimization Strategy**: Server records UTC start timestamp; client calculates running timer using `baseSeconds + (Date.now() - startedAt)` to prevent client clock drift.

---

## Domain 5: University Admin & Scouting Service

### 5.1 `GET /api/university/students`
Dean of Students & Athletic Affairs registrar queue for verifying student cards against university enrollment records.

- **Auth & Role**: Authenticated (`UNI_ADMIN` with matching `university_id`)
- **Database Tables**: `users`, `athlete_profiles`, `universities`
- **Trigger**: Page Mount + Filter Change (`status`, `search`)
- **Frequency & Caching**: **Tier B (Cache 1–2 min)**.
- **Optimization Strategy**: Server-side pagination (`page=1&limit=20`); load student and national ID images on-demand.
- **Response (`200 OK`)**:
  ```json
  {
    "universityId": "uni-cairo-uuid",
    "universityName": "Cairo University",
    "pendingCount": 14,
    "students": [
      {
        "id": "stu-rev-01",
        "studentName": "Omar Hassan",
        "studentAcademicId": "ENG-2024-0891",
        "nationalIdNumber": "30309150102938",
        "faculty": "Faculty of Engineering",
        "academicYear": "Year 2",
        "primarySport": "Football",
        "avatarUrl": "https://images.unsplash.com/photo-1534528741775-53994a69daeb",
        "studentIdCardUrl": "https://cdn.fnctn.eg/docs/student-id-omar.jpg",
        "nationalIdFrontUrl": "https://cdn.fnctn.eg/docs/nid-front-omar.jpg",
        "nationalIdBackUrl": "https://cdn.fnctn.eg/docs/nid-back-omar.jpg",
        "submittedAt": "2026-10-12T14:20:00Z",
        "status": "pending"
      }
    ]
  }
  ```

### 5.2 `PUT /api/university/students/:id/clearance`
Registrar official clearance decision (verify or reject student card).

- **Auth & Role**: Authenticated (`UNI_ADMIN`)
- **Database Tables**: `users` (updates `verification_status`, `rejection_reason`)
- **Trigger**: User Action (Approve / Reject Action)
- **Frequency & Caching**: No Cache. Invalidate `['university', 'students']`.
- **Optimization Strategy**: Optimistic removal of the reviewed card from the active queue.
- **Request Body**:
  ```json
  {
    "status": "approved"
  }
  // OR Rejection:
  {
    "status": "rejected",
    "rejectionReason": "Expired Student ID Card (Must be valid for current 2026 academic year)."
  }
  ```

### 5.3 `GET /api/university/teams` & `PUT /api/university/teams/:id/clearance`
Dean athletic desk: reviews campus teams seeking official university endorsement to enter tournaments.

- **Auth & Role**: Authenticated (`UNI_ADMIN`)
- **Database Tables**: `teams`, `tournament_teams`, `universities`, `team_members`
- **Trigger**: Page Mount (GET), User Action (PUT)
- **Frequency & Caching**: **Tier B (Cache 1–2 min)**.
- **Optimization Strategy**: Auto-generates unique university endorsement certificate permit code (e.g., `"DEAN-ATH-829104"`) upon approval.

### 5.4 `GET /api/scout/athletes`
Searchable athlete talent directory for university coaches and pro scouts.

- **Auth & Role**: Authenticated (`SCOUT`, `UNI_ADMIN`, or `ADMIN`)
- **Database Tables**: `athlete_profiles`, `users`, `scout_bookmarks`
- **Trigger**: Debounced Input (350ms) + Filter Toggle (`sport`, `position`, `minGoals`)
- **Frequency & Caching**: **Tier B (Cache 1–2 min)**.
- **Optimization Strategy**: Debounce user text searches (350ms) to reduce server load; paginate at 20 items per page; trim full profile bio down to 100 characters in listing cards.
- **Response (`200 OK`)**:
  ```json
  {
    "totalAthletesCount": 42,
    "page": 1,
    "limit": 20,
    "athletes": [
      {
        "id": "usr-omar-hassan",
        "fullName": "Omar Hassan",
        "university": "Cairo University",
        "sport": "Football",
        "primaryPosition": "Striker (ST)",
        "age": 21,
        "heightCm": 182,
        "dominantFoot": "Right",
        "avatarUrl": "https://images.unsplash.com/photo-1534528741775-53994a69daeb",
        "stats": {
          "matchesPlayed": 8,
          "goalsOrPoints": 11,
          "assists": 4,
          "mvpAwards": 3
        },
        "isBookmarked": true
      }
    ]
  }
  ```

### 5.5 `POST /api/scout/bookmarks`
Saves an athlete to the scout's shortlist with private evaluation notes.

- **Auth & Role**: Authenticated (`SCOUT`)
- **Database Tables**: `scout_bookmarks`
- **Trigger**: User Action (Bookmark Icon Click)
- **Frequency & Caching**: No Cache. Invalidate `['scout', 'athletes']`.
- **Optimization Strategy**: Optimistic bookmark toggle on the athlete card.
- **Request Body**:
  ```json
  {
    "athleteId": "usr-omar-hassan",
    "notes": "Fast sprint acceleration; exceptional heading accuracy."
  }
  ```

---

## Domain 6: Platform Admin Service

### 6.1 `GET /api/admin/dashboard`
Executive telemetry: platform metrics, active championships, database & storage status, and recent security audit logs.

- **Auth & Role**: Authenticated (`ADMIN`)
- **Database Tables**: `users`, `tournaments`, `matches`, `payments`, `audit_logs`
- **Trigger**: Page Mount
- **Frequency & Caching**: **Tier B (Cache 1–2 min)**.
- **Optimization Strategy**: Single aggregated SQL query for counts; limit audit logs to the 10 most recent entries.

### 6.2 `GET /api/admin/users`
Paginated user governance directory with filtering by role (`participant`, `organizer`, `university`, `scout`, `admin`) and account status.

- **Auth & Role**: Authenticated (`ADMIN`)
- **Database Tables**: `users`, `universities`
- **Trigger**: Page Mount + Filter / Pagination Change
- **Frequency & Caching**: **Tier B (Cache 1–2 min)**.
- **Optimization Strategy**: Standard pagination (`page=1&limit=25`); search indexed by `email` and `full_name`.

### 6.3 `PUT /api/admin/users/:id/role` & `PUT /api/admin/users/:id/status`
Modifies user permissions or suspends accounts with disciplinary audit logging.

- **Auth & Role**: Authenticated (`ADMIN`)
- **Database Tables**: `users`, `audit_logs`
- **Trigger**: User Action (Submit Role / Suspend Modal)
- **Frequency & Caching**: No Cache. Invalidate `['admin', 'users']`.
- **Optimization Strategy**: Disciplinary action automatically revokes active JWT refresh sessions and creates an audit record.
- **Request Body (`/status`)**:
  ```json
  {
    "status": "suspended",
    "reason": "Repeated submission of forged student accreditation documents."
  }
  ```

---

## Summary Matrix: Endpoints, Triggers & Caching Strategy

| Service / Domain | Method | Endpoint Path | Role | Trigger Type | Freshness Tier & Caching | Key Optimization Strategy |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Public** | `GET` | `/api/public/landing` | Public | Page Mount | Tier C (10 min cache) | Static cache / Edge CDN, trimmed payload |
| **Auth** | `POST` | `/api/auth/register` | Public | User Action | No Cache | Client validation, rate limiting |
| **Auth** | `POST` | `/api/athlete/onboarding` | User | User Action | No Cache | Optimistic UI, token issuance |
| **Auth** | `POST` | `/api/auth/login` | Public | User Action | No Cache | Single-shot, token cookie/storage |
| **Auth** | `GET` | `/api/auth/me` | User | Mount / Focus | Tier B (2 min cache) | In-memory session context |
| **Athlete** | `GET` | `/api/athlete/dashboard` | Athlete | Page Mount | Tier B (1–2 min cache) | Aggregated single call, capped fixtures |
| **Athlete** | `GET` | `/api/athlete/profile` | Athlete | Page Mount | Tier B (2 min cache) | Excludes raw image binary, CDN links |
| **Athlete** | `PUT` | `/api/athlete/profile` | Athlete | User Action | No Cache | Optimistic UI update, form invalidation |
| **Athlete** | `POST` | `/api/athlete/documents` | Athlete | User Action | No Cache | Client image compression, direct upload |
| **Teams** | `GET` | `/api/teams` | Athlete | Page Mount | Tier B (1–2 min cache) | Unified squad & tournament payload |
| **Teams** | `POST` | `/api/teams` | Athlete | User Action | No Cache | Unique 6-character invite code generation |
| **Teams** | `POST` | `/api/teams/join` | Athlete | User Action | No Cache | Atomic capacity & duplicate check |
| **Teams** | `POST` | `/api/teams/:id/leave` | Athlete | User Action | No Cache | Soft delete member row, cache invalidate |
| **Tournaments** | `POST` | `/api/tournaments/:id/apply` | Captain | User Action | No Cache | Eligibility validation, disclaimer cert |
| **Organizer** | `GET` | `/api/organizer/dashboard` | Organizer | Page Mount | Tier B (1–2 min cache) | Single query financial & team count rollup |
| **Organizer** | `POST` | `/api/organizer/tournaments` | Organizer | User Action | No Cache | Invalidate organizer tournament list |
| **Organizer** | `GET` | `/api/organizer/tournaments/:id/setup` | Organizer | Page Mount | Tier B (2 min cache) | Lazy-loaded configuration tabs |
| **Organizer** | `PUT` | `/api/organizer/tournaments/:id/setup` | Organizer | User Action | No Cache | Transactional update for sponsors & rules |
| **Organizer** | `GET` | `/api/organizer/tournaments/:id/review` | Organizer | Page Mount | Tier B (1–2 min cache) | Lightweight thumbnails in review queue |
| **Organizer** | `PUT` | `/api/organizer/payments/:id/review` | Organizer | User Action | No Cache | Optimistic item removal from queue |
| **Organizer** | `PUT` | `/api/organizer/player-reviews/:id/review`| Organizer | User Action | No Cache | Optimistic item removal from queue |
| **Match Day** | `GET` | `/api/organizer/matches/:id/live` | Official | Mount + Interval | **Tier A (Real-time / 3–5s)** | Tab visibility check, score delta payload |
| **Match Day** | `PUT` | `/api/organizer/matches/:id/roll-call` | Official | User Action | **Tier A (Real-time)** | Optimistic check-in toggle button |
| **Match Day** | `POST` | `/api/organizer/matches/:id/events` | Official | User Action | **Tier A (Real-time)** | Atomic score update on goal, disable button |
| **Match Day** | `PUT` | `/api/organizer/matches/:id/clock` | Official | User Action | **Tier A (Real-time)** | Server UTC anchor timestamp calculation |
| **Match Day** | `POST` | `/api/organizer/matches/:id/end` | Official | User Action | **Tier A (Real-time)** | Conclude match, set winner ID |
| **University** | `GET` | `/api/university/students` | Uni Admin | Page Mount + Search | Tier B (1–2 min cache) | Paginated (20/page), on-demand card view |
| **University** | `PUT` | `/api/university/students/:id/clearance` | Uni Admin | User Action | No Cache | Optimistic queue removal, cache invalidate |
| **University** | `GET` | `/api/university/teams` | Uni Admin | Page Mount | Tier B (1–2 min cache) | Unified roster clearance view |
| **University** | `PUT` | `/api/university/teams/:id/clearance` | Uni Admin | User Action | No Cache | Auto-generate unique official permit code |
| **Scouting** | `GET` | `/api/scout/athletes` | Scout/Uni | Debounced + Filter | Tier B (1–2 min cache) | 350ms debounce, 20/page pagination |
| **Scouting** | `POST` | `/api/scout/bookmarks` | Scout | User Action | No Cache | Optimistic star/bookmark toggle |
| **Admin** | `GET` | `/api/admin/dashboard` | Admin | Page Mount | Tier B (1–2 min cache) | Metric counts aggregation, last 10 logs |
| **Admin** | `GET` | `/api/admin/users` | Admin | Page Mount + Filter | Tier B (1–2 min cache) | Paginated (25/page), indexed search |
| **Admin** | `PUT` | `/api/admin/users/:id/role` | Admin | User Action | No Cache | Audit logging, session revocation |
| **Admin** | `PUT` | `/api/admin/users/:id/status` | Admin | User Action | No Cache | Disciplinary status update with reason |

---

## Frontend Data-Fetching & Mutation Implementation Plan

### Step 1: Type Generation & API Client Foundation
- Export standardized TypeScript interfaces matching request/response schemas in `Frontend/src/types/`.
- Create a centralized, lightweight HTTP client (`Frontend/src/services/apiClient.ts`) that handles:
  - Base URL configuration (`VITE_API_URL` or fallback to `/api`).
  - Automatic `Authorization: Bearer <token>` injection from auth storage.
  - Automatic 401 handling (refresh token rotation or redirect to `/login`).
  - Standard error extraction.

### Step 2: TanStack Query (React Query) / Custom Caching Hooks
- Standardize queries and mutations using designated query keys:
  - `['public', 'landing']` (`staleTime: 10 * 60 * 1000`)
  - `['athlete', 'dashboard']` (`staleTime: 2 * 60 * 1000`)
  - `['athlete', 'profile']` (`staleTime: 2 * 60 * 1000`)
  - `['teams']` (`staleTime: 2 * 60 * 1000`)
  - `['organizer', 'dashboard']` (`staleTime: 2 * 60 * 1000`)
  - `['organizer', 'match', matchId, 'live']` (`staleTime: 0`, `refetchInterval: 3000`)
  - `['university', 'students', { page, status, search }]` (`staleTime: 60 * 1000`)
  - `['scout', 'athletes', { page, sport, position, search }]` (`staleTime: 60 * 1000`)

### Step 3: Backend Domain Services (FastAPI Layering)
Organized under `Backend/src/Services/` following the existing architectural pattern:
1. `Services/Authentication/` (Complete existing auth routes to support athlete onboarding & UUID schemas)
2. `Services/Athlete/` (Dashboard, profile update, document uploads)
3. `Services/Teams/` (Team creation, join codes, roster management, tournament applications)
4. `Services/Tournaments/` (Organizer dashboard, tournament setup, verification desk)
5. `Services/Matches/` (Match day live controller, roll calls, score events, clock)
6. `Services/University/` (Student ID verification queue, team endorsements)
7. `Services/Scouting/` (Talent directory, bookmarks)
8. `Services/Admin/` (System metrics, user management)
