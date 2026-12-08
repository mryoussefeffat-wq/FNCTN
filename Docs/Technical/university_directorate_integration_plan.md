# FNCTN University Directorate Backend Integration Plan

This plan outlines the architecture, data-fetching strategies, API contracts, and implementation steps to connect the entire **University Directorate** module to the FastAPI + Supabase backend.

It strictly adheres to:
- [`Docs/Technical/frontend-data-models.md`](file:///c:/Users/user/Desktop/Freelancing/FNCTN/FNCTN/Docs/Technical/frontend-data-models.md#5-university-admin--scouter-data-models) (Section 5: University Admin)
- [`Docs/Technical/api_specifications.md`](file:///c:/Users/user/Desktop/Freelancing/FNCTN/FNCTN/Docs/Technical/api_specifications.md#domain-5-university-admin--scouting-service) (Domain 5: University Admin & Scouting Service)
- [`Docs/Technical/api_design_perf.md`](file:///c:/Users/user/Desktop/Freelancing/FNCTN/FNCTN/Docs/Technical/api_design_perf.md) & [`.agents/rules/api-rules.md`](file:///c:/Users/user/Desktop/Freelancing/FNCTN/FNCTN/.agents/rules/api-rules.md)
- [`.agents/rules/react-vite-dev.md`](file:///c:/Users/user/Desktop/Freelancing/FNCTN/FNCTN/.agents/rules/react-vite-dev.md)

---

## 1. Directorate Scope & Component Architecture

```mermaid
graph TD
    App[App.tsx] -->|viewMode = university| UAC[UniversityAdminContainer]
    
    subgraph Data Hooks & Services
        USQ[useStudentQueue] --> US[universityService.ts]
        UUT[useUniversityTeams] --> US
        US --> API[FastAPI /api/university/*]
    end

    UAC --> UDV[UniversityDashboardView]
    UAC --> SIV[StudentIdVerificationView]
    UAC --> TAV[TeamApprovalsView]

    SIV --> SIIM[StudentIdInspectModal]
    SIV --> SRM[StudentRejectModal]
    TAV --> TCM[TeamClearanceModal]
```

The University Directorate comprises three primary views and three interactive review modals:
1. **University Dashboard Overview** (`UniversityDashboardView.tsx`):
   - Institution accreditation profile and crest badge.
   - 4 Live KPI metrics (Pending Student IDs, Team Permits Pending, Total Verified Athletes, Endorsed Teams).
   - Urgent Student ID Queue preview (top 3 pending reviews).
   - Team Tournament Endorsements preview (top 3 squads).
2. **Student ID & National ID Desk** (`StudentIdVerificationView.tsx`):
   - Full student verification queue.
   - Multi-field search (Name, Academic ID, 14-digit National ID, Faculty).
   - Status filters (`all`, `pending`, `approved`, `rejected`) and Faculty filter.
   - Document inspection & clearance actions.
3. **Student Review Modals**:
   - `StudentIdInspectModal.tsx`: Dual document visualizer (Student ID card + National ID front/back with zoom).
   - `StudentRejectModal.tsx`: Rejection with quick-preset reasons and custom registrar notes.
4. **Team Representation Endorsement Desk** (`TeamApprovalsView.tsx`):
   - Intercollegiate delegation tournament clearance requests.
   - Search by team name, sport, tournament, or team captain.
   - Status filters (`all`, `pending`, `approved`, `rejected`) and Sport filter.
   - Verification ratio indicator (e.g. `6 / 7 Verified`).
5. **Team Clearance Modal** (`TeamClearanceModal.tsx`):
   - Full team squad audit: captain info, enrolled status of each athlete.
   - Official university permit code generator/input (`DEAN-ATH-XXXXXX`).
   - Approval & Denial endorsement actions.

---

## 2. API Endpoint Specifications & Performance Contracts

As required by [`.agents/rules/api-rules.md`](file:///c:/Users/user/Desktop/Freelancing/FNCTN/FNCTN/.agents/rules/api-rules.md), each endpoint defines its trigger, caching tier, and optimization strategy:

| Endpoint | Method | Trigger | Frequency & Caching | Optimization Strategy |
| :--- | :--- | :--- | :--- | :--- |
| `/api/university/directory` | `GET` | Page Mount (Onboarding) | **Tier C (10 min)** (`cacheTags: ["university", "directory"]`) | Edge cached, small payload (id, name, city, logo). |
| `/api/university/students` | `GET` | Page Mount + Filter Change | **Tier B (2 min)** (`cacheTags: ["university", "students"]`) | Scoped by `university_id`, paginated, document images lazy loaded. |
| `/api/university/students/:id/clearance` | `PUT` | User Action (Approve / Reject) | **Tier A (No Cache)** | Optimistic removal/status update, invalidates `["university", "students"]`. |
| `/api/university/teams` | `GET` | Page Mount + Filter Change | **Tier B (2 min)** (`cacheTags: ["university", "teams"]`) | Scoped by `university_id`, includes member verification flags. |
| `/api/university/teams/:id/clearance` | `PUT` | User Action (Issue Permit / Deny) | **Tier A (No Cache)** | Auto-generated official permit code, invalidates `["university", "teams"]`. |
| `/api/university/onboarding` | `POST` | User Action (Submit Step 2) | **Tier A (No Cache)** | Clears cache, binds admin session to university. |

---

## 3. Data Models & Normalization Adapters

### A. Student Review Item Mapping
```typescript
// Backend Model (types/api.ts -> StudentReviewQueueItem)
{
  id: string,
  studentName: string,
  studentAcademicId: string,
  nationalIdNumber: string,
  faculty: string,
  academicYear: string,
  primarySport: string,
  avatarUrl: string,
  studentIdCardUrl: string,
  nationalIdFrontUrl?: string,
  nationalIdBackUrl?: string,
  submittedAt: string,
  status: "pending" | "approved" | "rejected",
  rejectionReason?: string
}

// UI Presentation Model (types/universityAdmin.ts -> UniversityStudentReview)
// Adds: universityId, verifiedAt
```

### B. Team Representation Item Mapping
```typescript
// Backend Model (types/api.ts -> UniversityTeamApprovalItem)
{
  id: string,
  teamName: string,
  teamLogoUrl: string,
  sport: string,
  targetTournamentTitle: string,
  captainName: string,
  captainEmail: string,
  status: "pending" | "approved" | "rejected",
  officialPermitCode?: string,
  rejectionReason?: string,
  teamMembers: [
    { studentId: string, name: string, jerseyNumber: number, position: string, faculty: string, isEnrolledVerified: boolean }
  ]
}

// UI Presentation Model (types/universityAdmin.ts -> UniversityTeamClearance)
// Maps: teamMembers -> roster, adds targetTournamentId, submittedAt
```

---

## 4. Implementation Steps

### Phase 1: Backend Repository & Route Refinements
1. **`supaBase_universityRepository.py`**:
   - In `get_student_queue(university_id, status=None)`:
     - Query `users` + `athlete_profiles` belonging to `university_id`.
     - Include all clearance statuses (`PENDING`, `APPROVED`, `REJECTED`) so the frontend filters work seamlessly.
     - Calculate accurate `pendingCount` (`status == "pending"`).
   - In `update_student_clearance(student_id, status, rejection_reason)`:
     - Persist `verification_status` (`APPROVED` or `REJECTED`) and `rejection_reason` on `users`.
   - In `get_university_teams(university_id)`:
     - Query `teams` + `tournament_teams` + `team_members` for `university_id` with fallback.
   - In `update_team_clearance(team_id, status, official_permit_code, rejection_reason)`:
     - Persist `approval_status` and `official_permit_code` on `tournament_teams`.

### Phase 2: Frontend Data Services & Custom Hooks
1. **`Frontend/src/services/universityService.ts`**:
   - Ensure `fetchStudentQueue(universityId, status)` and `fetchUniversityTeams(universityId)` pass query parameters and handle caching with `mockFallback`.
2. **`Frontend/src/hooks/useStudentQueue.ts`**:
   - Refactor to accept `universityId?: string | null`.
   - Provide `students: UniversityStudentReview[]`, `pendingCount: number`, `reviewStudent(...)`.
   - Implement optimistic status update for both approval and rejection.
3. **`Frontend/src/hooks/useUniversityTeams.ts`** (New Hook):
   - Accept `universityId?: string | null`.
   - Query `fetchUniversityTeams(universityId)`.
   - Provide `endorseTeam(teamId, status, permitCode, rejectionReason)` with optimistic update.
4. **`Frontend/src/utils/universityAdapters.ts`** (New Adapter):
   - `mapApiStudentToReview(item, universityId): UniversityStudentReview`
   - `mapApiTeamToClearance(item, universityId): UniversityTeamClearance`

### Phase 3: Connect Container & Child Views
1. **`UniversityAdminContainer.tsx`**:
   - Replace static `useState(MOCK_STUDENT_REVIEWS)` and `useState(MOCK_TEAM_CLEARANCES)` with live `useStudentQueue` and `useUniversityTeams`.
   - Compute real-time dashboard KPIs:
     - `pendingStudentCount`: from `useStudentQueue.pendingCount`
     - `pendingTeamCount`: from `useUniversityTeams` pending teams
     - `verifiedAthletesCount`: students with `status === "approved"`
     - `endorsedTeamsCount`: teams with `status === "approved"`
   - Pass real clearance handlers to `StudentIdVerificationView`, `TeamApprovalsView`, and the three modals.
2. **`StudentIdVerificationView.tsx` & Modals**:
   - Bind "Approve" button and `StudentRejectModal` submit to `reviewStudent()`.
   - Update team roster verification status optimistically when a student card is approved.
3. **`TeamApprovalsView.tsx` & `TeamClearanceModal.tsx`**:
   - Bind "Issue Official Delegation Permit" and "Deny" actions to `endorseTeam()`.
   - Verify modal generates and auto-fills permit codes like `DEAN-ATH-829104`.

### Phase 4: Build Verification & E2E Testing
1. Run `npm run build` in `Frontend` to verify 0 TypeScript errors.
2. Use `browser_subagent` to test:
   - Dashboard KPI rendering.
   - Reviewing an unverified student card (approve and reject with reason).
   - Auditing a campus team and issuing an official delegation permit code.
   - Verifying the dashboard metrics and badge reflect the updated state.
