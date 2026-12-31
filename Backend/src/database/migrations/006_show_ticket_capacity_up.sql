-- ============================================================================
-- Migration: 006_show_ticket_capacity_up.sql
-- Purpose:
--   Add `show_ticket_capacity BOOLEAN NOT NULL DEFAULT FALSE` to `tournaments`
--   so organizers can explicitly control whether ticket capacity ("X places")
--   is displayed on the public website.
-- ============================================================================

BEGIN;

ALTER TABLE tournaments
    ADD COLUMN IF NOT EXISTS show_ticket_capacity BOOLEAN NOT NULL DEFAULT FALSE;

NOTIFY pgrst, 'reload schema';

COMMIT;
