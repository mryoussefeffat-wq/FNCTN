# Implementation Plan: Connecting Frontend to Backend Batch 1 (`/api/public/landing`)

## 1. Specification & Contract Alignment

This integration connects the **Public Showcase** landing page to the live FastAPI backend endpoint `GET /api/public/landing` per the system design documentation:

* **Primary Spec**: [`Docs/Technical/api_specifications.md`](file:///c:/Users/user/Desktop/Freelancing/FNCTN/FNCTN/Docs/Technical/api_specifications.md#L38-L75) (§ 1.1 `GET /api/public/landing`)
* **Data Model**: [`Docs/Technical/frontend-data-models.md`](file:///c:/Users/user/Desktop/Freelancing/FNCTN/FNCTN/Docs/Technical/frontend-data-models.md#L57-L113) (§ 1.1 Landing Page Active Read Model)
* **Performance & Cache Policy**: [`Docs/Technical/api_design_perf.md`](file:///c:/Users/user/Desktop/Freelancing/FNCTN/FNCTN/Docs/Technical/api_design_perf.md#L7-L14) (Tier C — 10 Minutes Cache)
* **Development Rules**: [`.agents/rules/api-rules.md`](file:///c:/Users/user/Desktop/Freelancing/FNCTN/FNCTN/.agents/rules/api-rules.md) & [`.agents/rules/react-vite-dev.md`](file:///c:/Users/user/Desktop/Freelancing/FNCTN/FNCTN/.agents/rules/react-vite-dev.md)

### Contract Summary
| Parameter | Value | Reference / Rule |
| :--- | :--- | :--- |
| **Endpoint** | `GET /api/public/landing` | `main.py` router mount with prefix `/api` |
| **Auth & Role** | Public (Unauthenticated / `skipAuth: true`) | Open access for all visitors |
| **Trigger** | **Page Mount** | Fetched when `LandingPage` mounts |
| **Frequency & Caching** | **Tier C (10 min / 600,000 ms)** | Cached in client `cacheManager` & edge |
| **Optimization Strategy** | Payload trimming (omits full brackets/rosters) + instant cache rehydration | Minimizes initial payload and layout shift |
| **Backend Status** | **Live & Verified** (`HTTP 200 OK`) | Supabase repository with graceful fallback seed |

---

## 2. Architecture & Data Flow

```mermaid
sequenceDiagram
    autonumber
    actor Visitor as Web Visitor
    participant LP as LandingPage Component
    participant Hook as useLandingShowcase Hook
    participant Cache as CacheManager (Tier C: 10m)
    participant Client as ApiClient
    participant API as FastAPI Backend (/api/public/landing)
    participant DB as Supabase DB / Seed Repository

    Visitor->>LP: Visits FNCTN (Page Mount)
    LP->>Hook: Initialize hook
    Hook->>Cache: Check for cached ['public', 'landing']
    alt Cache Hit (within 10 minutes)
        Cache-->>Hook: Return cached featuredTournaments
        Hook-->>LP: Immediate render (Zero Latency)
    else Cache Miss / First Load
        Hook->>Client: fetchLandingShowcase()
        Client->>API: GET http://localhost:8000/api/public/landing
        API->>DB: get_featured_tournaments()
        DB-->>API: Tournament rows + sponsors + fan services
        API-->>Client: 200 OK (LandingShowcaseResponse)
        Client->>Cache: Store in CacheManager (TTL = 10 min)
        Client-->>Hook: Return response
        Hook-->>LP: Update state (tournaments mapped to UI model)
    end
```

---

## 3. Step-by-Step Implementation Roadmap

### Step 1: Data Normalization Adapter (`Frontend/src/utils/adapters.ts`)
- **Goal**: Safely bridge the backend transport schema ([`FeaturedTournamentSchema`](file:///c:/Users/user/Desktop/Freelancing/FNCTN/FNCTN/Backend/src/Services/Public/Schemas/publicSchemas.py#L18-L58)) to the frontend display interface ([`TournamentEvent`](file:///c:/Users/user/Desktop/Freelancing/FNCTN/FNCTN/Frontend/src/types/tournament.ts#L20-L36)).
- **Key transformations**:
  - Format `startDate` & `endDate` (ISO 8601 strings) into human-readable date ranges (e.g. `"Oct 15 – Oct 28, 2026"`).
  - Map `coverImageUrl` -> `image`.
  - Format `teamsCount` integer into descriptive labels (e.g. `"16 Universities"`).
  - Provide safe fallbacks for optional modal drilldown fields (`teams`, `rulesSummary`, `prize`) so clicking cards into [`TournamentHubModal`](file:///c:/Users/user/Desktop/Freelancing/FNCTN/FNCTN/Frontend/src/components/TournamentHubModal.tsx) remains seamless.

### Step 2: Dedicated React Hook (`Frontend/src/hooks/useLandingShowcase.ts`)
- **Goal**: Implement a clean, reusable React hook complying with [`.agents/rules/react-vite-dev.md`](file:///c:/Users/user/Desktop/Freelancing/FNCTN/FNCTN/.agents/rules/react-vite-dev.md) and [`.agents/rules/api-rules.md`](file:///c:/Users/user/Desktop/Freelancing/FNCTN/FNCTN/.agents/rules/api-rules.md).
- **Features**:
  - Leverages [`useApiQuery`](file:///c:/Users/user/Desktop/Freelancing/FNCTN/FNCTN/Frontend/src/hooks/useApi.ts) with cache key `["public", "landing"]` and `staleTime: CACHE_TIERS.TIER_C`.
  - Automatically transforms backend items via the adapter.
  - Exposes `{ tournaments, featuredHeroTournament, loading, error, refetch }`.

### Step 3: LandingPage Component Integration (`Frontend/src/components/LandingPage.tsx`)
- **Goal**: Replace hardcoded static constants with dynamic live backend data while preserving rich design aesthetics.
- **Key Enhancements**:
  - **Dynamic Hero Card**: Uses `featuredHeroTournament` from live API.
  - **Status Filtering**: Filter live, upcoming, and past tournaments smoothly across the 3 filter tabs.
  - **Premium Loading Skeleton**: Add sleek pulsing skeletons for the Hero showcase card and the Events Grid while `loading` is true, avoiding abrupt layout jumps.
  - **Resilient Fallback**: If the backend is unreachable or returns empty data, seamlessly fall back to curated showcase seed data so the user always experiences a polished UI.

### Step 4: Verification & End-to-End Validation
- **Goal**: Ensure complete functional and visual correctness.
- **Checks**:
  1. Verify network request in dev server (`GET /api/public/landing`).
  2. Test tab switching (`live`, `upcoming`, `past`) with dynamic data.
  3. Test modal opening (`TournamentHubModal`) from dynamic cards.
  4. Test cache rehydration (no duplicate network requests within 10 minutes).
  5. Run `npm run build` in `Frontend` to verify 0 type errors or bundler issues.
