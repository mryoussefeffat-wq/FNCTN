-- ============================================================================
-- Migration: 002_portal_scoped_sessions_up.sql
-- Purpose:
--   Add strict portal-scoped session isolation to `user_sessions` so a
--   dual-role user (e.g. ATHLETE + ORGANIZER/ADMIN/UNI_ADMIN) can only operate
--   in the single portal they explicitly signed into.
--
-- Changes:
--   1. Add `active_portal VARCHAR(32) NOT NULL DEFAULT 'athlete'` with CHECK
--      constraint IN ('athlete', 'staff', 'university', 'scout') to
--      `user_sessions`.
--   2. Update `rpc_rotate_refresh_session` to preserve `active_portal` on
--      rotated child sessions and return `active_portal` in the JSONB result.
-- ============================================================================

BEGIN;

-- 1. Add `active_portal` column & CHECK constraint on `user_sessions`
ALTER TABLE user_sessions
    ADD COLUMN IF NOT EXISTS active_portal VARCHAR(32) NOT NULL DEFAULT 'athlete';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_user_sessions_active_portal'
          AND conrelid = 'user_sessions'::regclass
    ) THEN
        ALTER TABLE user_sessions
            ADD CONSTRAINT chk_user_sessions_active_portal
            CHECK (active_portal IN ('athlete', 'staff', 'university', 'scout'));
    END IF;
END $$;

-- 2. Update `rpc_rotate_refresh_session` to preserve and return `active_portal`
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
    IF NULLIF(TRIM(p_ip_address), '') IS NOT NULL THEN
        BEGIN
            v_ip := TRIM(p_ip_address)::INET;
        EXCEPTION
            WHEN invalid_text_representation THEN
                v_ip := NULL;
        END;
    END IF;

    SELECT * INTO v_session
    FROM user_sessions
    WHERE token_hash = p_token_hash
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('status', 'INVALID');
    END IF;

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
                'active_portal', v_session.active_portal,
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

    INSERT INTO user_sessions (
        user_id,
        token_hash,
        token_family_id,
        active_portal,
        user_agent,
        ip_address,
        expires_at,
        last_used_at
    ) VALUES (
        v_session.user_id,
        p_new_token_hash,
        v_session.token_family_id,
        v_session.active_portal,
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
        'active_portal', v_session.active_portal,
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

COMMIT;
