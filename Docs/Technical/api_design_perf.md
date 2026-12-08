# Route & Feature Performance Optimization

## Freshness Tier Legend

- **Tier A — Real-Time (No Cache / 0–5 seconds):** Immediate updates or frequent synchronization. Used for live match scores and scorekeeping.
- **Tier B — Short Cache (1–2 minutes):** Frequently changing data refreshed on navigation or user interaction. Used for tournament data, teams, verification queues, and talent directories.
- **Tier C — Long Cache (10 minutes):** Relatively static content with infrequent updates. Used for landing pages and content that rarely changes.

## Route Optimization Strategy

| Route / Feature | Trigger Type | Freshness Tier | Optimization Technique |
|---|---|---|---|
| Landing Page (`/`) | Page Mount | Tier C (Cache 10 min) | Cache response; pre-render static content where possible. |
| Fan Hub Home (`/hub`) | Page Mount + Filter Change | Tier B (Cache 1–2 min) | Debounce search (300ms); paginate tournament lists. |
| Live Match Viewer (`/hub/.../match/:matchId`) | Mount + Interval / Stream | Tier A (Poll every 3–5s or SSE) | Fetch small score payload only; stop when tab inactive. |
| Tournament Dashboard (`/hub/tournament/:id`) | Page Mount | Tier B (Cache 2 min) | Lazy-load tab content (load matches only when the "Matches" tab is clicked). |
| Team Hub (`/teams`) | Page Mount + Button Action | Tier B (Cache 1–2 min) | Invalidate cache immediately after "Create Team" or "Leave Team". |
| Match Day Controller (`/organizer/match/:matchId/live`) | Button Action + Real-Time Sync | Tier A (No cache; immediate sync) | Optimistic updates on +1/-1 score buttons; disable button until request completes. |
| Verification Queues (`/university/students`) | Page Mount + Action | Tier B (Cache 1–2 min) | Paginate list; load full ID photo only when reviewing a specific student. |
| Talent Directory (`/scout/directory`) | Debounced Input + Filter | Tier B (Cache 1–2 min) | Debounce search input (350ms); paginate at 20 items per page. |

**Note:** Tier A prioritizes freshness over caching. For live match data, use short polling intervals or Server-Sent Events (SSE), rather than relying on a conventional cache.
