-- ============================================================================
-- Migration: 003_tournament_visibility_and_featured_down.sql
-- Purpose:
--   Clean rollback of 003_tournament_visibility_and_featured_up.sql.
--   Drops the visibility/featured RPCs, indexes, CHECK constraint, and columns
--   from `tournaments`.
-- ============================================================================

BEGIN;

DROP FUNCTION IF EXISTS rpc_set_tournament_visibility(UUID, BOOLEAN);
DROP FUNCTION IF EXISTS rpc_set_featured_tournament(UUID);

DROP INDEX IF EXISTS idx_tournaments_public_listing;
DROP INDEX IF EXISTS uq_tournaments_single_featured;

ALTER TABLE tournaments
    DROP CONSTRAINT IF EXISTS chk_tournaments_featured_requires_published,
    DROP COLUMN IF EXISTS is_featured,
    DROP COLUMN IF EXISTS is_published;

NOTIFY pgrst, 'reload schema';

COMMIT;
