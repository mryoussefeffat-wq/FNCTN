-- ============================================================================
-- Migration: 003_tournament_visibility_and_featured_up.sql
-- Purpose:
--   Add organizer-controlled public website visibility (`is_published`) and
--   single-featured hero placeholder selection (`is_featured`) to
--   `tournaments`, enforced by database invariants and atomic PostgreSQL RPCs
--   for PostgREST / supabase-py.
--
-- Safety:
--   - Existing rows default safely to draft (`is_published = FALSE`,
--     `is_featured = FALSE`) so unreviewed fixtures never leak publicly.
--   - `chk_tournaments_featured_requires_published` guarantees a draft/hidden
--     tournament can never be featured.
--   - `uq_tournaments_single_featured` guarantees at most ONE non-deleted
--     tournament is featured at any moment.
--   - Do NOT execute automatically; review and run against target PostgreSQL DB.
-- ============================================================================

BEGIN;

-- ==========================================
-- 1. ADD VISIBILITY & FEATURED COLUMNS
-- ==========================================
ALTER TABLE tournaments
    ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS is_featured BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_tournaments_featured_requires_published'
          AND conrelid = 'tournaments'::regclass
    ) THEN
        ALTER TABLE tournaments
            ADD CONSTRAINT chk_tournaments_featured_requires_published
            CHECK (NOT is_featured OR is_published);
    END IF;
END $$;

-- ==========================================
-- 2. INDEXES (SINGLE FEATURED & PUBLIC LISTING)
-- ==========================================
CREATE UNIQUE INDEX IF NOT EXISTS uq_tournaments_single_featured
    ON tournaments ((1))
    WHERE is_featured = TRUE AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_tournaments_public_listing
    ON tournaments (is_featured DESC, start_date ASC NULLS LAST, created_at DESC)
    WHERE is_published = TRUE AND deleted_at IS NULL;

-- ==========================================
-- 3. ATOMIC POSTGRESQL RPC FUNCTIONS (PostgREST / supabase-py)
-- ==========================================

-- 3A. Atomically set (or clear when NULL) the single featured tournament
CREATE OR REPLACE FUNCTION rpc_set_featured_tournament(
    p_tournament_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
    v_target RECORD;
BEGIN
    -- Serialize concurrent featured-slot switches to prevent partial unique index races
    PERFORM pg_advisory_xact_lock(hashtext('fnctn_featured_tournament'));

    IF p_tournament_id IS NULL THEN
        UPDATE tournaments
        SET is_featured = FALSE
        WHERE is_featured = TRUE
          AND deleted_at IS NULL;

        RETURN jsonb_build_object(
            'status', 'cleared',
            'tournament_id', NULL,
            'is_featured', FALSE
        );
    END IF;

    SELECT id, is_published, is_featured, deleted_at
    INTO v_target
    FROM tournaments
    WHERE id = p_tournament_id
    FOR UPDATE;

    IF NOT FOUND OR v_target.deleted_at IS NOT NULL THEN
        RETURN jsonb_build_object('status', 'not_found');
    END IF;

    IF NOT v_target.is_published THEN
        RETURN jsonb_build_object(
            'status', 'not_published',
            'tournament_id', v_target.id
        );
    END IF;

    -- Clear any previously featured active tournament before featuring the new one
    UPDATE tournaments
    SET is_featured = FALSE
    WHERE is_featured = TRUE
      AND deleted_at IS NULL
      AND id <> p_tournament_id;

    UPDATE tournaments
    SET is_featured = TRUE
    WHERE id = p_tournament_id;

    RETURN jsonb_build_object(
        'status', 'ok',
        'tournament_id', p_tournament_id,
        'is_published', TRUE,
        'is_featured', TRUE
    );
END;
$$;

-- 3B. Atomically toggle tournament visibility (safely clears is_featured on unpublish)
CREATE OR REPLACE FUNCTION rpc_set_tournament_visibility(
    p_tournament_id UUID,
    p_is_published BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
    v_updated RECORD;
BEGIN
    PERFORM pg_advisory_xact_lock(hashtext('fnctn_featured_tournament'));

    UPDATE tournaments
    SET is_published = p_is_published,
        is_featured = CASE
            WHEN p_is_published THEN is_featured
            ELSE FALSE
        END
    WHERE id = p_tournament_id
      AND deleted_at IS NULL
    RETURNING id, is_published, is_featured
    INTO v_updated;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('status', 'not_found');
    END IF;

    RETURN jsonb_build_object(
        'status', 'ok',
        'tournament_id', v_updated.id,
        'is_published', v_updated.is_published,
        'is_featured', v_updated.is_featured
    );
END;
$$;

-- Production Hardening Note (Supabase — MANDATORY PRE-PRODUCTION BLOCKER):
-- Once SUPABASE_SERVICE_ROLE_KEY is configured in production, uncomment and run:
--   REVOKE ALL ON FUNCTION rpc_set_featured_tournament(UUID) FROM PUBLIC, anon, authenticated;
--   GRANT EXECUTE ON FUNCTION rpc_set_featured_tournament(UUID) TO service_role;
--   REVOKE ALL ON FUNCTION rpc_set_tournament_visibility(UUID, BOOLEAN) FROM PUBLIC, anon, authenticated;
--   GRANT EXECUTE ON FUNCTION rpc_set_tournament_visibility(UUID, BOOLEAN) TO service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
