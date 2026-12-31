-- ============================================================================
-- Migration: 007_mailing_list_subscribers_up.sql
-- Purpose:
--   Create `mailing_list_subscribers` for the public website "Subscribe to
--   our mailing list" form underneath the Operations Desk section, with
--   case-insensitive normalized email uniqueness and `updated_at` trigger.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS mailing_list_subscribers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL,
    source VARCHAR(100) NOT NULL DEFAULT 'operations_desk',
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'UNSUBSCRIBED')),
    subscribed_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    unsubscribed_at TIMESTAMP WITH TIME ZONE NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_mailing_list_email_normalized CHECK (
        email = LOWER(TRIM(email)) AND LENGTH(email) > 0
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_mailing_list_subscribers_email_lower
    ON mailing_list_subscribers (LOWER(email));

DROP TRIGGER IF EXISTS trg_mailing_list_subscribers_normalize_email ON mailing_list_subscribers;
CREATE TRIGGER trg_mailing_list_subscribers_normalize_email
BEFORE INSERT OR UPDATE OF email ON mailing_list_subscribers
FOR EACH ROW
EXECUTE FUNCTION normalize_user_email();

DROP TRIGGER IF EXISTS trg_mailing_list_subscribers_updated_at ON mailing_list_subscribers;
CREATE TRIGGER trg_mailing_list_subscribers_updated_at
BEFORE UPDATE ON mailing_list_subscribers
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

NOTIFY pgrst, 'reload schema';

COMMIT;
