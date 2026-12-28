-- ============================================================================
-- Migration: 001_auth_hardening_down.sql
-- Purpose:
--   Clean rollback of 001_auth_hardening_up.sql.
--   Drops the 3 auth RPC functions, new tables (auth_action_tokens,
--   user_invitations), email normalization triggers/function, new indexes,
--   and added columns on user_sessions and users without touching pre-existing
--   tables or rows.
-- ============================================================================

BEGIN;

-- 1. Drop atomic auth RPC functions
DROP FUNCTION IF EXISTS rpc_consume_action_token(VARCHAR, VARCHAR, VARCHAR);
DROP FUNCTION IF EXISTS rpc_accept_invitation(VARCHAR, VARCHAR, VARCHAR, VARCHAR);
DROP FUNCTION IF EXISTS rpc_register_athlete(VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, TIMESTAMP WITH TIME ZONE);
DROP FUNCTION IF EXISTS rpc_rotate_refresh_session(VARCHAR, VARCHAR, TIMESTAMP WITH TIME ZONE, TEXT, TEXT);

-- 2. Drop one-time action tokens table
DROP INDEX IF EXISTS idx_auth_action_tokens_active;
DROP TABLE IF EXISTS auth_action_tokens;

-- 3. Drop user invitations table & triggers/indexes
DROP TRIGGER IF EXISTS trg_user_invitations_normalize_email ON user_invitations;
DROP INDEX IF EXISTS idx_user_invitations_invited_by;
DROP INDEX IF EXISTS idx_user_invitations_email;
DROP INDEX IF EXISTS uq_user_invitations_pending_email_role;
DROP TABLE IF EXISTS user_invitations;

-- 4. Revert user_sessions rotation & family columns
DROP INDEX IF EXISTS idx_user_sessions_replaced_by;
DROP INDEX IF EXISTS idx_user_sessions_family;
ALTER TABLE user_sessions
    DROP COLUMN IF EXISTS last_used_at,
    DROP COLUMN IF EXISTS replaced_by_id,
    DROP COLUMN IF EXISTS token_family_id;

-- 5. Revert users hardening columns & email normalization trigger
DROP INDEX IF EXISTS idx_users_active;
DROP TRIGGER IF EXISTS trg_users_normalize_email ON users;
DROP FUNCTION IF EXISTS normalize_user_email();
ALTER TABLE users
    DROP CONSTRAINT IF EXISTS chk_users_token_version_positive,
    DROP COLUMN IF EXISTS email_verified_at,
    DROP COLUMN IF EXISTS token_version,
    DROP COLUMN IF EXISTS is_active;

COMMIT;
