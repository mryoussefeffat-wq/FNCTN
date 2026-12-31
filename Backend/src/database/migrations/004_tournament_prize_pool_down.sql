-- ============================================================================
-- Migration: 004_tournament_prize_pool_down.sql
-- Purpose:
--   Revert migration 004_tournament_prize_pool_up.sql by removing
--   `prize_pool_egp`, `show_prize_pool`, and the non-negative check constraint.
-- ============================================================================

BEGIN;

ALTER TABLE tournaments
    DROP CONSTRAINT IF EXISTS chk_tournaments_prize_pool_non_negative,
    DROP COLUMN IF EXISTS show_prize_pool,
    DROP COLUMN IF EXISTS prize_pool_egp;

NOTIFY pgrst, 'reload schema';

COMMIT;
