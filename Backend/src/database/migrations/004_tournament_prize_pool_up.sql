-- ============================================================================
-- Migration: 004_tournament_prize_pool_up.sql
-- Purpose:
--   Add organizer-configurable prize pool (`prize_pool_egp`) and explicit
--   public visibility toggle (`show_prize_pool`) to `tournaments`.
--
-- Safety:
--   - `prize_pool_egp` is nullable and constrained to NULL or >= 0.
--   - `show_prize_pool` defaults to FALSE so existing tournaments never
--     expose an unintended or fabricated prize amount.
--   - Public endpoints mask hidden prizes server-side (`prizePoolEgp = null`
--     whenever `show_prize_pool = FALSE` or `prize_pool_egp IS NULL / <= 0`).
-- ============================================================================

BEGIN;

ALTER TABLE tournaments
    ADD COLUMN IF NOT EXISTS prize_pool_egp INT NULL,
    ADD COLUMN IF NOT EXISTS show_prize_pool BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_tournaments_prize_pool_non_negative'
          AND conrelid = 'tournaments'::regclass
    ) THEN
        ALTER TABLE tournaments
            ADD CONSTRAINT chk_tournaments_prize_pool_non_negative
            CHECK (prize_pool_egp IS NULL OR prize_pool_egp >= 0);
    END IF;
END $$;

NOTIFY pgrst, 'reload schema';

COMMIT;
