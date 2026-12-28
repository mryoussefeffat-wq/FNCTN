# FNCTN Authentication & Authorization — Frontend Reference

Complete React + TypeScript reference for FNCTN's cookie-based API client, single-flight token refresh, unified `AuthContext`, config-driven multi-portal login and route guards, account action pages, and portal enablement guide.

> **Related Technical References**
> - **Architecture Overview, End-to-End Flows & Dev-vs-Prod Guide:** [auth-overview.md](./auth-overview.md)
> - **Backend Reference (FastAPI, PostgreSQL, EmailService & Gmail SMTP Runbook):** [auth-backend.md](./auth-backend.md)

---

## 1. Module Map

```text
Frontend/
├── .env.example                                              # VITE_API_URL (default http://localhost:8000/api)
├── vercel.json                                               # SPA fallback rewrite -> /index.html (Vercel)
├── netlify.toml                                              # SPA fallback redirect -> /index.html (Netlify)
└── src/
    ├── main.tsx                                              # Mounts <BrowserRouter> + <AuthProvider> + <App />
    ├── App.tsx                                               # Full route map (public, login, action pages, protected portals)
    ├── config/
    │   └── portals.ts                                        # PORTALS registry + role/portal/home-path helpers
    ├── context/
    │   └── AuthContext.tsx                                   # Single AuthProvider & useAuth() hook
    ├── hooks/
    │   └── useAuth.ts                                        # Re-exports useAuth / AuthProvider from AuthContext
    ├── services/
    │   ├── apiClient.ts                                      # Centralized fetch client, CSRF, cache namespacing & single-flight 401 refresh
    │   ├── authService.ts                                    # Typed wrappers for all /api/auth/* endpoints
    │   └── cacheManager.ts                                   # Tier A/B/C in-memory GET cache cleared on auth transitions
    ├── types/
    │   └── api.ts                                            # AuthUser (with activePortal), PortalType, CanonicalRole, auth payloads
    └── components/
        ├── AthleteSignUp.tsx                                 # Self-signup UI (/signup/athlete)
        ├── AthleteOnboarding.tsx                             # Post-signup questionnaire (/athlete/onboarding)
        └── auth/
            ├── PortalLoginView.tsx                           # Reusable login screen for /login/{athlete|staff|university|scout}
            ├── RouteGuards.tsx                               # ProtectedRoute, PublicOnlyRoute, PortalMismatchView, UnauthorizedView
            ├── ForgotResetPasswordView.tsx                   # ForgotPasswordView (/forgot-password) & ResetPasswordView (/reset-password)
            ├── VerifyEmailView.tsx                           # Email verification landing page (/verify-email)
            └── AcceptInvitationView.tsx                      # Invite preview & redemption UI (/accept-invite)
```

---

## 2. API Client, Cookies, CSRF & Single-Flight Refresh (`apiClient.ts`)

`Frontend/src/services/apiClient.ts` exports a singleton `apiClient` that owns all HTTP transport for the app:

- **Zero Web-Storage Auth Tokens:** Neither `localStorage` nor `sessionStorage` ever stores JWTs or refresh tokens. Every `fetch()` call passes `credentials: "include"` so the browser sends `HttpOnly` `fnctn_access` / `fnctn_refresh` cookies automatically.
- **CSRF Header Management:**
  - `getCsrfToken()` prefers the latest in-memory `this.csrfToken` (hydrated from `csrfToken` returned in `/api/auth/login`, `/api/auth/me`, `/api/auth/refresh`, `/api/auth/register`, and `/api/auth/invitations/accept`), falling back to reading the `fnctn_csrf` cookie via `document.cookie` when on the same domain. This guarantees CSRF works seamlessly in both same-root-domain and cross-origin preview setups.
  - On all state-changing methods (`POST`, `PUT`, `PATCH`, `DELETE`), `buildHeaders()` dynamically attaches `X-Requested-With: XMLHttpRequest` and the latest `X-CSRF-Token` on **every attempt** (including post-refresh retries, so retried mutations never reuse stale headers).
- **Per-User Cache Namespacing:** GET responses cached in `cacheManager` (`TIER_B` = 2 min, `TIER_C` = 10 min) are keyed as `${fullUrl}#u:${this.activeUserId}`. Switching users via `setActiveUserId()`, logging in/out, or clearing sessions via `clearSessionState()` wipes `cacheManager` so one user's data never leaks to another.
- **Structured Error Handling:** Non-2xx responses throw `ApiError` carrying `status`, `detail`, `code` (e.g., `"PORTAL_MISMATCH"`), and `errors`. Real HTTP rejections are **never** swallowed by `mockFallback`.
- **Refresh Retry Guardrails:** `NO_REFRESH_RETRY_PATHS` (`/auth/login`, `/auth/register`, `/auth/refresh`, `/auth/logout`, `/auth/invitations/accept`, `/auth/reset-password`, `/auth/verify-email`) and requests with `skipAuth: true` or `skipRefreshRetry: true` never trigger refresh loops.

### Single-Flight `401` Refresh & Replay Flow

```mermaid
sequenceDiagram
    autonumber
    participant C1 as Caller A (GET /athlete/dashboard)
    participant C2 as Caller B (PUT /athlete/profile)
    participant Client as apiClient.ts
    participant API as FastAPI Backend
    participant Ctx as AuthContext

    par Concurrent calls with expired access cookie
        C1->>Client: request("/athlete/dashboard")
        C2->>Client: request("/athlete/profile", PUT)
    end
    Client->>API: Both hit backend -> 401 Unauthorized
    C1->>Client: triggerSingleFlightRefresh() -> creates refreshPromise
    C2->>Client: triggerSingleFlightRefresh() -> awaits SAME refreshPromise
    Client->>API: Single POST /api/auth/refresh (credentials:"include", X-Requested-With, X-CSRF-Token)
    alt Refresh succeeds (200 OK)
        API-->>Client: { user, csrfToken } + Rotated HttpOnly Cookies
        Client->>Client: setCsrfToken(csrfToken) & update activeUserId
        Client->>Ctx: sessionRefreshedListener(user) -> keeps AuthContext in sync
        par Replay original requests with freshly rebuilt headers (_hasRetried = true)
            Client->>API: GET /athlete/dashboard -> 200 OK
            Client->>API: PUT /athlete/profile (fresh X-CSRF-Token) -> 200 OK
        end
        Client-->>C1: Resolved data
        Client-->>C2: Resolved data
    else Refresh fails (401 / expired / reuse revoked)
        Client->>Client: clearSessionState() (wipes csrfToken, activeUserId & cacheManager)
        Client->>Ctx: window.dispatchEvent("fnctn:session-expired")
        Ctx->>Ctx: setUser(null), setStatus("unauthenticated")
        Note over Ctx: ProtectedRoute redirects user to /login/{portal} preserving location.state.from
    end
```

- **Cold-Load Recovery:** When a user opens the app after their 15-minute `fnctn_access` cookie expired (while their 14-day `fnctn_refresh` cookie is still valid), `AuthProvider`'s initial `GET /api/auth/me` receives `401`, `apiClient` executes one `POST /api/auth/refresh` (authenticated via `X-Requested-With: XMLHttpRequest` even before a CSRF token is in memory), and replays `GET /api/auth/me` transparently.

---

## 3. Unified `AuthContext` (`AuthContext.tsx` & `hooks/useAuth.ts`)

`Frontend/src/context/AuthContext.tsx` (re-exported by `Frontend/src/hooks/useAuth.ts`) wraps the entire app inside `<BrowserRouter>` in `Frontend/src/main.tsx`.

### State & Exposed API

| Property / Action | Type / Signature | Behavior |
| :--- | :--- | :--- |
| `user` | `AuthUser \| null` | Tier-1 identity DTO including `id`, `email`, `firstName`, `lastName`, `fullName`, `roles`, `role`, **`activePortal`**, `universityId`, `isActive`, `isOnboardingComplete`, `emailVerified`, `verificationStatus` |
| `status` | `"loading" \| "authenticated" \| "unauthenticated"` | Starts `"loading"` until initial `GET /api/auth/me` resolves |
| `isAuthenticated` / `isLoading` | `boolean` | Convenience flags derived from `status` and `user` |
| `login(credentials)` | `(LoginRequest) => Promise<LoginResponse>` | Calls `POST /api/auth/login` with `{ email, password, portal }`, stores CSRF token, clears `cacheManager`, sets `user` (with `activePortal`) |
| `register(payload)` | `(RegisterRequest) => Promise<RegisterResponse>` | Calls `POST /api/auth/register`, clears `cacheManager`, sets `user` (`activePortal: "athlete"`) |
| `completeOnboarding(payload)` | `(AthleteOnboardingRequest) => Promise<AthleteOnboardingResponse>` | Calls `POST /api/auth/onboarding`, invalidates athlete caches, updates `user` |
| `acceptInvite(payload)` | `(AcceptInvitationRequest) => Promise<AcceptInvitationResponse>` | Calls `POST /api/auth/invitations/accept`, clears `cacheManager`, sets `user` (with invited portal's `activePortal`) |
| `logout()` / `logoutAll()` | `() => Promise<void>` | Calls `POST /api/auth/logout` or `/logout-all`, calls `apiClient.clearSessionState()`, resets `user` to `null` |
| `refreshUser()` | `() => Promise<AuthUser \| null>` | Re-fetches `GET /api/auth/me` (bypassing cache) |
| `hasRole` / `hasAnyRole` / `canAccessPortal` | Helper functions | Role checks backed by `Frontend/src/config/portals.ts` |

- **Automatic Sync:** On mount, `AuthProvider` registers `apiClient.onSessionRefreshed` and a `window` listener for `"fnctn:session-expired"`, so background token rotations and expirations update React state immediately without polling.

---

## 4. Configuration-Driven Portal Registry (`portals.ts`) & `<PortalLoginView />`

### Portal Registry (`Frontend/src/config/portals.ts`)

Every portal is defined declaratively in `PORTALS: Record<PortalType, PortalConfig>`:

| `id` (`PortalType`) | `enabled` | `loginPath` | `homePath` | `allowedRoles` | `allowSelfSignup` |
| :--- | :---: | :--- | :--- | :--- | :---: |
| `athlete` | `true` | `/login/athlete` | `/athlete` | `["ATHLETE"]` | `true` (`/signup/athlete`) |
| `staff` | `true` | `/login/staff` | `/staff` | `["ORGANIZER", "ADMIN"]` | `false` |
| `university` | `false` | `/login/university` | `/university` | `["UNI_ADMIN", "ADMIN"]` | `false` |
| `scout` | `false` | `/login/scout` | `/scout` | `["SCOUT", "ADMIN"]` | `false` |

Key helpers exported from `portals.ts`:
- `userHasAnyRole(user, allowedRoles)` / `canUserAccessPortal(user, portalId)`
- `getHomePathForPortal(portalId, user)`: Returns `/athlete/onboarding` when `portalId === "athlete"` and the athlete has not completed onboarding; otherwise returns `PORTALS[portalId].homePath` (or `"/"` if the portal is disabled).
- `getDefaultHomeForUser(user)`: Prioritizes `user.activePortal` first so redirects always land in the user's currently active portal.

### Reusable `<PortalLoginView portalId="..." />` (`Frontend/src/components/auth/PortalLoginView.tsx`)

One shared component renders `/login/athlete`, `/login/staff`, `/login/university`, and `/login/scout` directly from `PORTALS[portalId]`:
- If `portal.enabled` is `false`, renders a clean *"not active in this release"* card instead of a login form.
- Displays optional post-action status notices passed via `location.state.notice` (e.g., after a password reset).
- Submits `login({ email, password, portal: portalId })`, then routes:
  1. To `/athlete/onboarding` if `portalId === "athlete"` and `!res.user.isOnboardingComplete`.
  2. Back to `location.state.from` if it starts with `portal.homePath` (safe internal deep-link preservation).
  3. Otherwise to `portal.homePath`.
- Only renders the self-signup link when `portal.allowSelfSignup && portal.signupPath` (`athlete` only).

---

## 5. Account Action UI Flows

### 5.1 Forgot Password (`/forgot-password`) — `ForgotPasswordView`
- Lives in `Frontend/src/components/auth/ForgotResetPasswordView.tsx`.
- Submits `forgotPassword({ email: email.trim() })` (`POST /api/auth/forgot-password`).
- Always renders a uniform emerald confirmation banner (*"If an account with that email exists, password reset instructions have been sent."*) regardless of whether the email exists, plus a link back to `/login/athlete`.

### 5.2 Reset Password (`/reset-password?token=...`) — `ResetPasswordView`
- Lives in `Frontend/src/components/auth/ForgotResetPasswordView.tsx`.
- Reads `token` from `useSearchParams()` on mount **without calling the API on `GET`**, preventing email link scanners from consuming the one-time token prematurely.
- If `token` is missing, displays an error card linking directly to `/forgot-password`.
- Validates `newPassword.length >= 8` and `newPassword === confirmPassword` client-side, then submits `resetPassword({ token, newPassword })` (`POST /api/auth/reset-password`, which also calls `apiClient.clearSessionState()`).
- On success, navigates to `/login/athlete` with `state: { notice: "Password reset successfully. Please sign in with your new password." }`.
- On expired, already-used, or invalidated token (`400`), displays the backend `detail` error inline so the user can request a fresh link.

### 5.3 Verify Email (`/verify-email?token=...`) — `VerifyEmailView`
- Lives in `Frontend/src/components/auth/VerifyEmailView.tsx`.
- Reads `token` from `useSearchParams()` and calls `verifyEmail({ token })` (`POST /api/auth/verify-email`).
- On success, calls `refreshUser()` to update `user.emailVerified` to `true` and provides a **Continue to FNCTN** button pointing to `getDefaultHomeForUser(user)` (or `/login/athlete` if unauthenticated).

### 5.4 Accept Invitation (`/accept-invite?token=...`) — `AcceptInvitationView`
- Lives in `Frontend/src/components/auth/AcceptInvitationView.tsx`.
- On mount, calls `previewInvitation(token)` (`GET /api/auth/invitations/preview?token=...`) without consuming the token.
- Branches cleanly based on `preview.existingAccount`:
  - **`existingAccount === false` (new user):** Prompts for `firstName`, `lastName`, `password` (min 8 chars), and confirmation, then submits `acceptInvite({ token, password, firstName, lastName })`.
  - **`existingAccount === true` (existing active athlete upgrade):** Prompts for `currentPassword` (preserving the existing password and `universityId`), then submits `acceptInvite({ token, currentPassword })`.
- On success, navigates to `getDefaultHomeForUser(res.user)` (which resolves to the newly activated portal via `res.user.activePortal`).

---

## 6. Routing & Route Guards Reference

### Route Map (`Frontend/src/App.tsx`)

| Path | Guard | Component | Notes |
| :--- | :--- | :--- | :--- |
| `/` | Public | `LandingRoute` (`LandingPage`) | Checks `user?.activePortal` to route into active portal or target login screen |
| `/login` | Public | `<Navigate to="/login/athlete" replace />` | Default login redirect |
| `/login/athlete`, `/login/staff`, `/login/university`, `/login/scout` | `<PublicOnlyRoute portalId="..." />` | `<PortalLoginView portalId="..." />` | Only redirects if `user.activePortal === portalId` |
| `/signup/athlete` | `<PublicOnlyRoute portalId="athlete" />` | `AthleteSignUpRoute` | Public athlete-only self-registration |
| `/forgot-password`, `/reset-password`, `/verify-email`, `/accept-invite` | Public | Action views | Deep-link account action routes |
| `/athlete/onboarding` | `<ProtectedRoute portalId="athlete" allowedRoles={["ATHLETE", "ADMIN"]} />` | `AthleteOnboardingRoute` | Post-signup profile completion |
| `/athlete/*` | `<ProtectedRoute portalId="athlete" allowedRoles={["ATHLETE", "ADMIN"]} requireOnboardingComplete />` | `AthletePortalRoute` | Enforces onboarding completion before portal access |
| `/staff/*` | `<ProtectedRoute portalId="staff" allowedRoles={["ORGANIZER", "ADMIN"]} />` | `StaffPortalRoute` | Committee Pitch Tools / Organizer & Admin portal |
| `/unauthorized` | Public | `<UnauthorizedView />` | Explicit fallback view |
| `*` | Public | `<Navigate to="/" replace />` | Catch-all |

### Guard Decision Flow (`Frontend/src/components/auth/RouteGuards.tsx`)

- **`<ProtectedRoute portalId allowedRoles requireOnboardingComplete? />`:**
  1. `status === "loading"` → renders `<FullPageAuthLoader />`.
  2. Unauthenticated (`status !== "authenticated" || !user`) → `<Navigate to={PORTALS[portalId].loginPath} state={{ from: location }} replace />` (preserves deep link).
  3. **Portal Mismatch (`user.activePortal && user.activePortal !== portalId`)** → blocks access **without auto-logging out** and renders `<PortalMismatchView activePortal={user.activePortal} targetPortal={portalId} />` displaying the current active portal with two actions:
     - **"Go back to [Current Portal]"** → navigates to `getHomePathForPortal(activePortal, user)`.
     - **"Sign in to [Target Portal]"** → links to `PORTALS[targetPortal].loginPath` (`/login/{targetPortal}`) carrying `state={{ from: location }}`.
  4. Role Mismatch (`!userHasAnyRole(user, allowedRoles)`) → renders `<UnauthorizedView attemptedPortal={portalId} />`.
  5. Incomplete Athlete Onboarding (`requireOnboardingComplete && portalId === "athlete" && user.roles.includes("ATHLETE") && !user.isOnboardingComplete`) → `<Navigate to="/athlete/onboarding" replace />`.
  6. Otherwise renders `children`.
- **`<PublicOnlyRoute portalId />`:**
  - Redirects to `fromPath || PORTALS[portalId].homePath` (or `/athlete/onboarding`) **only** when `status === "authenticated" && user && user.activePortal === portalId`.
  - When authenticated in a *different* portal (`user.activePortal !== portalId`), allows the target `/login/{otherPortal}` screen to render so the user can explicitly sign into the new portal (which revokes the previous portal's refresh session server-side).

### Production SPA Fallback Configuration

Deep links sent in emails (`/reset-password?token=...`, `/verify-email?token=...`, `/accept-invite?token=...`) require the static host to rewrite all non-file routes to `/index.html`:

- **Vercel:** Already configured in `Frontend/vercel.json` (`"source": "/(.*)"` → `"destination": "/index.html"`).
- **Netlify:** Already configured in `Frontend/netlify.toml` (`from = "/*"` → `to = "/index.html"`, `status = 200`).
- **Custom Nginx / Reverse Proxy:** Use `try_files $uri $uri/ /index.html;` on the frontend server block.

---

## 7. How-To Guide: Enabling a New Portal (e.g., University Portal)

The authentication core, JWT `portal` claims, `user_sessions.active_portal`, invitations, and backend route guards for `university` (`/api/university/*`) and `scout` (`/api/scout/*`) are already implemented. To launch the **University Portal** in the UI:

1. **Enable the portal in `Frontend/src/config/portals.ts`:**
   - Change `PORTALS.university.enabled` from `false` to `true` and update `footerNote`.
2. **Register the protected route in `Frontend/src/App.tsx`:**
   - Import your University portal container (e.g., `UniversityPortalContainer`).
   - Add a `UniversityPortalRoute` wrapper with logout handling.
   - Add the protected route inside `<Routes>`:
     ```tsx
     <Route
       path="/university/*"
       element={
         <ProtectedRoute allowedRoles={["UNI_ADMIN", "ADMIN"]} portalId="university">
           <UniversityPortalRoute />
         </ProtectedRoute>
       }
     />
     ```
   - *(Optional)* Wire a landing-page navigation button in `LandingRoute` checking `user?.activePortal === "university"`.
3. **Verify Backend Guard & Invitation Flow (already wired):**
   - `Backend/src/Services/University/Routes/universityRoutes.py` already enforces `require_university_portal` (`(active_portal == "university" and UNI_ADMIN)` or `(active_portal == "staff" and ADMIN)`) plus `resolve_scoped_university_id`.
   - `POST /api/auth/invitations` already supports `role: "UNI_ADMIN"` (requiring `universityId`), sends `/accept-invite?token=...`, and issues a `university`-scoped session on acceptance.
   - `POST /api/auth/reset-password` already resolves `/login/university` in `send_password_changed_notice` for `UNI_ADMIN` users.
4. **Verify End-to-End:**
   - Invite a `UNI_ADMIN` via `POST /api/auth/invitations` (as `ADMIN` in `staff` portal), redeem at `/accept-invite?token=...`, confirm `activePortal === "university"`, confirm `/university` loads while `/athlete` and `/staff` render `<PortalMismatchView />`, and confirm cross-university API queries return `403`.
