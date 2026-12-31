-- ============================================================================
-- Migration: 006_show_ticket_capacity_down.sql
-- Purpose:
--   Revert migration 006_show_ticket_capacity_up.sql.
-- ============================================================================

BEGIN;

ALTER TABLE tournaments
    DROP COLUMN IF EXISTS show_ticket_capacity;

NOTIFY pgrst, 'reload schema';

COMMIT;
