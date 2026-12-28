# FNCTN Authentication & Authorization — Backend Reference

Complete backend reference for FNCTN's FastAPI authentication engine, PostgreSQL/Supabase schema and atomic RPCs, portal-scoped RBAC guards, pluggable `EmailService`, and local Gmail SMTP testing runbook.

> **Related Technical References**
> - **Architecture Overview, End-to-End Flows & Dev-vs-Prod Guide:** [auth-overview.md](./auth-overview.md)
> - **Frontend Reference (React AuthContext, Single-Flight Refresh & Route Guards):** [auth-frontend.md](./auth-frontend.md)

---

## 1. Module Map

```text
Backend/
├── .env.example                                              # Placeholder env config (never commit .env)
├── src/
│   ├── config.py                                             # Central env loader (JWT, cookies, CORS, Supabase, Email/SMTP)
│   ├── main.py                                               # FastAPI app, CSRFMiddleware + CORSMiddleware, PortalMismatchError handler
│   ├── database/
│   │   ├── db.sql                                            # Canonical full PostgreSQL schema, triggers, indexes & 4 auth RPCs
│   │   └── migrations/
│   │       ├── 001_auth_hardening_up.sql                     # Auth tables, columns, PII scrub & 4 atomic RPCs
│   │       ├── 001_auth_hardening_down.sql                   # Rollback for 001
│   │       ├── 002_portal_scoped_sessions_up.sql             # user_sessions.active_portal + updated rpc_rotate_refresh_session
│   │       └── 002_portal_scoped_sessions_down.sql           # Rollback for 002
│   └── Services/
│       ├── Authentication/
│       │   ├── dependencies.py                               # AuthenticatedUser, PortalMismatchError, get_current_user, portal guards
│       │   ├── Controllers/authControllers.py                # Auth business logic (register, login, refresh, reset, invites)
│       │   ├── Routes/authRoutes.py                          # /api/auth/* FastAPI endpoints with BackgroundTasks & DI
│       │   ├── Schemas/authSchemas.py                        # Pydantic v2 DTOs (AuthIdentityDTO, PORTAL_ALLOWED_ROLES, payloads)
│       │   ├── Repositories/
│       │   │   ├── Interfaces/authInterface.py               # AuthRepositoryInterface Protocol
│       │   │   └── Implementations/SupaBase/supaBase_authRepository.py # PostgREST/RPC concrete repository (no mock fallbacks)
│       │   └── Security/
│       │       ├── passwords.py                              # SHA-256 pre-hash + bcrypt (12 rounds) + timing-safe dummy check
│       │       ├── tokens.py                                 # PyJWT access token mint/decode + opaque SHA-256 token & CSRF helpers
│       │       ├── cookies.py                                # set_auth_cookies / clear_auth_cookies (fnctn_access, fnctn_refresh, fnctn_csrf)
│       │       ├── csrf.py                                   # CSRFMiddleware (Origin check + double-submit X-CSRF-Token)
│       │       ├── rate_limit.py                             # Thread-safe SlidingWindowRateLimiter + extract_client_ip
│       │       └── audit.py                                  # write_audit_log helper -> public.audit_logs
│       ├── Email/
│       │   ├── __init__.py                                   # Public exports for Email package
│       │   ├── interface.py                                  # Abstract EmailService contract (4 transactional methods)
│       │   ├── templates.py                                  # HTML-escaped branded FNCTN HTML + plain-text email renderers
│       │   ├── factory.py                                    # PROVIDER_REGISTRY, get_email_service, build_frontend_url, dispatch_email_safely
│       │   └── providers/
│       │       ├── console.py                                # ConsoleEmailService (stdout clickable URLs; default dev & pytest)
│       │       └── smtp.py                                   # SMTPEmailService (STARTTLS port 587 / implicit SSL port 465)
│       ├── Athlete/dependencies.py                           # get_current_athlete_id (delegates to require_athlete_portal)
│       ├── Organizer/dependencies.py                         # require_staff_user / require_admin_user (portal-scoped)
│       ├── Teams/Controllers/teamController.py               # Active team CAPTAIN enforcement for tournament applications
│       ├── Admin/Routes/adminRoutes.py                       # /api/admin/* guarded by require_admin_portal
│       ├── University/Routes/universityRoutes.py             # /api/university/* guarded by require_university_portal + tenant scope
│       └── Scouting/Routes/scoutRoutes.py                    # /api/scout/* guarded by require_scout_portal
└── tests/
    ├── test_auth_and_rbac.py                                 # Full auth, CSRF, rotation, portal isolation, RBAC & PII suite
    └── test_email_service.py                                 # Console/SMTP provider, BackgroundTasks & role-aware reset tests
```

---

## 2. Database Schema & Atomic RPCs

### Auth & Security Tables (`Backend/src/database/db.sql`)

| Table | Key Auth / Security Columns & Constraints |
| :--- | :--- |
| `users` | `id UUID PK`, `email VARCHAR(255)` (normalized lowercase/trimmed via `trg_users_normalize_email`; partial unique index `uq_users_active_email ON (LOWER(email)) WHERE deleted_at IS NULL`), `password_hash`, `first_name`, `last_name`, `full_name` (stored generated column), `roles user_role[]` (GIN-indexed), `university_id`, `faculty`, `student_academic_id`, `national_id_number`, KYC URLs, `verification_status`, `is_active`, `token_version INT CHECK (>= 1)`, `email_verified_at`, `is_onboarding_complete`, `deleted_at` (GDPR soft delete) |
| `user_sessions` | `id UUID PK`, `user_id FK -> users`, `token_hash VARCHAR(255) UNIQUE`, `token_family_id UUID`, `active_portal VARCHAR(32) NOT NULL DEFAULT 'athlete' CHECK (active_portal IN ('athlete','staff','university','scout'))`, `replaced_by_id FK -> user_sessions`, `user_agent`, `ip_address INET`, `expires_at`, `revoked_at`, `last_used_at` |
| `user_invitations` | `id UUID PK`, `email`, `role user_role CHECK (role <> 'ATHLETE')`, `university_id` (`CHECK (role <> 'UNI_ADMIN' OR university_id IS NOT NULL)`), `token_hash VARCHAR(64) UNIQUE`, `invited_by FK -> users`, `expires_at`, `accepted_at`, `revoked_at` (`CHECK (accepted_at IS NULL OR revoked_at IS NULL)`), partial unique index `uq_user_invitations_pending_email_role` |
| `auth_action_tokens` | `id UUID PK`, `user_id FK -> users`, `purpose VARCHAR(32) CHECK (purpose IN ('EMAIL_VERIFY', 'PASSWORD_RESET'))`, `token_hash VARCHAR(64) UNIQUE`, `expires_at`, `consumed_at`, partial index `idx_auth_action_tokens_active WHERE consumed_at IS NULL` |
| `athlete_profiles` | `user_id UUID PK FK -> users`, `gender`, `bio`, `avatar_url`, `date_of_birth`, `height_cm CHECK (> 0)`, `weight_kg CHECK (> 0)`, `default_jersey_number CHECK (>= 0)`, `dominant_foot`, `primary_position`, `sports TEXT[]`, `cumulative_stats JSONB` (public stats; never stores `national_id_number`), `medical_clearance JSONB` |
| `audit_logs` | `id UUID PK`, `event_type VARCHAR(255)`, `description TEXT`, `actor_user_id FK -> users`, `actor_email`, `entity_type`, `entity_id`, `metadata JSONB`, `timestamp` |

### Atomic PostgreSQL RPC Functions

All 4 functions are `LANGUAGE plpgsql`, pin `SET search_path = public, pg_temp`, use row-level locking (`FOR UPDATE` / `FOR SHARE`) to prevent double-use races, and return JSONB status objects without raising unhandled errors so security revocations and audit inserts commit cleanly.

| Function Signature | Locking & Atomic Work | Return `status` Values |
| :--- | :--- | :--- |
| `rpc_register_athlete(p_email VARCHAR, p_password_hash VARCHAR, p_first_name VARCHAR DEFAULT '', p_last_name VARCHAR DEFAULT '', p_verify_token_hash VARCHAR DEFAULT NULL, p_verify_expires_at TIMESTAMPTZ DEFAULT NULL)` | Normalizes email, checks active uniqueness, inserts `users` (`ARRAY['ATHLETE']`), inserts `athlete_profiles(user_id)`, optionally inserts `EMAIL_VERIFY` token in `auth_action_tokens`. Catches `unique_violation`. | `created` (with `user`), `email_exists`, `invalid_email` |
| `rpc_rotate_refresh_session(p_token_hash VARCHAR, p_new_token_hash VARCHAR, p_new_expires_at TIMESTAMPTZ, p_user_agent TEXT DEFAULT NULL, p_ip_address TEXT DEFAULT NULL)` | Locks session row `FOR UPDATE`. If already revoked/replaced, revokes entire `token_family_id` and inserts `AUTH_TOKEN_REUSE_REVOKED` into `audit_logs`. Locks `users` `FOR SHARE`, verifies active & non-deleted, inserts rotated child `user_sessions` row **preserving `active_portal` and `token_family_id`**, marks parent revoked + `replaced_by_id`. | `OK` (with `session_id`, `token_family_id`, `active_portal`, `user`), `INVALID`, `REUSE_DETECTED`, `EXPIRED`, `USER_INACTIVE` |
| `rpc_accept_invitation(p_token_hash VARCHAR, p_password_hash VARCHAR DEFAULT NULL, p_first_name VARCHAR DEFAULT NULL, p_last_name VARCHAR DEFAULT NULL)` | Locks `user_invitations` row `FOR UPDATE`. Checks revoked/accepted/expired. Locks matching active `users` row `FOR UPDATE`: if found, appends `v_invite.role`, preserves `university_id` via `COALESCE(v_invite.university_id, university_id)`, increments `token_version` (`mode='role_appended'`, `password_unchanged=true`); else inserts new user (`mode='user_created'`). Marks `accepted_at = NOW()` and logs `INVITATION_ACCEPTED`. | `accepted` (with `mode`, `password_unchanged`, `user`), `INVALID`/`invalid`, `revoked`, `already_accepted`, `expired`, `user_suspended`, `password_required` |
| `rpc_consume_action_token(p_token_hash VARCHAR, p_purpose VARCHAR, p_new_password_hash VARCHAR DEFAULT NULL)` | Locks `auth_action_tokens` row `FOR UPDATE` and `users` row `FOR UPDATE`. For `PASSWORD_RESET`: updates `password_hash`, bumps `token_version = token_version + 1`, revokes all active `user_sessions`, marks all unused `PASSWORD_RESET` tokens consumed, logs `PASSWORD_RESET_COMPLETED`. For `EMAIL_VERIFY`: sets `email_verified_at = COALESCE(email_verified_at, NOW())`, marks token consumed. | `OK` (with `user_id`, `email`), `INVALID_PURPOSE`, `INVALID`, `ALREADY_USED`, `EXPIRED`, `USER_INACTIVE`, `PASSWORD_REQUIRED` |

### Migrations & Pre-Production RPC Hardening

- `Backend/src/database/migrations/001_auth_hardening_up.sql` / `_down.sql`: Adds `users` hardening columns, `user_sessions` rotation columns, `user_invitations`, `auth_action_tokens`, scrubs leaked PII from `athlete_profiles.cumulative_stats`, and installs the 4 auth RPCs.
- `Backend/src/database/migrations/002_portal_scoped_sessions_up.sql` / `_down.sql`: Adds `user_sessions.active_portal` with CHECK constraint and updates `rpc_rotate_refresh_session` to preserve and return `active_portal`.
- **Mandatory Pre-Production Hardening:** Once `SUPABASE_SERVICE_ROLE_KEY` is configured in production, run the `REVOKE ALL ... FROM PUBLIC, anon, authenticated; GRANT EXECUTE ... TO service_role;` block at the bottom of `001_auth_hardening_up.sql` (also listed in [auth-overview.md](./auth-overview.md#production-go-live-checklist)) and enable RLS on all `public` tables.

---

## 3. Security Primitives & Middleware

### Password Hashing (`Backend/src/Services/Authentication/Security/passwords.py`)

- Uses **`bcrypt` (12 rounds)** over a **SHA-256 pre-hash** (`hashlib.sha256(password.encode("utf-8")).digest()`) to eliminate bcrypt's 72-byte input truncation limit.
- `verify_password()` rejects empty/null stored hashes and runs a constant-work verification against a precomputed `_DUMMY_HASH`.
- `perform_dummy_password_check()` runs on unknown email login attempts to neutralize timing-based account enumeration.

### JWT & Opaque Tokens (`Backend/src/Services/Authentication/Security/tokens.py`)

- **Access JWT (`HS256`):** Minted by `create_access_token(user_id, roles, token_version, portal="athlete", expires_minutes=None)`.
  - Required claims verified by `decode_access_token()`: `sub` (user UUID), `roles` (list of canonical roles), `ver` (integer `token_version`), `portal` (`athlete` | `staff` | `university` | `scout`), `type` (`"access"`), `iss` (`JWT_ISSUER`), `aud` (`JWT_AUDIENCE`), `iat`, `exp`, `jti` (UUID4).
- **Opaque Tokens:** `generate_opaque_token(nbytes=48)` uses `secrets.token_urlsafe(48)`; `hash_opaque_token()` computes a 64-char lowercase SHA-256 hex digest for DB storage. `generate_csrf_token()` generates `secrets.token_urlsafe(32)`.

### Auth Cookie Specification (`Backend/src/Services/Authentication/Security/cookies.py`)

| Cookie Name | `HttpOnly` | `Path` | `Max-Age` | `Secure` | `SameSite` | `Domain` |
| :--- | :---: | :--- | :--- | :--- | :--- | :--- |
| `fnctn_access` | `true` | `/api` | `ACCESS_TOKEN_EXPIRE_MINUTES * 60` (`900s`) | `COOKIE_SECURE` | `COOKIE_SAMESITE` | `COOKIE_DOMAIN` (if set) |
| `fnctn_refresh` | `true` | `/api/auth` | `REFRESH_TOKEN_EXPIRE_DAYS * 86400` (`14d`) | `COOKIE_SECURE` | `COOKIE_SAMESITE` | `COOKIE_DOMAIN` (if set) |
| `fnctn_csrf` | `false` | `/` | `REFRESH_TOKEN_EXPIRE_DAYS * 86400` (`14d`) | `COOKIE_SECURE` | `COOKIE_SAMESITE` | `COOKIE_DOMAIN` (if set) |

> `config.py` enforces browser safety: if `COOKIE_SAMESITE=none` while `COOKIE_SECURE=false`, it automatically coerces `COOKIE_SAMESITE` to `lax`.

### CSRF Middleware (`Backend/src/Services/Authentication/Security/csrf.py`)

In `Backend/src/main.py`, `CSRFMiddleware` is registered first and `CORSMiddleware` second (outermost), so CORS headers are always attached even on `403` CSRF rejections.

- **Applies to:** `POST`, `PUT`, `PATCH`, `DELETE` requests carrying either `fnctn_access` or `fnctn_refresh`.
- **Exempt pre-auth paths:** `/api/auth/login`, `/api/auth/register`, `/api/auth/forgot-password`, `/api/auth/reset-password`, `/api/auth/verify-email`, `/api/auth/invitations/accept`.
- **Validation rules:**
  1. If an `Origin` header is present, it must exactly match an entry in `ALLOWED_ORIGINS` (else `403`).
  2. For `/api/auth/refresh`, accepts either constant-time matching `fnctn_csrf` cookie + `X-CSRF-Token` header **or** `X-Requested-With: XMLHttpRequest` (prevents cold-load deadlock when the CSRF cookie is unreadable cross-origin).
  3. All other cookie-authenticated mutations require constant-time matching `fnctn_csrf` cookie and `X-CSRF-Token` header via `hmac.compare_digest` (else `403`).

### Sliding-Window Rate Limiting (`Backend/src/Services/Authentication/Security/rate_limit.py`)

| Bucket | Key | Limit | Window | Endpoint |
| :--- | :--- | :--- | :--- | :--- |
| `register_ip` / `register_email` | Client IP / Email | `10` / `5` | `900s` (15m) | `POST /api/auth/register` |
| `check_email` | Client IP | `30` | `300s` (5m) | `GET /api/auth/check-email` |
| `login_ip` / `login_email` | Client IP / Email | `25` / `10` | `300s` (5m) | `POST /api/auth/login` |
| `refresh_ip` | Client IP | `60` | `300s` (5m) | `POST /api/auth/refresh` |
| `verify_email` | Client IP | `20` | `300s` (5m) | `POST /api/auth/verify-email` |
| `forgot_pwd_ip` / `forgot_pwd_email` | Client IP / Email | `10` / `5` | `900s` (15m) | `POST /api/auth/forgot-password` |
| `reset_pwd` | Client IP | `10` | `900s` (15m) | `POST /api/auth/reset-password` |
| `invite_preview` | Client IP | `25` | `300s` (5m) | `GET /api/auth/invitations/preview` |
| `invite_accept` | Client IP | `15` | `300s` (5m) | `POST /api/auth/invitations/accept` |
| `team_preview` | Client IP | `30` | `300s` (5m) | `GET /api/teams/preview` |

---

## 4. Complete Auth API Reference (`/api/auth/*`)

All routes live in `Backend/src/Services/Authentication/Routes/authRoutes.py` and delegate to `Backend/src/Services/Authentication/Controllers/authControllers.py`.

| Method & Path | Auth & CSRF | Request Schema | Response Schema (Success) | Key Security Behaviors |
| :--- | :--- | :--- | :--- | :--- |
| `POST /api/auth/register` | Public (CSRF exempt) | `RegisterRequest` (`email`, `password` >=8, optional `firstName`/`lastName`/`fullName`; `extra="forbid"`) | `201` `RegisterResponse` (`user`, `csrfToken`, `nextStep: "onboarding"`) | Atomic `rpc_register_athlete`, always `ATHLETE` role, `active_portal="athlete"`, queues `send_email_verification` via `BackgroundTasks` |
| `GET /api/auth/check-email?email=` | Public | Query `email` (3–255 chars) | `200` `CheckEmailResponse` (`email`, `available`) | Rate-limited per IP |
| `POST /api/auth/onboarding` | `require_athlete_portal` + CSRF | `AthleteOnboardingRequest` (`firstName`, `lastName`, `phoneNumber`, `gender`, `age`, `sports`, `university`, `bio?`) | `200` `AthleteOnboardingResponse` | Requires `active_portal=="athlete"`; updates `users` + `athlete_profiles` |
| `POST /api/auth/login` | Public (CSRF exempt) | `LoginRequest` (`email`, `password`, `portal`) | `200` `AuthSessionResponse` (`user` with `activePortal`, `csrfToken`, `portal`) | Timing-safe dummy check; logs `AUTH_LOGIN_FAILED`; revokes any prior `fnctn_refresh` session; embeds `portal` in JWT & `user_sessions` |
| `POST /api/auth/refresh` | `fnctn_refresh` cookie + CSRF or `X-Requested-With` | None | `200` `RefreshResponse` (`user` with preserved `activePortal`, `csrfToken`) | Calls `rpc_rotate_refresh_session`; preserves `active_portal`; revokes whole family on reuse |
| `GET /api/auth/me` | `get_current_user` | None | `200` `AuthSessionResponse` (`user` with `activePortal`, `csrfToken`, `portal`) | Verifies JWT + live `is_active` + `token_version`; re-issues `fnctn_csrf` if missing |
| `POST /api/auth/logout` | Cookie + CSRF | None | `200` `LogoutResponse` | Revokes current `fnctn_refresh` hash and clears all 3 cookies |
| `POST /api/auth/logout-all` | `get_current_user` + CSRF | None | `200` `LogoutResponse` | Bumps `token_version`, revokes all active `user_sessions`, logs `AUTH_LOGOUT_ALL`, clears cookies |
| `POST /api/auth/verify-email` | Public (CSRF exempt) | `VerifyEmailRequest` (`token`) | `200` `VerifyEmailResponse` | Consumes one-time `EMAIL_VERIFY` token via `rpc_consume_action_token` |
| `POST /api/auth/forgot-password` | Public (CSRF exempt) | `ForgotPasswordRequest` (`email`) | `200` `ForgotPasswordResponse` (uniform message) | Non-enumerating; invalidates all prior unused `PASSWORD_RESET` tokens (`invalidate_unused_action_tokens`); stores SHA-256 hash; queues `send_password_reset` via `BackgroundTasks` |
| `POST /api/auth/reset-password` | Public (CSRF exempt) | `ResetPasswordRequest` (`token`, `newPassword` >=8) | `200` `ResetPasswordResponse` | Atomic `rpc_consume_action_token` (updates password, bumps `token_version`, revokes all sessions, consumes all reset tokens, logs `PASSWORD_RESET_COMPLETED`); clears cookies; queues role-aware `send_password_changed_notice` |
| `POST /api/auth/invitations` | `require_admin_portal` + CSRF | `CreateInvitationRequest` (`email`, `role`, `universityId?`, `expiresInHours?`) | `201` `InvitationResponse` | `ADMIN` in `staff` portal only; `UNI_ADMIN` requires `universityId`; revokes prior pending invite for `(email, role)`; logs `INVITATION_CREATED`; queues `send_invitation` |
| `GET /api/auth/invitations/preview?token=` | Public | Query `token` | `200` `InvitationPreviewResponse` (`email`, `role`, `universityId`, `existingAccount`, `expiresAt`) | Checks validity without consuming token; tells frontend whether to ask for `currentPassword` or new `password` |
| `POST /api/auth/invitations/accept` | Public (CSRF exempt) | `AcceptInvitationRequest` (`token`, `password?`, `currentPassword?`, `firstName?`, `lastName?`) | `200` `AcceptInvitationResponse` (`user`, `csrfToken`, `mode`, `passwordUnchanged`) | Existing users must verify `currentPassword` (never silently discarded); calls `rpc_accept_invitation`; issues session scoped to invited role's portal |

### Consolidated Error Responses Table

| HTTP Status | `code` (if present) | Trigger / Condition | Response Shape / Detail |
| :---: | :--- | :--- | :--- |
| `400` | — | Invalid/expired/reused verify, reset, or invite token; missing `currentPassword` on existing-account invite | `{"detail": "..."}` |
| `401` | — | Missing/expired/invalid `fnctn_access` JWT; `ver != token_version`; invalid credentials; privileged user trying `athlete` login; refresh reuse/expiry | `{"detail": "..."}` |
| `403` | `PORTAL_MISMATCH` | User holds an authorized role for the endpoint, but `current_user.active_portal` is a different portal | `{"detail": "...", "code": "PORTAL_MISMATCH", "activePortal": "staff", "requiredPortal": "athlete"}` |
| `403` | — | Missing required role; suspended account on login/invite; athlete trying restricted portal login; cross-university access by `UNI_ADMIN`; non-captain tournament apply; CSRF/Origin failure | `{"detail": "..."}` |
| `409` | — | Duplicate email on `POST /api/auth/register` | `{"detail": "An account with this email already exists. Please sign in."}` |
| `422` | — | Validation error (e.g., passing `role` to `/register`, password < 8 chars, `UNI_ADMIN` invite without `universityId`) | Standard FastAPI Pydantic validation error |
| `429` | — | Sliding-window rate limit exceeded | `{"detail": "Too many requests. Please wait before trying again."}` + `Retry-After` header |
| `503` | — | Supabase/DB failure in `SupaBaseAuthRepository` (zero silent mock fallback) | `{"detail": "Authentication service is temporarily unavailable."}` |

---

## 5. Authorization Guards & Route Protection Matrix

### Core Guard Implementations (`Backend/src/Services/Authentication/dependencies.py`)

```python
# Canonical portal-scoped route guards
require_athlete_portal = require_portal_access(
    ("athlete", ("ATHLETE", "ADMIN")),
    default_required_portal="athlete",
)
require_staff_portal = require_portal_access(
    ("staff", ("ORGANIZER", "ADMIN")),
    default_required_portal="staff",
)
require_admin_portal = require_portal_access(
    ("staff", ("ADMIN",)),
    default_required_portal="staff",
)
require_university_portal = require_portal_access(
    ("university", ("UNI_ADMIN",)),
    ("staff", ("ADMIN",)),
    default_required_portal="university",
)
require_scout_portal = require_portal_access(
    ("scout", ("SCOUT",)),
    ("staff", ("ADMIN",)),
    default_required_portal="scout",
)
```

- **`get_current_user`**: Decodes `fnctn_access` cookie JWT, fetches live `users` row, enforces `deleted_at IS NULL`, `is_active == True`, and `claims["ver"] == user["token_version"]`, and returns `AuthenticatedUser` populated with `active_portal = claims["portal"]`.
- **`require_portal_access` / `require_roles`**: Grants access only when both `active_portal` and role match an allowed rule. If the user holds a permitted role in a different portal, raises `PortalMismatchError` (handled in `Backend/src/main.py` as `403` with `code="PORTAL_MISMATCH"`). Otherwise raises `403 Insufficient permissions`.
- **`resolve_scoped_university_id`**: Allows `requested_university_id` override only when `active_portal == "staff"` and `ADMIN`; locks `UNI_ADMIN` strictly to `current_user.university_id` (`403` on cross-university requests).
- **Team Captain Guard (`Backend/src/Services/Teams/Controllers/teamController.py`)**: `apply_tournament()` verifies `payload.captainCertified` and `repo.is_team_captain(user_id, payload.teamId)` (unless `is_admin=True`), returning `403` for non-captain teammates.

### Router Protection Matrix

| Router Prefix / File | Endpoints | Guard Dependency | Required `(active_portal, role)` |
| :--- | :--- | :--- | :--- |
| `/api/public/*` | Public landing & fan hub | None (public) | Public |
| `/api/university/directory`, `/api/teams/preview` | Public directory & rate-limited team code preview | None (public; `/teams/preview` rate-limited) | Public |
| `/api/athlete/*` (`athleteRoutes.py`, `Athlete/dependencies.py`) | `/onboarding`, `/dashboard`, `/profile`, `/documents` | `require_athlete_portal` / `get_current_athlete_id` | `("athlete", ATHLETE \| ADMIN)` |
| `/api/teams/*` & `/api/tournaments/{id}/apply` (`teamRoutes.py`) | Teams hub, create, join, leave, tournament apply | `require_athlete_portal` (+ captain check on apply) | `("athlete", ATHLETE \| ADMIN)` |
| `/api/organizer/*` (`organizerRoutes.py`, `Organizer/dependencies.py`) | Dashboard, tournaments CRUD, bracket, schedule, teams/rosters, fixtures, review desk | `require_staff_role` / `require_staff_user` (`require_staff_portal`) | `("staff", ORGANIZER \| ADMIN)` |
| `/api/organizer/tournaments/{id}` (`DELETE`), `/api/organizer/teams/{id}` (`DELETE`) | Destructive soft-deletes | `require_admin_role` (`require_admin_portal`) | `("staff", ADMIN)` |
| `/api/admin/*` (`adminRoutes.py`) & `POST /api/auth/invitations` | Admin dashboard, user directory, role/status updates, invitations | `require_admin_portal` | `("staff", ADMIN)` |
| `/api/university/*` (`universityRoutes.py`) | `/onboarding`, `/students`, `/students/{id}/clearance`, `/teams`, `/teams/{id}/clearance` | `require_university_portal` + `resolve_scoped_university_id` | `("university", UNI_ADMIN)` OR `("staff", ADMIN)` |
| `/api/scout/*` (`scoutRoutes.py`) | `/athletes`, `/bookmarks` | `require_scout_portal` | `("scout", SCOUT)` OR `("staff", ADMIN)` |

---

## 6. Tiered PII DTOs & Audit Logging

### User DTO Tiers

| Tier | Schema / Endpoint | Included Fields | Strictly Omitted |
| :--- | :--- | :--- | :--- |
| **Tier 1 (Session Identity)** | `AuthIdentityDTO` (`/api/auth/login`, `/me`, `/refresh`, `/register`, `/invitations/accept`) | `id`, `email`, `firstName`, `lastName`, `fullName`, `roles`, `role`, `activePortal`, `universityId`, `isActive`, `isOnboardingComplete`, `emailVerified`, `verificationStatus` | `password_hash`, `national_id_number`, `national_id_front_url`, `national_id_back_url`, `student_id_card_url` |
| **Tier 2 (Public Scouting)** | `ScoutAthleteItem` (`/api/scout/athletes`) | `id`, `fullName`, `university`, `sport`, `primaryPosition`, `age`, `heightCm`, `dominantFoot`, `avatarUrl`, `stats`, `isBookmarked` | `email`, `phone`, `password_hash`, all KYC fields |
| **Tier 3 (Self / Accredited KYC)** | `AthleteProfileResponse` (`/api/athlete/profile` — owner only), `VerificationDeskResponse` (`/api/organizer/review`), `StudentIdQueueResponse` (`/api/university/students`) | Profile, medical clearance, student/national IDs & signed document URLs | `password_hash`; staff & registrar reads emit `KYC_PII_ACCESSED` audit events |

### Recorded `audit_logs` Events

| `event_type` | Written By | Trigger |
| :--- | :--- | :--- |
| `AUTH_LOGIN_FAILED` | `authControllers.py` | Invalid password for an existing account |
| `AUTH_TOKEN_REUSE_REVOKED` | `rpc_rotate_refresh_session` (`db.sql`) | Replayed/already-rotated refresh token; entire family revoked |
| `AUTH_LOGOUT_ALL` | `authControllers.py` | User triggered `POST /api/auth/logout-all` |
| `PASSWORD_RESET_COMPLETED` | `rpc_consume_action_token` (`db.sql`) | Successful password reset (sessions revoked + `token_version` bumped) |
| `INVITATION_CREATED` | `authControllers.py` | Admin created a staff/uni/scout/admin invitation |
| `INVITATION_ACCEPTED` | `rpc_accept_invitation` (`db.sql`) | Invitee redeemed invitation (`user_created` or `role_appended`) |
| `KYC_PII_ACCESSED` | `organizerRoutes.py`, `universityRoutes.py` | Staff or University Registrar viewed KYC verification queue |
| `STUDENT_CLEARANCE_UPDATED` | `universityRoutes.py` | Registrar/Admin approved or rejected a student ID |
| `TEAM_CLEARANCE_UPDATED` | `universityRoutes.py` | Registrar/Admin approved or rejected a campus team |
| `USER_ROLE_CHANGED` | `supaBase_adminRepository.py` | Admin modified a user's role |
| `USER_SUSPENDED` / `USER_REACTIVATED` | `supaBase_adminRepository.py` | Admin suspended or reactivated an account |

---

## 7. Pluggable `EmailService` & Configuration

### Architecture (`Backend/src/Services/Email/`)

- **`EmailService` (`interface.py`)**: Abstract base class with four methods:
  - `send_password_reset(to_email, reset_url, *, first_name=None, expires_in_minutes=60)`
  - `send_email_verification(to_email, verify_url, *, first_name=None, expires_in_minutes=60)`
  - `send_invitation(to_email, invite_url, *, role, invited_by_email=None, expires_in_hours=72)`
  - `send_password_changed_notice(to_email, *, first_name=None, login_url=None)`
- **Templates (`templates.py`)**: Builds multipart `text/plain` + responsive dark/crimson FNCTN `text/html` bodies with `html.escape()` on all interpolated values.
- **Providers (`providers/`):**
  - `ConsoleEmailService` (`EMAIL_PROVIDER=console`): Default for local dev and `pytest`. Prints recipient, subject, and full clickable frontend URL to `stdout` with zero network calls.
  - `SMTPEmailService` (`EMAIL_PROVIDER=smtp`): Uses Python stdlib `smtplib` + `email.message.EmailMessage` (`formataddr`). Port `587` with `SMTP_USE_TLS=true` performs `ehlo()` → `starttls(context=ssl.create_default_context())` → `ehlo()` → `login()` → `send_message()` (Gmail STARTTLS compatible). Port `465` with `SMTP_USE_TLS=true` uses implicit `smtplib.SMTP_SSL`.
- **Non-Blocking Background Dispatch (`factory.py`):** Auth routes inject `BackgroundTasks` and `EmailService = Depends(get_email_service)` and queue `dispatch_email_safely(fn, ...)`. Because `dispatch_email_safely` is a synchronous `def`, Starlette/FastAPI executes it inside AnyIO's worker threadpool (`anyio.to_thread.run_sync`), so blocking `smtplib` I/O never stalls the async event loop, never delays HTTP responses, and logs delivery failures without breaking the request.

### Auth & Email Environment Variables (`Backend/.env.example`)

| Variable | Default (`config.py`) | Purpose |
| :--- | :--- | :--- |
| `PORT` | `8000` | FastAPI listen port |
| `ENVIRONMENT` | `development` | `development` or `production` (controls error sanitization & cookie defaults) |
| `ALLOWED_ORIGINS` | `http://localhost:8443,...` | Comma-separated explicit origins for CORS & CSRF `Origin` checks |
| `FRONTEND_URL` | First `ALLOWED_ORIGINS` entry | Base URL used by `build_frontend_url()` for email links |
| `SUPABASE_URL` | *(required)* | Supabase project URL |
| `SUPABASE_KEY` | *(required)* | Supabase anon/publishable key (local dev) |
| `SUPABASE_SERVICE_ROLE_KEY` | *(unset in dev)* | **Required in production** (`SUPABASE_ADMIN_KEY` prefers this over `SUPABASE_KEY`) |
| `JWT_SECRET` | *(required)* | HS256 signing secret (generate >=32 random bytes for production) |
| `JWT_ISSUER` / `JWT_AUDIENCE` | `fnctn-api` / `fnctn-web` | Expected JWT `iss` and `aud` claims |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `15` | Access JWT & `fnctn_access` cookie TTL |
| `REFRESH_TOKEN_EXPIRE_DAYS` | `14` | Refresh session & `fnctn_refresh` / `fnctn_csrf` cookie TTL |
| `ACTION_TOKEN_EXPIRE_MINUTES` | `60` | TTL for `EMAIL_VERIFY` and `PASSWORD_RESET` tokens |
| `INVITATION_EXPIRE_HOURS` | `72` | Default TTL for `user_invitations` |
| `COOKIE_SECURE` | `true` in prod, `false` in dev | Sets `Secure` attribute on auth cookies |
| `COOKIE_SAMESITE` | `none` if Secure else `lax` | Sets `SameSite` attribute (`lax` \| `strict` \| `none`) |
| `COOKIE_DOMAIN` | *(unset)* | Optional shared root domain (e.g., `.fnctn.eg`) |
| `EMAIL_PROVIDER` | `console` | Active provider key in `PROVIDER_REGISTRY` (`console`, `smtp`, etc.) |
| `EMAIL_FROM_NAME` | `FNCTN` | Display name in `From` header |
| `EMAIL_FROM_ADDRESS` | `no-reply@fnctn.eg` | Sender email address in `From` header |
| `SMTP_HOST` | `""` | SMTP server hostname (e.g., `smtp.gmail.com`) |
| `SMTP_PORT` | `587` | SMTP port (`587` STARTTLS or `465` implicit SSL) |
| `SMTP_USE_TLS` | `true` | Enables STARTTLS (port 587) or SSL (port 465) |
| `SMTP_USERNAME` | `""` | SMTP authentication username |
| `SMTP_PASSWORD` | `""` | SMTP password / App Password |
| `SMTP_TIMEOUT_SECONDS` | `15` | Socket timeout in seconds for SMTP connections |

### Adding a Production Provider (Brevo / Resend / Amazon SES)

1. Create a new provider class implementing `EmailService` under `Backend/src/Services/Email/providers/` (e.g., `resend.py` or `brevo.py`) using the shared HTML/text builders in `Email/templates.py`.
2. Add its env var (e.g., `RESEND_API_KEY`) to `Backend/src/config.py` and `Backend/.env.example`.
3. Register a builder function in `PROVIDER_REGISTRY` inside `Backend/src/Services/Email/factory.py`:
   ```python
   PROVIDER_REGISTRY["resend"] = _build_resend_provider
   ```
4. Set `EMAIL_PROVIDER=resend` in production `.env`. Zero changes are needed in auth routes or controllers.

---

## 8. Step-by-Step Guide: Testing Forgot Password Locally With Gmail SMTP

> **WARNING — Development & Closed Testing Only:** Personal Gmail SMTP has a hard sending limit (~500 emails/day), triggers automated Google security blocks under burst traffic, and cannot authenticate your custom domain. **Never use Gmail SMTP in production**—swap to Brevo, Resend, or Amazon SES on a verified sending subdomain with SPF/DKIM/DMARC before launch.

### Step 1: Google Account Prerequisites
1. Use a dedicated Gmail account (recommended when sharing a test setup with teammates), e.g., `yourapp.noreply@gmail.com`.
2. Open Google Account → **Security** and enable **2-Step Verification**. *(Mandatory: Google rejects regular account passwords on SMTP login.)*

### Step 2: Generate a 16-Character App Password
1. Navigate to [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords) (or search **"App passwords"** in Google Account settings).
2. Enter an app name such as `FNCTN Local Auth` and click **Create**.
3. Copy the generated 16-character password and **remove all spaces** when pasting into `.env`.

### Step 3: Configure `Backend/.env`

Add or update the following keys in `Backend/.env` (**no inline `#` comments on value lines**, **no spaces in `SMTP_PASSWORD`**, and ensure `Backend/.env` stays gitignored and is never committed):

```env
FRONTEND_URL=http://localhost:5173
EMAIL_PROVIDER=smtp
EMAIL_FROM_NAME=FNCTN
EMAIL_FROM_ADDRESS=yourapp.noreply@gmail.com
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USE_TLS=true
SMTP_USERNAME=yourapp.noreply@gmail.com
SMTP_PASSWORD=your16charapppassword
```

- `EMAIL_FROM_ADDRESS` must match `SMTP_USERNAME` (Gmail rewrites or rejects mismatched sender addresses).
- `FRONTEND_URL` must match the exact origin where your Vite dev server is running (e.g., `http://localhost:5173` or `http://localhost:8443`).
- Switch back to `EMAIL_PROVIDER=console` anytime for offline development (automated `pytest` suites always pin `EMAIL_PROVIDER=console` automatically).

### Step 4: End-to-End Verification Checklist

1. **Restart FastAPI** so `config.py` reloads `.env` (`cd Backend/src && uvicorn main:app --reload`).
2. **Sign in** as a test user in one browser tab (keep note of their active session).
3. Open `/forgot-password`, enter the test user's email, and click **Send Reset Instructions**.
   - Confirm the response returns `200 OK` immediately (email sends in `BackgroundTasks`).
4. **Verify prior-token invalidation (optional before clicking):** Request a *second* reset for the same email. Confirm two emails arrive and that the **first** email's link fails with `400` when submitted while the **second** link succeeds.
5. Open the latest email in your inbox (check **Spam** if testing from a new Gmail account) and confirm it renders both branded HTML and a clickable `http://localhost:5173/reset-password?token=...` link.
6. Click the link, enter a new password (min 8 chars), and submit **Update Password**.
7. Confirm all 5 post-reset guarantees:
   - **(a) Global session invalidation:** Reloading or calling `GET /api/auth/me` with the previous session cookie returns `401 Unauthorized`.
   - **(b) Single-use token:** Re-submitting the same `/reset-password?token=...` link fails cleanly with `400`.
   - **(c) Prior token invalidation:** Any earlier unused reset link for that user is rejected with `400`.
   - **(d) Security notice email:** A *"Your FNCTN password was changed"* email arrives containing the role-matched portal login link (`/login/staff` for `ADMIN`/`ORGANIZER`, `/login/university` for `UNI_ADMIN`, `/login/scout` for `SCOUT`, `/login/athlete` for `ATHLETE`).
   - **(e) Login with new password:** Signing in with the new password succeeds (`200 OK`); the old password fails (`401`).

---

## 9. Running Backend Tests

Both suites force `EMAIL_PROVIDER=console` before importing `main.py`, use in-memory fake repositories mirroring exact SQL RPC semantics, and make zero network calls:

```bash
# From Backend/
pytest tests/test_auth_and_rbac.py -v
pytest tests/test_email_service.py -v

# Or run both together:
pytest tests/test_auth_and_rbac.py tests/test_email_service.py -v
```

- `tests/test_auth_and_rbac.py`: Covers athlete registration, anti-escalation (`extra="forbid"`), portal-aware login, empty-hash rejection, `X-User-Id` spoofing rejection, refresh rotation + reuse family revocation, `logout-all` & admin suspension instant JWT invalidation, race-safe email verification & password reset, new + existing athlete invite redemption, CSRF protection, full portal/role/university/captain RBAC, PII non-leakage, rate limiting (`429`), and dual-role portal-scoped session isolation (`403 PORTAL_MISMATCH` + prior session revocation).
- `tests/test_email_service.py`: Covers `ConsoleEmailService` stdout links, `SMTPEmailService` STARTTLS multipart + HTML escaping, provider validation & pluggable `PROVIDER_REGISTRY`, URL encoding, `BackgroundTasks` dispatch for all 4 auth flows, prior `PASSWORD_RESET` token invalidation, non-existent/suspended non-disclosure, failure resilience, role-based login URL resolution, and sync threadpool verification of `dispatch_email_safely`.
