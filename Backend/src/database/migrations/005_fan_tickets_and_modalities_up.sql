-- ============================================================================
-- Migration: 005_fan_tickets_and_modalities_up.sql
-- Purpose:
--   Extend `tournaments` with organizer-controlled fan ticket visibility
--   (`show_fan_tickets`) and spectator entry/purchase instructions
--   (`fan_ticket_modalities`), and extend the existing `tickets` table with
--   `description`, `sort_order`, nullable unlimited `total_capacity`, and
--   composite sorting index `idx_tickets_tournament_sort`.
--
-- Safety:
--   - Reuses the existing `tickets` table (respecting `purchased_tickets`
--     `ON DELETE RESTRICT` FK).
--   - `show_fan_tickets` defaults to FALSE so public responses mask ticket
--     pricing and modalities until explicitly enabled by organizers.
--   - Nullable `total_capacity` supports unlimited / open-gate events while
--     preserving `sold_count >= 0` and `sold_count <= total_capacity` when set.
-- ============================================================================

BEGIN;

-- 1. Extend tournaments with fan ticket visibility & modalities
ALTER TABLE tournaments
    ADD COLUMN IF NOT EXISTS show_fan_tickets BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS fan_ticket_modalities TEXT NULL;

-- 2. Extend existing tickets table
ALTER TABLE tickets
    ADD COLUMN IF NOT EXISTS description TEXT NULL,
    ADD COLUMN IF NOT EXISTS sort_order INT NOT NULL DEFAULT 0;

ALTER TABLE tickets
    ALTER COLUMN total_capacity DROP NOT NULL;

ALTER TABLE tickets
    DROP CONSTRAINT IF EXISTS tickets_total_capacity_check,
    DROP CONSTRAINT IF EXISTS tickets_check;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_tickets_sold_count_non_negative'
          AND conrelid = 'tickets'::regclass
    ) THEN
        ALTER TABLE tickets
            ADD CONSTRAINT chk_tickets_sold_count_non_negative
            CHECK (sold_count >= 0);
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_tickets_capacity_valid'
          AND conrelid = 'tickets'::regclass
    ) THEN
        ALTER TABLE tickets
            ADD CONSTRAINT chk_tickets_capacity_valid
            CHECK (
                total_capacity IS NULL
                OR (total_capacity >= 0 AND sold_count <= total_capacity)
            );
    END IF;
END $$;

-- 3. Ordered lookup index for batch-hydrating tournament ticket tiers
CREATE INDEX IF NOT EXISTS idx_tickets_tournament_sort
    ON tickets (tournament_id, sort_order, id);

NOTIFY pgrst, 'reload schema';

COMMIT;
