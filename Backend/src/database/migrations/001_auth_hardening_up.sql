-- ============================================================================
-- Migration: 001_auth_hardening_up.sql
-- Purpose:
--   Minimal, surgical schema hardening for multi-portal cookie/session auth,
--   refresh token rotation & reuse detection, invite-only non-athlete
--   provisioning, one-time email/reset action tokens, PII scrubbing in
--   athlete_profiles.cumulative_stats, and atomic PostgreSQL RPC functions
--   for PostgREST / supabase-py.
--
-- Safety:
--   - Preserves existing users, user_sessions, athlete_profiles, audit_logs,
--     roles user_role[] + GIN index, soft deletes, and triggers.
--   - Safe for existing rows (grandfathers active users' email_verified_at,
--     defaults is_active=TRUE, token_version=1, token_family_id=gen_random_uuid()).
--   - Do NOT execute automatically; review and run against target PostgreSQL DB.
-- ============================================================================

BEGIN;

-- ==========================================
-- 1. HARDEN `users` TABLE
-- ==========================================
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS token_version INT NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMP WITH TIME ZONE;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_users_token_version_positive'
          AND conrelid = 'users'::regclass
    ) THEN
        ALTER TABLE users
            ADD CONSTRAINT chk_users_token_version_positive CHECK (token_version >= 1);
    END IF;
END $$;

-- Grandfather existing active users as email-verified so current accounts are not disrupted
UPDATE users
SET email_verified_at = NOW()
WHERE deleted_at IS NULL
  AND email_verified_at IS NULL;

-- Normalize existing emails to trimmed lowercase to align with uq_users_active_email
UPDATE users
SET email = LOWER(TRIM(email))
WHERE email <> LOWER(TRIM(email));

-- Enforce lowercase trimmed emails on all future inserts & updates
CREATE OR REPLACE FUNCTION normalize_user_email()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.email IS NOT NULL THEN
        NEW.email = LOWER(TRIM(NEW.email));
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_users_normalize_email ON users;
CREATE TRIGGER trg_users_normalize_email
BEFORE INSERT OR UPDATE OF email ON users
FOR EACH ROW
EXECUTE FUNCTION normalize_user_email();

CREATE INDEX IF NOT EXISTS idx_users_active
    ON users (is_active)
    WHERE deleted_at IS NULL;

-- ==========================================
-- 2. HARDEN `user_sessions` FOR ROTATION & REUSE DETECTION
-- ==========================================
ALTER TABLE user_sessions
    ADD COLUMN IF NOT EXISTS token_family_id UUID NOT NULL DEFAULT gen_random_uuid(),
    ADD COLUMN IF NOT EXISTS replaced_by_id UUID REFERENCES user_sessions(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS last_used_at TIMESTAMP WITH TIME ZONE;

CREATE INDEX IF NOT EXISTS idx_user_sessions_family
    ON user_sessions (token_family_id);

CREATE INDEX IF NOT EXISTS idx_user_sessions_replaced_by
    ON user_sessions (replaced_by_id)
    WHERE replaced_by_id IS NOT NULL;

-- ==========================================
-- 3. INVITE-ONLY NON-ATHLETE PROVISIONING (`user_invitations`)
-- ==========================================
CREATE TABLE IF NOT EXISTS user_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL,
    role user_role NOT NULL CHECK (role <> 'ATHLETE'),
    university_id UUID REFERENCES universities(id) ON DELETE RESTRICT,
    token_hash VARCHAR(64) UNIQUE NOT NULL,
    invited_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    accepted_at TIMESTAMP WITH TIME ZONE,
    revoked_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_invitation_uni_admin_requires_university CHECK (
        role <> 'UNI_ADMIN' OR university_id IS NOT NULL
    ),
    CONSTRAINT chk_invitation_not_both_accepted_and_revoked CHECK (
        accepted_at IS NULL OR revoked_at IS NULL
    )
);

DROP TRIGGER IF EXISTS trg_user_invitations_normalize_email ON user_invitations;
CREATE TRIGGER trg_user_invitations_normalize_email
BEFORE INSERT OR UPDATE OF email ON user_invitations
FOR EACH ROW
EXECUTE FUNCTION normalize_user_email();

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_invitations_pending_email_role
    ON user_invitations (LOWER(email), role)
    WHERE accepted_at IS NULL AND revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_user_invitations_email
    ON user_invitations (LOWER(email));

CREATE INDEX IF NOT EXISTS idx_user_invitations_invited_by
    ON user_invitations (invited_by, created_at DESC);

-- ==========================================
-- 4. ONE-TIME ACTION TOKENS (`auth_action_tokens`)
-- ==========================================
CREATE TABLE IF NOT EXISTS auth_action_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    purpose VARCHAR(32) NOT NULL CHECK (purpose IN ('EMAIL_VERIFY', 'PASSWORD_RESET')),
    token_hash VARCHAR(64) UNIQUE NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    consumed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_auth_action_tokens_active
    ON auth_action_tokens (user_id, purpose, expires_at)
    WHERE consumed_at IS NULL;

-- ==========================================
-- 5. SCRUB LEAKED PII FROM `athlete_profiles.cumulative_stats`
-- ==========================================
UPDATE athlete_profiles
SET cumulative_stats = cumulative_stats - 'nationalIdNumber' - 'national_id_number'
WHERE cumulative_stats ? 'nationalIdNumber'
   OR cumulative_stats ? 'national_id_number';

-- ==========================================
-- 6. ATOMIC POSTGRESQL RPC FUNCTIONS (PostgREST / supabase-py)
-- ==========================================

-- 6A. Atomic Refresh Session Rotation + Reuse/Theft Detection
CREATE OR REPLACE FUNCTION rpc_rotate_refresh_session(
    p_token_hash VARCHAR,
    p_new_token_hash VARCHAR,
    p_new_expires_at TIMESTAMP WITH TIME ZONE,
    p_user_agent TEXT DEFAULT NULL,
    p_ip_address TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
    v_session user_sessions%ROWTYPE;
    v_user RECORD;
    v_new_session_id UUID;
    v_actor_email VARCHAR(255);
    v_ip INET;
BEGIN
    -- Parse optional IP safely so malformed proxy headers never break session rotation
    IF NULLIF(TRIM(p_ip_address), '') IS NOT NULL THEN
        BEGIN
            v_ip := TRIM(p_ip_address)::INET;
        EXCEPTION
            WHEN invalid_text_representation THEN
                v_ip := NULL;
        END;
    END IF;

    -- Lock the presented session row to serialize concurrent refresh attempts
    SELECT * INTO v_session
    FROM user_sessions
    WHERE token_hash = p_token_hash
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('status', 'INVALID');
    END IF;

    -- Reuse detection: token was already rotated or explicitly revoked.
    -- IMPORTANT: Returns status JSONB without raising an exception so family
    -- revocation and audit log insert commit cleanly.
    IF v_session.revoked_at IS NOT NULL OR v_session.replaced_by_id IS NOT NULL THEN
        UPDATE user_sessions
        SET revoked_at = NOW()
        WHERE token_family_id = v_session.token_family_id
          AND revoked_at IS NULL;

        SELECT email INTO v_actor_email
        FROM users
        WHERE id = v_session.user_id;

        INSERT INTO audit_logs (
            event_type,
            description,
            actor_user_id,
            actor_email,
            entity_type,
            entity_id,
            metadata
        ) VALUES (
            'AUTH_TOKEN_REUSE_REVOKED',
            'Refresh token reuse detected; entire session token family revoked.',
            v_session.user_id,
            COALESCE(v_actor_email, 'unknown@fnctn.eg'),
            'user_session',
            v_session.id,
            jsonb_build_object(
                'token_family_id', v_session.token_family_id,
                'ip_address', COALESCE(v_ip::TEXT, ''),
                'user_agent', COALESCE(p_user_agent, '')
            )
        );

        RETURN jsonb_build_object(
            'status', 'REUSE_DETECTED',
            'user_id', v_session.user_id,
            'token_family_id', v_session.token_family_id
        );
    END IF;

    -- Expired session check
    IF v_session.expires_at <= NOW() THEN
        UPDATE user_sessions
        SET revoked_at = NOW(),
            last_used_at = NOW()
        WHERE id = v_session.id;

        RETURN jsonb_build_object(
            'status', 'EXPIRED',
            'user_id', v_session.user_id
        );
    END IF;

    -- Verify user still exists, is active, and is not soft-deleted
    SELECT
        id,
        email,
        first_name,
        last_name,
        full_name,
        roles,
        university_id,
        is_active,
        token_version,
        email_verified_at,
        is_onboarding_complete,
        verification_status,
        deleted_at
    INTO v_user
    FROM users
    WHERE id = v_session.user_id
    FOR SHARE;

    IF NOT FOUND OR v_user.deleted_at IS NOT NULL OR NOT v_user.is_active THEN
        UPDATE user_sessions
        SET revoked_at = NOW()
        WHERE token_family_id = v_session.token_family_id
          AND revoked_at IS NULL;

        RETURN jsonb_build_object(
            'status', 'USER_INACTIVE',
            'user_id', v_session.user_id
        );
    END IF;

    -- Atomically insert rotated child session and mark parent session replaced/revoked
    INSERT INTO user_sessions (
        user_id,
        token_hash,
        token_family_id,
        user_agent,
        ip_address,
        expires_at,
        last_used_at
    ) VALUES (
        v_session.user_id,
        p_new_token_hash,
        v_session.token_family_id,
        p_user_agent,
        v_ip,
        p_new_expires_at,
        NOW()
    )
    RETURNING id INTO v_new_session_id;

    UPDATE user_sessions
    SET revoked_at = NOW(),
        replaced_by_id = v_new_session_id,
        last_used_at = NOW()
    WHERE id = v_session.id;

    RETURN jsonb_build_object(
        'status', 'OK',
        'session_id', v_new_session_id,
        'token_family_id', v_session.token_family_id,
        'user', jsonb_build_object(
            'id', v_user.id,
            'email', v_user.email,
            'first_name', v_user.first_name,
            'last_name', v_user.last_name,
            'full_name', v_user.full_name,
            'roles', to_jsonb(v_user.roles),
            'university_id', v_user.university_id,
            'is_active', v_user.is_active,
            'token_version', v_user.token_version,
            'email_verified_at', v_user.email_verified_at,
            'is_onboarding_complete', v_user.is_onboarding_complete,
            'verification_status', v_user.verification_status
        )
    );
END;
$$;

-- 6B. Atomic Athlete Self-Registration (`users` + `athlete_profiles` + `EMAIL_VERIFY` token)
CREATE OR REPLACE FUNCTION rpc_register_athlete(
    p_email VARCHAR,
    p_password_hash VARCHAR,
    p_first_name VARCHAR DEFAULT '',
    p_last_name VARCHAR DEFAULT '',
    p_verify_token_hash VARCHAR DEFAULT NULL,
    p_verify_expires_at TIMESTAMP WITH TIME ZONE DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
    v_email VARCHAR(255);
    v_first_name VARCHAR(100);
    v_last_name VARCHAR(100);
    v_user RECORD;
BEGIN
    v_email := LOWER(TRIM(p_email));

    IF v_email IS NULL OR v_email = '' THEN
        RETURN jsonb_build_object('status', 'invalid_email');
    END IF;

    IF EXISTS (
        SELECT 1
        FROM users
        WHERE LOWER(email) = v_email
          AND deleted_at IS NULL
    ) THEN
        RETURN jsonb_build_object('status', 'email_exists');
    END IF;

    v_first_name := COALESCE(NULLIF(TRIM(p_first_name), ''), SPLIT_PART(v_email, '@', 1));
    v_last_name := COALESCE(TRIM(p_last_name), '');

    INSERT INTO users (
        email,
        password_hash,
        first_name,
        last_name,
        roles,
        is_active,
        token_version,
        email_verified_at,
        is_onboarding_complete
    ) VALUES (
        v_email,
        p_password_hash,
        v_first_name,
        v_last_name,
        ARRAY['ATHLETE']::user_role[],
        TRUE,
        1,
        NULL,
        FALSE
    )
    RETURNING
        id,
        email,
        first_name,
        last_name,
        full_name,
        roles,
        university_id,
        is_active,
        token_version,
        email_verified_at,
        is_onboarding_complete,
        verification_status
    INTO v_user;

    INSERT INTO athlete_profiles (user_id)
    VALUES (v_user.id);

    IF p_verify_token_hash IS NOT NULL AND p_verify_expires_at IS NOT NULL THEN
        INSERT INTO auth_action_tokens (
            user_id,
            purpose,
            token_hash,
            expires_at
        ) VALUES (
            v_user.id,
            'EMAIL_VERIFY',
            p_verify_token_hash,
            p_verify_expires_at
        );
    END IF;

    RETURN jsonb_build_object(
        'status', 'created',
        'user', jsonb_build_object(
            'id', v_user.id,
            'email', v_user.email,
            'first_name', v_user.first_name,
            'last_name', v_user.last_name,
            'full_name', v_user.full_name,
            'roles', to_jsonb(v_user.roles),
            'university_id', v_user.university_id,
            'is_active', v_user.is_active,
            'token_version', v_user.token_version,
            'email_verified_at', v_user.email_verified_at,
            'is_onboarding_complete', v_user.is_onboarding_complete,
            'verification_status', v_user.verification_status
        )
    );
EXCEPTION
    WHEN unique_violation THEN
        RETURN jsonb_build_object('status', 'email_exists');
END;
$$;

-- 6C. Atomic Invite Redemption (supports creating new user OR upgrading existing active ATHLETE)
CREATE OR REPLACE FUNCTION rpc_accept_invitation(
    p_token_hash VARCHAR,
    p_password_hash VARCHAR DEFAULT NULL,
    p_first_name VARCHAR DEFAULT NULL,
    p_last_name VARCHAR DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
    v_invite user_invitations%ROWTYPE;
    v_existing users%ROWTYPE;
    v_user RECORD;
    v_new_roles user_role[];
    v_mode VARCHAR(32);
    v_first_name VARCHAR(100);
    v_last_name VARCHAR(100);
BEGIN
    -- Lock invitation row to prevent double-redemption races
    SELECT * INTO v_invite
    FROM user_invitations
    WHERE token_hash = p_token_hash
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('status', 'invalid');
    END IF;

    IF v_invite.revoked_at IS NOT NULL THEN
        RETURN jsonb_build_object('status', 'revoked');
    END IF;

    IF v_invite.accepted_at IS NOT NULL THEN
        RETURN jsonb_build_object('status', 'already_accepted');
    END IF;

    IF v_invite.expires_at <= NOW() THEN
        RETURN jsonb_build_object('status', 'expired');
    END IF;

    -- Check whether an active user with this email already exists (e.g., an ATHLETE promoted to ORGANIZER/UNI_ADMIN)
    SELECT * INTO v_existing
    FROM users
    WHERE LOWER(email) = LOWER(v_invite.email)
      AND deleted_at IS NULL
    FOR UPDATE;

    IF FOUND THEN
        IF NOT v_existing.is_active THEN
            RETURN jsonb_build_object('status', 'user_suspended');
        END IF;

        v_new_roles := CASE
            WHEN v_invite.role = ANY(v_existing.roles) THEN v_existing.roles
            ELSE array_append(v_existing.roles, v_invite.role)
        END;

        UPDATE users
        SET roles = v_new_roles,
            university_id = COALESCE(v_invite.university_id, university_id),
            email_verified_at = COALESCE(email_verified_at, NOW()),
            token_version = token_version + 1,
            first_name = CASE
                WHEN TRIM(first_name) = '' AND NULLIF(TRIM(p_first_name), '') IS NOT NULL
                    THEN TRIM(p_first_name)
                ELSE first_name
            END,
            last_name = CASE
                WHEN TRIM(last_name) = '' AND NULLIF(TRIM(p_last_name), '') IS NOT NULL
                    THEN TRIM(p_last_name)
                ELSE last_name
            END
        WHERE id = v_existing.id
        RETURNING
            id,
            email,
            first_name,
            last_name,
            full_name,
            roles,
            university_id,
            is_active,
            token_version,
            email_verified_at,
            is_onboarding_complete,
            verification_status
        INTO v_user;

        v_mode := 'role_appended';
    ELSE
        IF p_password_hash IS NULL OR TRIM(p_password_hash) = '' THEN
            RETURN jsonb_build_object('status', 'password_required');
        END IF;

        v_first_name := COALESCE(NULLIF(TRIM(p_first_name), ''), SPLIT_PART(LOWER(TRIM(v_invite.email)), '@', 1));
        v_last_name := COALESCE(TRIM(p_last_name), '');

        INSERT INTO users (
            email,
            password_hash,
            first_name,
            last_name,
            roles,
            university_id,
            is_active,
            token_version,
            email_verified_at,
            is_onboarding_complete
        ) VALUES (
            LOWER(TRIM(v_invite.email)),
            p_password_hash,
            v_first_name,
            v_last_name,
            ARRAY[v_invite.role]::user_role[],
            v_invite.university_id,
            TRUE,
            1,
            NOW(),
            TRUE
        )
        RETURNING
            id,
            email,
            first_name,
            last_name,
            full_name,
            roles,
            university_id,
            is_active,
            token_version,
            email_verified_at,
            is_onboarding_complete,
            verification_status
        INTO v_user;

        v_mode := 'user_created';
    END IF;

    UPDATE user_invitations
    SET accepted_at = NOW()
    WHERE id = v_invite.id;

    INSERT INTO audit_logs (
        event_type,
        description,
        actor_user_id,
        actor_email,
        entity_type,
        entity_id,
        metadata
    ) VALUES (
        'INVITATION_ACCEPTED',
        'Invitation accepted for role ' || v_invite.role::TEXT || ' (' || v_mode || ').',
        v_user.id,
        v_user.email,
        'user_invitation',
        v_invite.id,
        jsonb_build_object(
            'role', v_invite.role,
            'university_id', v_invite.university_id,
            'invited_by', v_invite.invited_by,
            'mode', v_mode
        )
    );

    RETURN jsonb_build_object(
        'status', 'accepted',
        'mode', v_mode,
        'password_unchanged', (v_mode = 'role_appended'),
        'user', jsonb_build_object(
            'id', v_user.id,
            'email', v_user.email,
            'first_name', v_user.first_name,
            'last_name', v_user.last_name,
            'full_name', v_user.full_name,
            'roles', to_jsonb(v_user.roles),
            'university_id', v_user.university_id,
            'is_active', v_user.is_active,
            'token_version', v_user.token_version,
            'email_verified_at', v_user.email_verified_at,
            'is_onboarding_complete', v_user.is_onboarding_complete,
            'verification_status', v_user.verification_status
        )
    );
END;
$$;

-- 6D. Atomic One-Time Action Token Consumption (EMAIL_VERIFY & PASSWORD_RESET)
CREATE OR REPLACE FUNCTION rpc_consume_action_token(
    p_token_hash VARCHAR,
    p_purpose VARCHAR,
    p_new_password_hash VARCHAR DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
    v_token auth_action_tokens%ROWTYPE;
    v_user RECORD;
BEGIN
    IF p_purpose NOT IN ('EMAIL_VERIFY', 'PASSWORD_RESET') THEN
        RETURN jsonb_build_object('status', 'INVALID_PURPOSE');
    END IF;

    SELECT * INTO v_token
    FROM auth_action_tokens
    WHERE token_hash = p_token_hash
      AND purpose = p_purpose
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('status', 'INVALID');
    END IF;

    IF v_token.consumed_at IS NOT NULL THEN
        RETURN jsonb_build_object('status', 'ALREADY_USED');
    END IF;

    IF v_token.expires_at <= NOW() THEN
        RETURN jsonb_build_object('status', 'EXPIRED');
    END IF;

    SELECT id, email, is_active, deleted_at
    INTO v_user
    FROM users
    WHERE id = v_token.user_id
    FOR UPDATE;

    IF NOT FOUND OR v_user.deleted_at IS NOT NULL OR NOT v_user.is_active THEN
        RETURN jsonb_build_object('status', 'USER_INACTIVE');
    END IF;

    IF p_purpose = 'PASSWORD_RESET' THEN
        IF p_new_password_hash IS NULL OR TRIM(p_new_password_hash) = '' THEN
            RETURN jsonb_build_object('status', 'PASSWORD_REQUIRED');
        END IF;

        UPDATE users
        SET password_hash = p_new_password_hash,
            token_version = token_version + 1,
            email_verified_at = COALESCE(email_verified_at, NOW())
        WHERE id = v_user.id;

        -- Revoke all active refresh sessions so stolen tokens cannot survive a password reset
        UPDATE user_sessions
        SET revoked_at = NOW()
        WHERE user_id = v_user.id
          AND revoked_at IS NULL;

        -- Consume any other unconsumed password reset tokens for this user
        UPDATE auth_action_tokens
        SET consumed_at = NOW()
        WHERE user_id = v_user.id
          AND purpose = 'PASSWORD_RESET'
          AND consumed_at IS NULL;

        INSERT INTO audit_logs (
            event_type,
            description,
            actor_user_id,
            actor_email,
            entity_type,
            entity_id,
            metadata
        ) VALUES (
            'PASSWORD_RESET_COMPLETED',
            'Password reset completed; token_version incremented and all sessions revoked.',
            v_user.id,
            v_user.email,
            'user',
            v_user.id,
            '{}'::jsonb
        );
    ELSE
        UPDATE users
        SET email_verified_at = COALESCE(email_verified_at, NOW())
        WHERE id = v_user.id;

        UPDATE auth_action_tokens
        SET consumed_at = NOW()
        WHERE id = v_token.id;
    END IF;

    RETURN jsonb_build_object(
        'status', 'OK',
        'user_id', v_user.id,
        'email', v_user.email
    );
END;
$$;

-- Production Hardening Note (Supabase — MANDATORY PRE-PRODUCTION BLOCKER):
-- Backend/.env currently connects with SUPABASE_KEY (SUPABASE_SERVICE_ROLE_KEY is unset).
-- Once SUPABASE_SERVICE_ROLE_KEY is set in production, uncomment and run:
--   REVOKE ALL ON FUNCTION rpc_rotate_refresh_session(VARCHAR, VARCHAR, TIMESTAMP WITH TIME ZONE, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
--   GRANT EXECUTE ON FUNCTION rpc_rotate_refresh_session(VARCHAR, VARCHAR, TIMESTAMP WITH TIME ZONE, TEXT, TEXT) TO service_role;
--   REVOKE ALL ON FUNCTION rpc_register_athlete(VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, TIMESTAMP WITH TIME ZONE) FROM PUBLIC, anon, authenticated;
--   GRANT EXECUTE ON FUNCTION rpc_register_athlete(VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, TIMESTAMP WITH TIME ZONE) TO service_role;
--   REVOKE ALL ON FUNCTION rpc_accept_invitation(VARCHAR, VARCHAR, VARCHAR, VARCHAR) FROM PUBLIC, anon, authenticated;
--   GRANT EXECUTE ON FUNCTION rpc_accept_invitation(VARCHAR, VARCHAR, VARCHAR, VARCHAR) TO service_role;
--   REVOKE ALL ON FUNCTION rpc_consume_action_token(VARCHAR, VARCHAR, VARCHAR) FROM PUBLIC, anon, authenticated;
--   GRANT EXECUTE ON FUNCTION rpc_consume_action_token(VARCHAR, VARCHAR, VARCHAR) TO service_role;

COMMIT;
