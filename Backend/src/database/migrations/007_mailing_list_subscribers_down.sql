-- ============================================================================
-- Migration: 007_mailing_list_subscribers_down.sql
-- Purpose:
--   Revert migration 007_mailing_list_subscribers_up.sql.
-- ============================================================================

BEGIN;

DROP TRIGGER IF EXISTS trg_mailing_list_subscribers_updated_at ON mailing_list_subscribers;
DROP TRIGGER IF EXISTS trg_mailing_list_subscribers_normalize_email ON mailing_list_subscribers;
DROP INDEX IF EXISTS uq_mailing_list_subscribers_email_lower;
DROP TABLE IF EXISTS mailing_list_subscribers;

NOTIFY pgrst, 'reload schema';

COMMIT;
