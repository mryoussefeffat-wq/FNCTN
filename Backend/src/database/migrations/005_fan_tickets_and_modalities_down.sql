-- ============================================================================
-- Migration: 005_fan_tickets_and_modalities_down.sql
-- Purpose:
--   Revert migration 005_fan_tickets_and_modalities_up.sql.
--   Note: Any tickets rows with `total_capacity IS NULL` are coerced to
--   `GREATEST(sold_count, 0)` before re-applying NOT NULL.
-- ============================================================================

BEGIN;

DROP INDEX IF EXISTS idx_tickets_tournament_sort;

UPDATE tickets
SET total_capacity = GREATEST(sold_count, 0)
WHERE total_capacity IS NULL;

ALTER TABLE tickets
    DROP CONSTRAINT IF EXISTS chk_tickets_capacity_valid,
    DROP CONSTRAINT IF EXISTS chk_tickets_sold_count_non_negative,
    ALTER COLUMN total_capacity SET NOT NULL,
    ADD CONSTRAINT tickets_total_capacity_check CHECK (total_capacity >= 0),
    ADD CONSTRAINT tickets_check CHECK (sold_count >= 0 AND sold_count <= total_capacity),
    DROP COLUMN IF EXISTS sort_order,
    DROP COLUMN IF EXISTS description;

ALTER TABLE tournaments
    DROP COLUMN IF EXISTS fan_ticket_modalities,
    DROP COLUMN IF EXISTS show_fan_tickets;

NOTIFY pgrst, 'reload schema';

COMMIT;
