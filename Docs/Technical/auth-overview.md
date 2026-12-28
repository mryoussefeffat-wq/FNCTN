# FNCTN Authentication & Authorization — Architecture Overview

This document is the high-level reference for FNCTN's unified authentication, multi-portal session isolation, end-to-end security flows, and Development-to-Production deployment posture.

> **Related Technical References**
> - **Backend Reference (FastAPI, PostgreSQL, EmailService & Gmail SMTP Runbook):** [auth-backend.md](./auth-backend.md)
> - **Frontend Reference (React AuthContext, Single-Flight Refresh & Route Guards):** [auth-frontend.md](./auth-frontend.md)

---

## 1. Purpose & Core Design Principles

FNCTN serves five distinct user personas across four portals from a **single unified authentication engine**:

1. **Single Identity, Multi-Role Authorization:** Every person has one row in `public.users` with an array of canonical roles (`roles user_role[]` indexed with GIN). A student athlete can later be promoted to `ORGANIZER` or `UNI_ADMIN` without creating a duplicate account.
2. **Strict Portal-Scoped Sessions (`active_portal`):** Even if a user holds multiple roles (e.g., `ATHLETE` + `ORGANIZER`), every login session is bound to the single portal they explicitly signed into (`athlete`, `staff`, `university`, or `scout`). The active portal is persisted on `user_sessions.active_portal` and embedded in the access JWT (`portal` claim). Cross-portal API calls are rejected with `403 PORTAL_MISMATCH`, and switching portals revokes the prior portal's refresh session.
3. **Zero Browser-Storage Tokens (`HttpOnly` Cookies Only):** Access JWTs (`fnctn_access`) and opaque refresh tokens (`fnctn_refresh`) live strictly in `HttpOnly` cookies. Neither `localStorage` nor `sessionStorage` ever stores auth tokens, eliminating XSS token exfiltration.
4. **Invite-Only Privileged Provisioning:** Public self-registration (`POST /api/auth/register`) can only create `ATHLETE` accounts (extra fields like `role` are rejected with `422` via Pydantic `extra="forbid"`). All privileged roles (`ORGANIZER`, `UNI_ADMIN`, `SCOUT`, `ADMIN`) are provisioned strictly via single-use, admin-issued invitations (`user_invitations`).
5. **Strict Tiered PII Isolation:** Lightweight session responses (`AuthIdentityDTO`) never expose `password_hash`, `national_id_number`, or KYC document URLs. Sensitive KYC reads by Staff or University Registrars are recorded in `audit_logs` (`KYC_PII_ACCESSED`).

---

## 2. Role & Portal Matrix

| Canonical Role (`user_role`) | Legacy UI Alias | Target Portal (`PortalType`) | Provisioning / Onboarding Path | Authorized Data Scope |
| :--- | :--- | :--- | :--- | :--- |
| `ATHLETE` | `participant` | `athlete` (`/athlete`) | Public self-signup (`/signup/athlete`) → `/athlete/onboarding` | Own profile, own documents, own teams; tournament applications restricted to active team `CAPTAIN` |
| `ORGANIZER` | `organizer` | `staff` (`/staff`) | Admin invitation (`/accept-invite?token=...`) | Tournament setup, brackets, schedules, fixtures, team rosters, and verification desk (no destructive tournament/team deletes) |
| `ADMIN` | `admin` | `staff` (`/staff`) | Admin invitation / platform bootstrap | Full platform governance (`/api/admin/*`), invitation creation, destructive tournament/team deletes, and cross-university / scouting oversight while signed into `staff` |
| `UNI_ADMIN` | `university` | `university` (`/university`) | Admin invitation (requires `university_id`) → `/api/university/onboarding` | Strictly scoped to `current_user.university_id` for student ID & campus team clearance |
| `SCOUT` | `scout` | `scout` (`/scout`) | Admin invitation | Public, PII-stripped athlete talent directory (`/api/scout/athletes`) and per-scout private bookmarks |

> **Note on Portal Availability:** In the current frontend release (`Frontend/src/config/portals.ts`), `athlete` and `staff` portals are enabled (`enabled: true`), while `university` and `scout` portals are provisioned on the shared auth core with `enabled: false` until their dedicated UIs launch. See [auth-frontend.md](./auth-frontend.md#7-how-to-guide-enabling-a-new-portal-eg-university-portal) for the enablement checklist.

---

## 3. Session & Security Model

### Short-Lived Access JWT + Stateful Rotating Refresh Sessions

| Credential | Storage | Lifetime (Default) | Persistence & Validation |
| :--- | :--- | :--- | :--- |
| Access Token (`fnctn_access`) | `HttpOnly` cookie (`Path=/api`) | `15 min` (`ACCESS_TOKEN_EXPIRE_MINUTES`) | Signed HS256 JWT carrying `sub`, `roles`, `ver`, `portal`, `type="access"`, `iss`, `aud`, `iat`, `exp`, `jti`. Every protected request verifies signature AND live DB state (`deleted_at IS NULL`, `is_active = TRUE`, `claims.ver == users.token_version`). |
| Refresh Token (`fnctn_refresh`) | `HttpOnly` cookie (`Path=/api/auth`) | `14 days` (`REFRESH_TOKEN_EXPIRE_DAYS`) | High-entropy opaque token (`secrets.token_urlsafe(48)`). Only its lowercase SHA-256 hex digest is stored in `user_sessions.token_hash` alongside `token_family_id` and `active_portal`. |
| CSRF Token (`fnctn_csrf`) | Readable cookie (`Path=/`, `HttpOnly=false`) + JSON body (`csrfToken`) | `14 days` | Sent back on mutations in `X-CSRF-Token` header and verified in constant time (`hmac.compare_digest`) by `CSRFMiddleware`. |

### Defense-in-Depth Controls

- **Refresh Token Rotation & Theft Detection:** Every `POST /api/auth/refresh` calls `rpc_rotate_refresh_session` under a `FOR UPDATE` row lock. The old row is marked `revoked_at = NOW()` and linked via `replaced_by_id` to the newly created child row (which inherits `active_portal` and `token_family_id`). If an already-rotated or revoked token is ever replayed, the RPC revokes **the entire `token_family_id`**, logs `AUTH_TOKEN_REUSE_REVOKED` to `audit_logs`, and returns `REUSE_DETECTED` (`401`).
- **Instant Global Session Invalidation (`token_version`):** Incrementing `users.token_version` (on `POST /api/auth/logout-all`, password reset, invitation role upgrade, or admin role/status changes) immediately invalidates all previously minted access JWTs before their 15-minute expiry.
- **CSRF & Strict CORS:** `CORSMiddleware` runs outermost with explicit `ALLOWED_ORIGINS` (`allow_credentials=True`, never `*`). `CSRFMiddleware` enforces `Origin` validation and double-submit `X-CSRF-Token` checks on all cookie-authenticated `POST`/`PUT`/`PATCH`/`DELETE` requests (see [auth-backend.md](./auth-backend.md#3-security-primitives--middleware)).
- **Rate Limiting:** In-memory sliding-window rate limiter (`SlidingWindowRateLimiter`) throttles registration, email checks, login, refresh, verification, password reset, invitation preview/acceptance, and team previews, returning `429 Too Many Requests` with `Retry-After`.
- **Timing-Safe Non-Disclosure:** Unknown emails and empty-hash accounts execute a constant-work `bcrypt` dummy check (`perform_dummy_password_check`) to prevent timing enumeration. Privileged accounts attempting to sign into the public `athlete` portal receive a generic `401 Invalid email or password`.
- **Cross-Portal Blocking (`PORTAL_MISMATCH`):** Dual-role users holding a valid role for an endpoint in another portal receive HTTP `403` with `{"code": "PORTAL_MISMATCH", "activePortal": "...", "requiredPortal": "..."}` on API calls, and `<PortalMismatchView />` on direct frontend navigation without losing their active session.

---

## 4. End-to-End Flows

### 4.1 Athlete Registration & Email Verification

```mermaid
sequenceDiagram
    autonumber
    actor User as Athlete Browser
    participant FE as React Frontend
    participant API as FastAPI (/api/auth)
    participant DB as PostgreSQL (Supabase)
    participant Mail as EmailService (BackgroundTask)

    User->>FE: Submit signup form (/signup/athlete)
    FE->>API: POST /api/auth/register (email, password, firstName, lastName)
    API->>API: Rate-limit check + bcrypt(SHA-256(password))
    API->>API: Generate opaque verify token + SHA-256 hash
    API->>DB: rpc_register_athlete(email, hash, names, verify_hash, expires_at)
    Note over DB: Atomically inserts users (ATHLETE), athlete_profiles, and EMAIL_VERIFY action token
    DB-->>API: { status: "created", user }
    API->>DB: INSERT user_sessions (active_portal="athlete")
    API-->>Mail: Queue send_email_verification(email, /verify-email?token=...)
    API-->>FE: 201 Created + Set-Cookie(fnctn_access, fnctn_refresh, fnctn_csrf)
    FE->>FE: Redirect to /athlete/onboarding
    User->>FE: Click verification link (/verify-email?token=...)
    FE->>API: POST /api/auth/verify-email { token }
    API->>DB: rpc_consume_action_token(SHA-256(token), "EMAIL_VERIFY")
    DB-->>API: { status: "OK", user_id, email }
    API-->>FE: 200 OK (emailVerified: true on refreshUser)
```

1. `POST /api/auth/register` validates input strictly (`extra="forbid"`), hashes the password, and calls `rpc_register_athlete` to atomically create the user, `athlete_profiles` row, and `EMAIL_VERIFY` token.
2. A portal-scoped `athlete` session is issued via `HttpOnly` cookies, and the clickable `/verify-email?token=...` email is dispatched asynchronously via FastAPI `BackgroundTasks`.
3. Opening `/verify-email?token=...` triggers `POST /api/auth/verify-email`, which consumes the one-time token and sets `users.email_verified_at`.

---

### 4.2 Portal-Aware Login & Cross-Portal Switch

```mermaid
sequenceDiagram
    autonumber
    actor User as Dual-Role User (ATHLETE + ORGANIZER)
    participant FE as React Frontend
    participant API as FastAPI (/api/auth)
    participant DB as PostgreSQL (Supabase)

    User->>FE: Sign in at /login/staff
    FE->>API: POST /api/auth/login { email, password, portal: "staff" }
    API->>DB: SELECT user by email (include password_hash)
    API->>API: Verify bcrypt password, is_active, and role ∈ PORTAL_ALLOWED_ROLES["staff"]
    API->>DB: Revoke prior fnctn_refresh cookie session (if present)
    API->>DB: INSERT user_sessions (active_portal="staff")
    API-->>FE: 200 OK { user: { activePortal: "staff" }, csrfToken, portal: "staff" } + Cookies
    Note over User,FE: User visits /athlete directly while signed into staff
    FE->>FE: ProtectedRoute detects user.activePortal ("staff") !== "athlete"
    FE-->>User: Render PortalMismatchView (no auto-logout)
    User->>FE: Click "Sign in to Athlete Portal" (/login/athlete)
    FE->>API: POST /api/auth/login { email, password, portal: "athlete" }
    API->>DB: Revoke previous staff refresh session
    API->>DB: INSERT user_sessions (active_portal="athlete")
    API-->>FE: 200 OK { user: { activePortal: "athlete" }, portal: "athlete" } + New Cookies
```

1. Credentials, account active status, and portal role membership (`PORTAL_ALLOWED_ROLES[portal]`) are verified before touching any existing session.
2. Once verified, any existing `fnctn_refresh` cookie is revoked, a fresh `user_sessions` row is created with `active_portal = payload.portal`, and a new access JWT carrying `"portal": payload.portal` is issued.
3. Any subsequent API request against another portal returns `403 PORTAL_MISMATCH`, and direct browser navigation renders `<PortalMismatchView />` with buttons to return to the current portal or sign in to the target portal.

---

### 4.3 Silent Access Token Refresh (Single-Flight & Reuse Detection)

```mermaid
sequenceDiagram
    autonumber
    participant FE as React Components (2 concurrent calls)
    participant Client as apiClient.ts
    participant API as FastAPI (/api/auth/refresh)
    participant DB as PostgreSQL (rpc_rotate_refresh_session)

    FE->>Client: GET /api/athlete/dashboard & GET /api/athlete/profile
    Client->>API: Both requests send expired fnctn_access cookie
    API-->>Client: 401 Unauthorized (x2)
    Note over Client: Single-flight lock: refreshPromise deduplicates both 401s into ONE refresh call
    Client->>API: POST /api/auth/refresh (fnctn_refresh cookie + X-Requested-With + X-CSRF-Token)
    API->>DB: rpc_rotate_refresh_session(old_hash, new_hash, expires_at)
    alt Valid active refresh session
        DB->>DB: Lock row FOR UPDATE, insert child row preserving active_portal & token_family_id, revoke parent
        DB-->>API: { status: "OK", active_portal, user }
        API-->>Client: 200 OK { user, csrfToken } + Rotated Cookies
        Client->>Client: Update in-memory csrfToken & notify AuthContext
        Client->>API: Replay both original requests with fresh cookies & rebuilt headers
        API-->>FE: 200 OK (x2)
    else Replayed / already-rotated token (theft detected)
        DB->>DB: Revoke entire token_family_id + INSERT audit_logs (AUTH_TOKEN_REUSE_REVOKED)
        DB-->>API: { status: "REUSE_DETECTED" }
        API-->>Client: 401 Unauthorized + Clear Cookies
        Client->>Client: clearSessionState() + dispatch "fnctn:session-expired"
    end
```

1. Concurrent `401` responses share one `refreshPromise` inside `ApiClient.triggerSingleFlightRefresh()`, preventing race conditions that would falsely trip reuse detection.
2. `rpc_rotate_refresh_session` preserves `active_portal` on every rotated child row, guaranteeing a refresh can never escalate or cross portals.
3. On replay of a previously rotated token, the entire token family is revoked and logged, and the frontend transitions cleanly to `unauthenticated`.

---

### 4.4 Forgot Password & Reset Password (Complete Flow)

```mermaid
sequenceDiagram
    autonumber
    actor User as User Browser
    participant FE as React (/forgot-password & /reset-password)
    participant API as FastAPI (/api/auth)
    participant DB as PostgreSQL (Supabase)
    participant Mail as EmailService (BackgroundTask)

    User->>FE: Enter email on /forgot-password
    FE->>API: POST /api/auth/forgot-password { email }
    API->>API: Rate-limit (10/15m IP, 5/15m email)
    API->>DB: Lookup active non-deleted user by normalized email
    opt Active user exists
        API->>DB: Invalidate all prior unused PASSWORD_RESET tokens (SET consumed_at = NOW())
        API->>API: Generate raw opaque token + SHA-256 hash
        API->>DB: INSERT auth_action_tokens (purpose="PASSWORD_RESET", token_hash, expires_at)
        API-->>Mail: Queue send_password_reset(email, FRONTEND_URL/reset-password?token=raw_token)
    end
    API-->>FE: 200 OK (identical message whether account exists or not)
    Note over Mail: console provider prints URL to stdout; smtp provider sends HTML+text via STARTTLS
    User->>FE: Open link /reset-password?token=raw_token (GET)
    Note over FE: Token is read from searchParams ONLY — NOT consumed on GET (protects against email link scanners)
    User->>FE: Submit new password (min 8 chars) + confirm
    FE->>API: POST /api/auth/reset-password { token, newPassword }
    API->>API: Rate-limit (10/15m IP) + bcrypt(SHA-256(newPassword))
    API->>DB: rpc_consume_action_token(SHA-256(token), "PASSWORD_RESET", new_hash)
    Note over DB: Atomically locks token & user FOR UPDATE, updates password_hash, bumps token_version, revokes all user_sessions, marks all PASSWORD_RESET tokens consumed, writes PASSWORD_RESET_COMPLETED audit log
    DB-->>API: { status: "OK", user_id, email }
    API->>API: Clear auth cookies & resolve role-appropriate login URL
    API-->>Mail: Queue send_password_changed_notice(email, login_url=/login/{staff|university|scout|athlete})
    API-->>FE: 200 OK { message }
    FE->>FE: clearSessionState() & navigate to /login/athlete with success notice
```

1. **Anti-Enumeration:** `POST /api/auth/forgot-password` always returns `200 OK` with the same generic message, and dispatches email delivery via `BackgroundTasks` so SMTP latency never reveals whether an account exists.
2. **Single Active Reset Link:** Before inserting a new `PASSWORD_RESET` hash into `auth_action_tokens`, all prior unused `PASSWORD_RESET` tokens for that user are marked `consumed_at = NOW()`, ensuring only the latest email link works.
3. **Hash-Only Storage:** The raw reset token is sent only in the email URL; PostgreSQL stores only its SHA-256 hex digest.
4. **Safe `GET` Landing:** Opening `/reset-password?token=...` renders the form without calling the backend, preventing corporate email security scanners or link previewers from burning the one-time token before the user clicks Submit.
5. **Atomic Reset & Global Sign-Out:** Submitting the new password calls `rpc_consume_action_token`, which atomically updates `password_hash`, increments `token_version` (invalidating all existing access JWTs), revokes every active `user_sessions` row, consumes all pending reset tokens, and writes a `PASSWORD_RESET_COMPLETED` audit event.
6. **Role-Aware Confirmation Notice:** A password-changed confirmation email is dispatched via `BackgroundTasks` with a login URL matched to the user's highest-priority portal (`/login/staff` for `ADMIN`/`ORGANIZER`, `/login/university` for `UNI_ADMIN`, `/login/scout` for `SCOUT`, `/login/athlete` for `ATHLETE`).

---

### 4.5 Invite-Only Onboarding (New User & Existing Athlete Upgrade)

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Platform Admin
    actor Invitee as Invited User
    participant FE as React (/accept-invite)
    participant API as FastAPI (/api/auth/invitations)
    participant DB as PostgreSQL (Supabase)
    participant Mail as EmailService (BackgroundTask)

    Admin->>API: POST /api/auth/invitations { email, role, universityId? }
    Note over API: Requires active_portal=="staff" AND role=="ADMIN"
    API->>DB: Revoke older pending invite for (email, role) + INSERT user_invitations (token_hash)
    API->>DB: INSERT audit_logs (INVITATION_CREATED)
    API-->>Mail: Queue send_invitation(email, /accept-invite?token=raw_token, role)
    API-->>Admin: 201 Created

    Invitee->>FE: Open /accept-invite?token=raw_token
    FE->>API: GET /api/auth/invitations/preview?token=raw_token
    API->>DB: Lookup invitation by SHA-256(token) + check if active user exists
    API-->>FE: { email, role, universityId, existingAccount, expiresAt }

    alt existingAccount == false (Brand-new staff/registrar/scout)
        Invitee->>FE: Submit firstName, lastName, new password
        FE->>API: POST /api/auth/invitations/accept { token, password, firstName, lastName }
        API->>DB: rpc_accept_invitation (creates user with [role], marks accepted, logs INVITATION_ACCEPTED)
    else existingAccount == true (Existing active ATHLETE upgrade)
        Invitee->>FE: Confirm with currentPassword (preserves existing password)
        FE->>API: POST /api/auth/invitations/accept { token, currentPassword }
        API->>API: Verify currentPassword against existing password_hash (401 on mismatch)
        API->>DB: rpc_accept_invitation (appends role, preserves university_id via COALESCE, bumps token_version)
    end

    API->>DB: Revoke any prior refresh cookie + INSERT user_sessions (active_portal=invited portal)
    API-->>FE: 200 OK { user, csrfToken, mode, passwordUnchanged } + Cookies
```

1. Only an `ADMIN` signed into the `staff` portal can issue invitations (`ORGANIZER`, `UNI_ADMIN`, `SCOUT`, `ADMIN`). `UNI_ADMIN` invitations strictly require `universityId`.
2. `/accept-invite?token=...` calls `GET /api/auth/invitations/preview` first to branch the UI cleanly: new users set a name and password, while existing active athletes confirm their `currentPassword` (preserving their existing password and `university_id`).
3. On acceptance, a new session scoped to the invited role's portal is issued immediately.

---

## 5. Development vs. Production Environment Guide

### Environment Comparison Matrix

| Area | Local Development | Production |
| :--- | :--- | :--- |
| **Hosting & Domains** | Frontend `http://localhost:5173` (or `:8443`) + Backend `http://localhost:8000` (HTTP) | HTTPS on **same-root subdomains** (e.g., `https://fnctn.eg` + `https://api.fnctn.eg`) with `COOKIE_DOMAIN=.fnctn.eg` to avoid third-party cookie blocking in Safari/Firefox/Chrome |
| **Environment Flag** | `ENVIRONMENT=development` (shows detailed 500 error strings, enables Uvicorn `--reload`) | `ENVIRONMENT=production` (sanitizes unhandled 500 responses to `"Internal server error"`, defaults `COOKIE_SECURE=true`) |
| **Cookie Flags** | `COOKIE_SECURE=false`, `COOKIE_SAMESITE=lax`, `COOKIE_DOMAIN=` (unset) | Same-root subdomains: `COOKIE_SECURE=true`, `COOKIE_SAMESITE=lax`, `COOKIE_DOMAIN=.yourdomain.com`. Cross-origin fallback (e.g., Vercel → Render): `COOKIE_SECURE=true`, `COOKIE_SAMESITE=none` (subject to browser third-party cookie restrictions) |
| **CORS & CSRF Origins** | `ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173,http://localhost:8443,http://127.0.0.1:8443` | Exact HTTPS production origin(s) only (e.g., `ALLOWED_ORIGINS=https://fnctn.eg,https://www.fnctn.eg`). Never use `*`. |
| **JWT Signing Secret** | Placeholder dev secret in `Backend/.env` (`JWT_SECRET`) | Cryptographically random >= 32-byte secret (`openssl rand -hex 32`) stored in host secret manager and rotated on incident |
| **Supabase Credentials & RLS** | `SUPABASE_KEY` (anon/publishable) with `SUPABASE_SERVICE_ROLE_KEY` unset | **Mandatory:** Set `SUPABASE_SERVICE_ROLE_KEY` (backend reads `SUPABASE_ADMIN_KEY`), enable RLS on all `public` tables, and execute the `REVOKE`/`GRANT` RPC hardening block (see below) |
| **Email Delivery** | `EMAIL_PROVIDER=console` (default for dev & `pytest`; zero network calls) or `EMAIL_PROVIDER=smtp` with a Gmail App Password for **closed testing only** (500/day cap, no domain reputation) | Dedicated transactional provider (**Brevo**, **Resend**, or **Amazon SES**) plugged into `PROVIDER_REGISTRY` using a verified sending subdomain (e.g., `no-reply@mail.yourdomain.com`) with **SPF, DKIM, and DMARC** DNS records |
| **Frontend Base URL & SPA Rewrites** | `FRONTEND_URL=http://localhost:5173` (Vite dev server handles SPA history automatically) | `FRONTEND_URL=https://yourdomain.com` + SPA fallback rewrite to `/index.html` (`Frontend/vercel.json`, `Frontend/netlify.toml`, or Nginx `try_files`) so deep links like `/reset-password` and `/accept-invite` never 404 |
| **Rate Limiting** | In-memory `SlidingWindowRateLimiter` (single process) | Upgrade to **Redis-backed** rate limiting when scaling beyond a single FastAPI worker/replica |

### Production Go-Live Checklist

1. **Secrets & Environment:**
   - Set `ENVIRONMENT=production`.
   - Generate and set a strong `JWT_SECRET` (`>= 32` random bytes).
   - Set `SUPABASE_SERVICE_ROLE_KEY` in the backend runtime environment (never expose it to the frontend) and ensure `Backend/src/database/database.py` also uses `SUPABASE_ADMIN_KEY`.
2. **Database & Supabase RPC Hardening:**
   - Apply all migrations in order (`001_auth_hardening_up.sql`, `002_portal_scoped_sessions_up.sql`).
   - Enable Row Level Security (RLS) on all tables in `public` so no rows are exposed via the anon key.
   - Execute the `REVOKE` / `GRANT` block from `Backend/src/database/migrations/001_auth_hardening_up.sql` so only `service_role` can call the 4 auth RPCs:
     ```sql
     REVOKE ALL ON FUNCTION rpc_rotate_refresh_session(VARCHAR, VARCHAR, TIMESTAMP WITH TIME ZONE, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
     GRANT EXECUTE ON FUNCTION rpc_rotate_refresh_session(VARCHAR, VARCHAR, TIMESTAMP WITH TIME ZONE, TEXT, TEXT) TO service_role;
     REVOKE ALL ON FUNCTION rpc_register_athlete(VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, TIMESTAMP WITH TIME ZONE) FROM PUBLIC, anon, authenticated;
     GRANT EXECUTE ON FUNCTION rpc_register_athlete(VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, TIMESTAMP WITH TIME ZONE) TO service_role;
     REVOKE ALL ON FUNCTION rpc_accept_invitation(VARCHAR, VARCHAR, VARCHAR, VARCHAR) FROM PUBLIC, anon, authenticated;
     GRANT EXECUTE ON FUNCTION rpc_accept_invitation(VARCHAR, VARCHAR, VARCHAR, VARCHAR) TO service_role;
     REVOKE ALL ON FUNCTION rpc_consume_action_token(VARCHAR, VARCHAR, VARCHAR) FROM PUBLIC, anon, authenticated;
     GRANT EXECUTE ON FUNCTION rpc_consume_action_token(VARCHAR, VARCHAR, VARCHAR) TO service_role;
     ```
3. **Domain, Cookies & SPA Routing:**
   - Host frontend and API on same-root HTTPS subdomains (e.g., `fnctn.eg` + `api.fnctn.eg`) with `COOKIE_SECURE=true`, `COOKIE_SAMESITE=lax`, `COOKIE_DOMAIN=.fnctn.eg`.
   - Set `ALLOWED_ORIGINS` and `FRONTEND_URL` to exact production HTTPS origins; set `VITE_API_URL` on the frontend build to `https://api.fnctn.eg/api`.
   - Verify SPA fallback rewrites (`Frontend/vercel.json` / `Frontend/netlify.toml`) serve `index.html` on `/reset-password`, `/verify-email`, and `/accept-invite`.
4. **Transactional Email:**
   - Replace Gmail SMTP with a production email provider class (Brevo / Resend / Amazon SES) registered in `Backend/src/Services/Email/factory.py`.
   - Verify **SPF**, **DKIM**, and **DMARC** records for your sending subdomain before launch.
5. **Scaling & Observability:**
   - Move `SlidingWindowRateLimiter` state to Redis before running multiple Uvicorn/Gunicorn workers.
   - Monitor `audit_logs` for spikes in `AUTH_TOKEN_REUSE_REVOKED`, `AUTH_LOGIN_FAILED`, and `KYC_PII_ACCESSED`.

---

## 6. Quick Navigation

- **Backend Implementation, Schema, API Reference & Local Gmail SMTP Runbook:** [auth-backend.md](./auth-backend.md)
- **Frontend Implementation, AuthContext, Single-Flight Refresh & Route Guards:** [auth-frontend.md](./auth-frontend.md)
