-- ==========================================
-- EXTENSIONS (Requires PostgreSQL 12+)
-- ==========================================
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";
CREATE EXTENSION IF NOT EXISTS "btree_gist";

-- ==========================================
-- 1. ENUMS
-- ==========================================
CREATE TYPE user_role AS ENUM ('ATHLETE', 'ORGANIZER', 'UNI_ADMIN', 'SCOUT', 'ADMIN');
CREATE TYPE verification_status AS ENUM ('PENDING', 'VERIFIED', 'REJECTED', 'ACTION_REQUIRED');
CREATE TYPE dominant_foot AS ENUM ('RIGHT', 'LEFT', 'BOTH');
CREATE TYPE gender_category AS ENUM ('MEN', 'WOMEN', 'MIXED');
CREATE TYPE member_role AS ENUM ('CAPTAIN', 'PLAYER', 'SUBSTITUTE');
CREATE TYPE member_status AS ENUM ('ACTIVE', 'FORMER');
CREATE TYPE tournament_status AS ENUM ('UPCOMING', 'LIVE', 'COMPLETED');
CREATE TYPE ticket_status AS ENUM ('AVAILABLE', 'LIMITED', 'SOLD_OUT');
CREATE TYPE purchased_ticket_status AS ENUM ('VALID', 'SCANNED', 'CANCELLED');
CREATE TYPE approval_status AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
CREATE TYPE payment_method AS ENUM ('INSTAPAY', 'BANK_TRANSFER', 'CASH');
CREATE TYPE payment_status AS ENUM ('PENDING', 'PAID', 'REJECTED');
CREATE TYPE match_status AS ENUM (
    'SCHEDULED',
    'LIVE',
    'HALFTIME',
    'COMPLETED',
    'POSTPONED',
    'CANCELLED'
);
CREATE TYPE match_slot AS ENUM ('TEAM_A', 'TEAM_B');
CREATE TYPE roll_call_status AS ENUM ('UNMARKED', 'PRESENT', 'NO_SHOW');

-- ==========================================
-- 2. UTILITY TRIGGER FUNCTIONS
-- ==========================================
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION normalize_user_email()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.email IS NOT NULL THEN
        NEW.email = LOWER(TRIM(NEW.email));
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ==========================================
-- 3. CORE ENTITIES & AUTHENTICATION
-- ==========================================
CREATE TABLE universities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL UNIQUE,
    logo_url VARCHAR(255),
    city VARCHAR(100),
    is_accredited BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    full_name VARCHAR(255) GENERATED ALWAYS AS (TRIM(first_name || ' ' || last_name)) STORED,
    phone VARCHAR(50),
    roles user_role[] NOT NULL DEFAULT '{}',
    university_id UUID REFERENCES universities(id) ON DELETE SET NULL,
    faculty VARCHAR(150),
    student_academic_id VARCHAR(100),
    national_id_number VARCHAR(50), -- Encrypt at application layer or restrict column permissions (PII)
    national_id_front_url VARCHAR(255),
    national_id_back_url VARCHAR(255),
    student_id_card_url VARCHAR(255),
    verification_status verification_status NOT NULL DEFAULT 'PENDING',
    verification_submitted_at TIMESTAMP WITH TIME ZONE,
    verified_by UUID REFERENCES users(id) ON DELETE SET NULL,
    verified_at TIMESTAMP WITH TIME ZONE,
    rejection_reason TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    token_version INT NOT NULL DEFAULT 1 CONSTRAINT chk_users_token_version_positive CHECK (token_version >= 1),
    email_verified_at TIMESTAMP WITH TIME ZONE,
    is_onboarding_complete BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMP WITH TIME ZONE -- GDPR Soft Delete
);

CREATE TABLE user_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(255) UNIQUE NOT NULL,
    token_family_id UUID NOT NULL DEFAULT gen_random_uuid(),
    active_portal VARCHAR(32) NOT NULL DEFAULT 'athlete' CONSTRAINT chk_user_sessions_active_portal CHECK (active_portal IN ('athlete', 'staff', 'university', 'scout')),
    replaced_by_id UUID REFERENCES user_sessions(id) ON DELETE SET NULL,
    user_agent TEXT,
    ip_address INET,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    revoked_at TIMESTAMP WITH TIME ZONE,
    last_used_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE user_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL,
    role user_role NOT NULL CHECK (role <> 'ATHLETE'),
    university_id UUID REFERENCES universities(id) ON DELETE RESTRICT,
    token_hash VARCHAR(64) UNIQUE NOT NULL,
    invited_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    accepted_at TIMESTAMP WITH TIME ZONE,
    revoked_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_invitation_uni_admin_requires_university CHECK (
        role <> 'UNI_ADMIN' OR university_id IS NOT NULL
    ),
    CONSTRAINT chk_invitation_not_both_accepted_and_revoked CHECK (
        accepted_at IS NULL OR revoked_at IS NULL
    )
);

CREATE TABLE auth_action_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    purpose VARCHAR(32) NOT NULL CHECK (purpose IN ('EMAIL_VERIFY', 'PASSWORD_RESET')),
    token_hash VARCHAR(64) UNIQUE NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    consumed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE athlete_profiles (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    gender VARCHAR(50),
    bio TEXT,
    avatar_url VARCHAR(255),
    date_of_birth DATE,
    height_cm INT CHECK (height_cm IS NULL OR height_cm > 0),
    weight_kg INT CHECK (weight_kg IS NULL OR weight_kg > 0),
    default_jersey_number INT CHECK (default_jersey_number IS NULL OR default_jersey_number >= 0),
    dominant_foot dominant_foot,
    primary_position VARCHAR(100),
    sports TEXT[] NOT NULL DEFAULT '{}',
    cumulative_stats JSONB NOT NULL DEFAULT '{}'::jsonb,
    medical_clearance JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- ==========================================
-- 4. TEAMS & ROSTERS
-- ==========================================
CREATE TABLE teams (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    short_code VARCHAR(10) NOT NULL,
    logo_url VARCHAR(255),
    sport VARCHAR(100) NOT NULL,
    color VARCHAR(7),
    university_id UUID NOT NULL REFERENCES universities(id) ON DELETE RESTRICT,
    owner_id UUID REFERENCES users(id) ON DELETE SET NULL, -- Nullable when staff creates team before captain exists
    category gender_category NOT NULL DEFAULT 'MEN',
    invite_code VARCHAR(6) UNIQUE NOT NULL DEFAULT UPPER(SUBSTRING(ENCODE(gen_random_bytes(4), 'hex') FROM 1 FOR 6)),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMP WITH TIME ZONE -- Soft delete preserves historical brackets/matches
);

CREATE TABLE team_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role member_role NOT NULL DEFAULT 'PLAYER',
    status member_status NOT NULL DEFAULT 'ACTIVE',
    jersey_number INT CHECK (jersey_number IS NULL OR jersey_number >= 0),
    position VARCHAR(100),
    joined_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    left_at TIMESTAMP WITH TIME ZONE,
    CONSTRAINT chk_team_member_dates CHECK (left_at IS NULL OR left_at >= joined_at)
);

-- Enforce strict same-university membership for active roster members
CREATE OR REPLACE FUNCTION enforce_same_university_member()
RETURNS TRIGGER AS $$
DECLARE
    v_team_uni UUID;
    v_user_uni UUID;
BEGIN
    IF NEW.status = 'ACTIVE' THEN
        SELECT university_id INTO v_team_uni FROM teams WHERE id = NEW.team_id;
        SELECT university_id INTO v_user_uni FROM users WHERE id = NEW.user_id AND deleted_at IS NULL;

        IF v_user_uni IS NULL OR v_team_uni IS DISTINCT FROM v_user_uni THEN
            RAISE EXCEPTION 'Player must belong to the same university as the team (user_id=%, team_id=%)',
                NEW.user_id, NEW.team_id;
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_enforce_same_university_member
BEFORE INSERT OR UPDATE OF team_id, user_id, status ON team_members
FOR EACH ROW
EXECUTE FUNCTION enforce_same_university_member();

-- ==========================================
-- 5. VENUES & PITCHES
-- ==========================================
CREATE TABLE venues (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    location TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE pitches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    venue_id UUID NOT NULL REFERENCES venues(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    surface_type VARCHAR(100),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_pitch_name_per_venue UNIQUE (venue_id, name)
);

-- ==========================================
-- 6. TOURNAMENTS & GROUPS
-- ==========================================
CREATE TABLE tournaments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    sport VARCHAR(100) NOT NULL,
    league VARCHAR(100),
    city VARCHAR(100),
    cover_image_url VARCHAR(255),
    organizer_id UUID REFERENCES users(id) ON DELETE RESTRICT,
    category gender_category NOT NULL DEFAULT 'MEN',
    status tournament_status NOT NULL DEFAULT 'UPCOMING',
    start_date TIMESTAMP WITH TIME ZONE,
    end_date TIMESTAMP WITH TIME ZONE,
    venue_id UUID REFERENCES venues(id) ON DELETE SET NULL,
    default_pitch_id UUID REFERENCES pitches(id) ON DELETE SET NULL,
    venue_name VARCHAR(255), -- Free-text host stadium / campus venue (Staff Studio)
    pitch_name VARCHAR(255), -- Free-text default pitch name (Staff Studio)
    venue_details JSONB,
    rules_summary TEXT,
    rules JSONB,
    payment_instructions TEXT,
    bracket_size SMALLINT CHECK (bracket_size IS NULL OR bracket_size IN (4, 8, 16)),
    max_teams INT NOT NULL CHECK (max_teams > 0),
    min_team_size INT NOT NULL DEFAULT 1 CHECK (min_team_size > 0),
    entry_fee_egp INT NOT NULL DEFAULT 0 CHECK (entry_fee_egp >= 0),
    prize_pool_egp INT NULL CHECK (prize_pool_egp IS NULL OR prize_pool_egp >= 0),
    show_prize_pool BOOLEAN NOT NULL DEFAULT FALSE,
    show_fan_tickets BOOLEAN NOT NULL DEFAULT FALSE,
    show_ticket_capacity BOOLEAN NOT NULL DEFAULT FALSE,
    fan_ticket_modalities TEXT NULL,
    points_win INT NOT NULL DEFAULT 3,
    points_draw INT NOT NULL DEFAULT 1,
    points_loss INT NOT NULL DEFAULT 0,
    is_published BOOLEAN NOT NULL DEFAULT FALSE,
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMP WITH TIME ZONE, -- Soft delete protects paid enrollments and fan tickets
    CONSTRAINT chk_tournament_dates CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date),
    CONSTRAINT chk_tournaments_featured_requires_published CHECK (NOT is_featured OR is_published),
    CONSTRAINT chk_tournaments_scoring_points_non_negative CHECK (points_win >= 0 AND points_draw >= 0 AND points_loss >= 0)
);

CREATE TABLE tournament_groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tournament_id UUID NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tournament_group_name UNIQUE (tournament_id, name)
);

CREATE TABLE group_standings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES tournament_groups(id) ON DELETE CASCADE,
    team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    matches_played INT NOT NULL DEFAULT 0 CHECK (matches_played >= 0),
    wins INT NOT NULL DEFAULT 0 CHECK (wins >= 0),
    draws INT NOT NULL DEFAULT 0 CHECK (draws >= 0),
    losses INT NOT NULL DEFAULT 0 CHECK (losses >= 0),
    goals_for INT NOT NULL DEFAULT 0,
    goals_against INT NOT NULL DEFAULT 0,
    points INT NOT NULL DEFAULT 0,
    goal_difference INT NOT NULL DEFAULT 0,
    CONSTRAINT uq_group_standing_team UNIQUE (group_id, team_id),
    CONSTRAINT chk_group_standings_goals_non_negative CHECK (goals_for >= 0 AND goals_against >= 0)
);

CREATE TABLE tournament_sponsors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tournament_id UUID NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    badge VARCHAR(50),
    tier VARCHAR(100),
    logo_url VARCHAR(255),
    tagline VARCHAR(255),
    description TEXT, -- What the sponsor provides (Staff Studio)
    offer_text VARCHAR(255), -- Fan-facing promotional offer
    sort_order INT NOT NULL DEFAULT 0
);

CREATE TABLE tournament_fan_services (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tournament_id UUID NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
    icon VARCHAR(10),
    label VARCHAR(255) NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INT NOT NULL DEFAULT 0
);

CREATE TABLE tournament_news (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tournament_id UUID NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    category VARCHAR(100),
    snippet TEXT,
    published_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- ==========================================
-- 7. TICKETING
-- ==========================================
CREATE TABLE tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tournament_id UUID NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
    tier VARCHAR(100) NOT NULL,
    price_egp INT NOT NULL DEFAULT 0 CHECK (price_egp >= 0),
    description TEXT NULL,
    total_capacity INT NULL,
    sold_count INT NOT NULL DEFAULT 0,
    status ticket_status NOT NULL DEFAULT 'AVAILABLE',
    sort_order INT NOT NULL DEFAULT 0,
    CONSTRAINT chk_tickets_sold_count_non_negative CHECK (sold_count >= 0),
    CONSTRAINT chk_tickets_capacity_valid CHECK (
        total_capacity IS NULL
        OR (total_capacity >= 0 AND sold_count <= total_capacity)
    )
);

CREATE TABLE purchased_tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_option_id UUID NOT NULL REFERENCES tickets(id) ON DELETE RESTRICT,
    fan_name VARCHAR(255) NOT NULL,
    fan_email VARCHAR(255) NOT NULL,
    fan_phone VARCHAR(50),
    quantity INT NOT NULL CHECK (quantity > 0),
    qr_code_string VARCHAR(255) UNIQUE NOT NULL,
    status purchased_ticket_status NOT NULL DEFAULT 'VALID',
    purchased_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- ==========================================
-- 8. REGISTRATIONS & PAYMENTS
-- ==========================================
CREATE TABLE tournament_teams (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tournament_id UUID NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
    team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    approval_status approval_status NOT NULL DEFAULT 'PENDING',
    fee_due_egp INT NOT NULL DEFAULT 0 CHECK (fee_due_egp >= 0), -- Snapshot of entry_fee_egp at enrollment
    official_permit_code VARCHAR(100),
    enrolled_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tournament_team UNIQUE (tournament_id, team_id)
);

-- Enforce tournament max_teams capacity on enrollment
CREATE OR REPLACE FUNCTION enforce_tournament_capacity()
RETURNS TRIGGER AS $$
DECLARE
    v_max_teams INT;
    v_current_count INT;
BEGIN
    SELECT max_teams INTO v_max_teams
    FROM tournaments
    WHERE id = NEW.tournament_id AND deleted_at IS NULL
    FOR UPDATE;

    IF v_max_teams IS NULL THEN
        RAISE EXCEPTION 'Tournament not found or deleted (tournament_id=%)', NEW.tournament_id;
    END IF;

    SELECT COUNT(*) INTO v_current_count
    FROM tournament_teams
    WHERE tournament_id = NEW.tournament_id;

    IF v_current_count >= v_max_teams THEN
        RAISE EXCEPTION 'Tournament has reached max_teams capacity (% / %)', v_current_count, v_max_teams;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_enforce_tournament_capacity
BEFORE INSERT ON tournament_teams
FOR EACH ROW
EXECUTE FUNCTION enforce_tournament_capacity();

CREATE TABLE payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tournament_team_id UUID NOT NULL REFERENCES tournament_teams(id) ON DELETE CASCADE,
    amount_egp INT NOT NULL CHECK (amount_egp >= 0),
    method payment_method NOT NULL,
    reference_code VARCHAR(255),
    receipt_image_url VARCHAR(255),
    rejection_reason TEXT,
    status payment_status NOT NULL DEFAULT 'PENDING',
    submitted_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMP WITH TIME ZONE
);

-- Snapshot of a team's roster locked for a specific tournament
CREATE TABLE tournament_rosters (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tournament_team_id UUID NOT NULL REFERENCES tournament_teams(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    jersey_number INT CHECK (jersey_number IS NULL OR jersey_number >= 0),
    position VARCHAR(100),
    CONSTRAINT uq_tournament_roster_member UNIQUE (tournament_team_id, user_id)
);

-- ==========================================
-- 9. MATCHES & TIMELINES
-- ==========================================
CREATE TABLE matches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tournament_id UUID NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
    group_id UUID NULL REFERENCES tournament_groups(id) ON DELETE CASCADE,
    match_type VARCHAR(16) NOT NULL DEFAULT 'KNOCKOUT',
    pitch_id UUID REFERENCES pitches(id) ON DELETE RESTRICT,
    venue_text VARCHAR(255), -- Free-text match venue / pitch (Staff Studio Organization)
    stage VARCHAR(100) NOT NULL,
    label VARCHAR(30), -- Display label e.g. 'R16 1', 'QF 1', 'SF 1', 'FINAL'
    round_number SMALLINT CHECK (round_number IS NULL OR round_number > 0),
    match_number SMALLINT CHECK (match_number IS NULL OR match_number > 0),
    bracket_slot INT NULL,
    is_third_place BOOLEAN NOT NULL DEFAULT FALSE,
    status match_status NOT NULL DEFAULT 'SCHEDULED',
    status_note TEXT,
    period VARCHAR(50),
    clock_base_seconds INT NOT NULL DEFAULT 0 CHECK (clock_base_seconds >= 0),
    clock_started_at TIMESTAMP WITH TIME ZONE,
    team_a_id UUID REFERENCES teams(id) ON DELETE SET NULL,
    team_b_id UUID REFERENCES teams(id) ON DELETE SET NULL,
    placeholder_team_a VARCHAR(255),
    placeholder_team_b VARCHAR(255),
    next_match_id UUID REFERENCES matches(id) ON DELETE SET NULL,
    next_match_slot match_slot,
    loser_next_match_id UUID REFERENCES matches(id) ON DELETE SET NULL,
    loser_next_match_slot match_slot,
    score_team_a INT NOT NULL DEFAULT 0,
    score_team_b INT NOT NULL DEFAULT 0,
    penalty_score_team_a INT,
    penalty_score_team_b INT,
    set_scores JSONB,
    winner_team_id UUID REFERENCES teams(id) ON DELETE SET NULL,
    stats JSONB,
    scheduled_time TIMESTAMP WITH TIME ZONE, -- Nullable until scheduled in Studio Section C
    scheduled_end_time TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_matches_match_type CHECK (match_type IN ('GROUP', 'KNOCKOUT')),
    CONSTRAINT chk_matches_group_type CHECK (
        (match_type = 'GROUP' AND group_id IS NOT NULL AND is_third_place = FALSE)
        OR (match_type = 'KNOCKOUT' AND group_id IS NULL)
    ),
    CONSTRAINT chk_matches_bracket_slot_positive CHECK (bracket_slot IS NULL OR bracket_slot > 0),
    CONSTRAINT chk_distinct_teams CHECK (
        team_a_id IS NULL OR team_b_id IS NULL OR team_a_id <> team_b_id
    ),
    CONSTRAINT chk_non_negative_scores CHECK (
        score_team_a >= 0
        AND score_team_b >= 0
        AND (penalty_score_team_a IS NULL OR penalty_score_team_a >= 0)
        AND (penalty_score_team_b IS NULL OR penalty_score_team_b >= 0)
    ),
    CONSTRAINT chk_valid_winner CHECK (
        winner_team_id IS NULL OR winner_team_id IN (team_a_id, team_b_id)
    ),
    CONSTRAINT chk_next_match_pair CHECK (
        (next_match_id IS NULL AND next_match_slot IS NULL)
        OR (next_match_id IS NOT NULL AND next_match_slot IS NOT NULL)
    ),
    CONSTRAINT chk_loser_next_match_pair CHECK (
        (loser_next_match_id IS NULL AND loser_next_match_slot IS NULL)
        OR (loser_next_match_id IS NOT NULL AND loser_next_match_slot IS NOT NULL)
    ),
    CONSTRAINT chk_valid_schedule CHECK (
        scheduled_end_time IS NULL
        OR (scheduled_time IS NOT NULL AND scheduled_end_time > scheduled_time)
    ),
    CONSTRAINT excl_no_pitch_overlap EXCLUDE USING gist (
        pitch_id WITH =,
        tstzrange(scheduled_time, scheduled_end_time, '[)') WITH &&
    ) WHERE (
        pitch_id IS NOT NULL
        AND scheduled_time IS NOT NULL
        AND scheduled_end_time IS NOT NULL
        AND status NOT IN ('CANCELLED', 'POSTPONED')
    )
);

CREATE TABLE match_rosters (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    roll_call_status roll_call_status NOT NULL DEFAULT 'UNMARKED',
    check_in_time TIMESTAMP WITH TIME ZONE,
    CONSTRAINT uq_match_roster_member UNIQUE (match_id, user_id)
);

CREATE TABLE match_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    tournament_roster_id UUID REFERENCES tournament_rosters(id) ON DELETE SET NULL,
    minute INT NOT NULL CHECK (minute >= 0),
    type VARCHAR(100) NOT NULL,
    team match_slot NOT NULL,
    detail TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- ==========================================
-- 10. SCOUTING & ADMIN LOGS
-- ==========================================
CREATE TABLE scout_bookmarks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scout_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    athlete_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_scout_bookmark UNIQUE (scout_id, athlete_id)
);

CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_type VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    actor_email VARCHAR(255) NOT NULL,
    entity_type VARCHAR(50),
    entity_id UUID,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    timestamp TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE mailing_list_subscribers (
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

CREATE UNIQUE INDEX uq_mailing_list_subscribers_email_lower
    ON mailing_list_subscribers (LOWER(email));

-- ==========================================
-- 11. HELPER VIEWS
-- ==========================================
-- Replaces the circular latest_payment_id FK on tournament_teams
CREATE VIEW v_tournament_teams_latest_payment AS
SELECT
    tt.id AS tournament_team_id,
    tt.tournament_id,
    tt.team_id,
    tt.approval_status,
    tt.fee_due_egp,
    tt.official_permit_code,
    tt.enrolled_at,
    lp.id AS latest_payment_id,
    lp.amount_egp AS latest_payment_amount_egp,
    lp.method AS latest_payment_method,
    lp.reference_code AS latest_payment_reference_code,
    lp.receipt_image_url AS latest_payment_receipt_url,
    lp.status AS latest_payment_status,
    lp.rejection_reason AS latest_payment_rejection_reason,
    lp.submitted_at AS latest_payment_submitted_at
FROM tournament_teams tt
LEFT JOIN LATERAL (
    SELECT p.*
    FROM payments p
    WHERE p.tournament_team_id = tt.id
    ORDER BY p.submitted_at DESC, p.id DESC
    LIMIT 1
) lp ON TRUE;

-- ==========================================
-- 12. UPDATED_AT TRIGGERS
-- ==========================================
CREATE TRIGGER trg_universities_updated_at BEFORE UPDATE ON universities FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_users_normalize_email BEFORE INSERT OR UPDATE OF email ON users FOR EACH ROW EXECUTE FUNCTION normalize_user_email();
CREATE TRIGGER trg_user_invitations_normalize_email BEFORE INSERT OR UPDATE OF email ON user_invitations FOR EACH ROW EXECUTE FUNCTION normalize_user_email();
CREATE TRIGGER trg_athlete_profiles_updated_at BEFORE UPDATE ON athlete_profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_teams_updated_at BEFORE UPDATE ON teams FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_venues_updated_at BEFORE UPDATE ON venues FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_pitches_updated_at BEFORE UPDATE ON pitches FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_tournaments_updated_at BEFORE UPDATE ON tournaments FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_matches_updated_at BEFORE UPDATE ON matches FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_mailing_list_subscribers_normalize_email BEFORE INSERT OR UPDATE OF email ON mailing_list_subscribers FOR EACH ROW EXECUTE FUNCTION normalize_user_email();
CREATE TRIGGER trg_mailing_list_subscribers_updated_at BEFORE UPDATE ON mailing_list_subscribers FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ==========================================
-- 13. CONSTRAINTS & PERFORMANCE INDEXES
-- ==========================================

-- Users & Auth
CREATE UNIQUE INDEX uq_users_active_email ON users (LOWER(email)) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_roles_gin ON users USING GIN (roles);
CREATE INDEX idx_users_active ON users (is_active) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_university_id ON users (university_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_verification_queue ON users (verification_status, verification_submitted_at) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_full_name_trgm ON users USING GIN (full_name gin_trgm_ops);
CREATE INDEX idx_users_student_academic_id ON users (student_academic_id) WHERE student_academic_id IS NOT NULL;
CREATE INDEX idx_user_sessions_active ON user_sessions (user_id, expires_at) WHERE revoked_at IS NULL;
CREATE INDEX idx_user_sessions_family ON user_sessions (token_family_id);
CREATE INDEX idx_user_sessions_replaced_by ON user_sessions (replaced_by_id) WHERE replaced_by_id IS NOT NULL;
CREATE UNIQUE INDEX uq_user_invitations_pending_email_role ON user_invitations (LOWER(email), role) WHERE accepted_at IS NULL AND revoked_at IS NULL;
CREATE INDEX idx_user_invitations_email ON user_invitations (LOWER(email));
CREATE INDEX idx_user_invitations_invited_by ON user_invitations (invited_by, created_at DESC);
CREATE INDEX idx_auth_action_tokens_active ON auth_action_tokens (user_id, purpose, expires_at) WHERE consumed_at IS NULL;

-- Teams & Rosters
CREATE UNIQUE INDEX uq_active_team_member ON team_members (team_id, user_id) WHERE status = 'ACTIVE';
CREATE UNIQUE INDEX uq_one_active_captain ON team_members (team_id) WHERE role = 'CAPTAIN' AND status = 'ACTIVE';
CREATE INDEX idx_teams_university_active ON teams (university_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_teams_name_trgm ON teams USING GIN (name gin_trgm_ops);
CREATE INDEX idx_teams_short_code ON teams (LOWER(short_code)) WHERE deleted_at IS NULL;
CREATE INDEX idx_team_members_team_active ON team_members (team_id) WHERE status = 'ACTIVE';
CREATE INDEX idx_team_members_user_active ON team_members (user_id) WHERE status = 'ACTIVE';

-- Tournaments, Sponsors, Fan Services & Ticketing
CREATE INDEX idx_tournaments_status_active ON tournaments (status) WHERE deleted_at IS NULL;
CREATE INDEX idx_tournaments_organizer_id ON tournaments (organizer_id) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX uq_tournaments_single_featured ON tournaments ((1)) WHERE is_featured = TRUE AND deleted_at IS NULL;
CREATE INDEX idx_tournaments_public_listing ON tournaments (is_featured DESC, start_date ASC NULLS LAST, created_at DESC) WHERE is_published = TRUE AND deleted_at IS NULL;
CREATE INDEX idx_tournament_sponsors_tournament_id ON tournament_sponsors (tournament_id, sort_order);
CREATE INDEX idx_tournament_fan_services_tournament_id ON tournament_fan_services (tournament_id, sort_order);
CREATE INDEX idx_tournament_news_tournament_published ON tournament_news (tournament_id, published_at DESC);
CREATE INDEX idx_tickets_tournament_id ON tickets (tournament_id);
CREATE INDEX idx_tickets_tournament_sort ON tickets (tournament_id, sort_order, id);
CREATE INDEX idx_purchased_tickets_option_id ON purchased_tickets (ticket_option_id);

-- Registrations & Payments
CREATE INDEX idx_tournament_teams_tournament_id ON tournament_teams (tournament_id);
CREATE INDEX idx_tournament_teams_team_id ON tournament_teams (team_id);
CREATE INDEX idx_payments_tournament_team_submitted ON payments (tournament_team_id, submitted_at DESC);
CREATE INDEX idx_payments_status_submitted ON payments (status, submitted_at DESC);
CREATE INDEX idx_tournament_rosters_tournament_team_id ON tournament_rosters (tournament_team_id);
CREATE INDEX idx_tournament_rosters_user_id ON tournament_rosters (user_id);

-- Matches, Groups & Events
CREATE INDEX idx_tournament_groups_tournament_sort ON tournament_groups (tournament_id, sort_order, name);
CREATE INDEX idx_group_standings_group_rank ON group_standings (group_id, points DESC, goal_difference DESC, goals_for DESC);
CREATE UNIQUE INDEX uq_match_bracket_position
    ON matches (tournament_id, round_number, match_number)
    WHERE match_type = 'KNOCKOUT'
      AND is_third_place = FALSE
      AND round_number IS NOT NULL
      AND match_number IS NOT NULL;
CREATE UNIQUE INDEX uq_match_third_place
    ON matches (tournament_id)
    WHERE match_type = 'KNOCKOUT' AND is_third_place = TRUE;
CREATE INDEX idx_matches_group_id ON matches (group_id, scheduled_time ASC NULLS LAST, id) WHERE group_id IS NOT NULL;
CREATE INDEX idx_matches_public_scores ON matches (tournament_id, status, scheduled_time ASC NULLS LAST);
CREATE INDEX idx_matches_tournament_bracket ON matches (tournament_id, round_number, match_number);
CREATE INDEX idx_matches_pitch_schedule ON matches (pitch_id, scheduled_time) WHERE scheduled_time IS NOT NULL;
CREATE INDEX idx_matches_next_match_id ON matches (next_match_id) WHERE next_match_id IS NOT NULL;
CREATE INDEX idx_matches_teams ON matches (team_a_id, team_b_id);
CREATE INDEX idx_match_rosters_match_id ON match_rosters (match_id);
CREATE INDEX idx_match_events_match_minute ON match_events (match_id, minute);

-- Scouting & Audit Logs
CREATE INDEX idx_scout_bookmarks_scout_id ON scout_bookmarks (scout_id);
CREATE INDEX idx_audit_logs_entity ON audit_logs (entity_type, entity_id, timestamp DESC);
CREATE INDEX idx_audit_logs_actor ON audit_logs (actor_user_id, timestamp DESC);

-- ==========================================
-- 14. ATOMIC AUTH RPC FUNCTIONS (PostgREST / supabase-py)
-- ==========================================

CREATE OR REPLACE FUNCTION rpc_rotate_refresh_session(
    p_token_hash VARCHAR,
    p_new_token_hash VARCHAR,
    p_new_expires_at TIMESTAMP WITH TIME ZONE,
    p_user_agent TEXT DEFAULT NULL,
    p_ip_address TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
    v_session user_sessions%ROWTYPE;
    v_user RECORD;
    v_new_session_id UUID;
    v_actor_email VARCHAR(255);
    v_ip INET;
BEGIN
    IF NULLIF(TRIM(p_ip_address), '') IS NOT NULL THEN
        BEGIN
            v_ip := TRIM(p_ip_address)::INET;
        EXCEPTION
            WHEN invalid_text_representation THEN
                v_ip := NULL;
        END;
    END IF;

    SELECT * INTO v_session
    FROM user_sessions
    WHERE token_hash = p_token_hash
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('status', 'INVALID');
    END IF;

    IF v_session.revoked_at IS NOT NULL OR v_session.replaced_by_id IS NOT NULL THEN
        UPDATE user_sessions
        SET revoked_at = NOW()
        WHERE token_family_id = v_session.token_family_id
          AND revoked_at IS NULL;

        SELECT email INTO v_actor_email
        FROM users
        WHERE id = v_session.user_id;

        INSERT INTO audit_logs (
            event_type,
            description,
            actor_user_id,
            actor_email,
            entity_type,
            entity_id,
            metadata
        ) VALUES (
            'AUTH_TOKEN_REUSE_REVOKED',
            'Refresh token reuse detected; entire session token family revoked.',
            v_session.user_id,
            COALESCE(v_actor_email, 'unknown@fnctn.eg'),
            'user_session',
            v_session.id,
            jsonb_build_object(
                'token_family_id', v_session.token_family_id,
                'active_portal', v_session.active_portal,
                'ip_address', COALESCE(v_ip::TEXT, ''),
                'user_agent', COALESCE(p_user_agent, '')
            )
        );

        RETURN jsonb_build_object(
            'status', 'REUSE_DETECTED',
            'user_id', v_session.user_id,
            'token_family_id', v_session.token_family_id
        );
    END IF;

    IF v_session.expires_at <= NOW() THEN
        UPDATE user_sessions
        SET revoked_at = NOW(),
            last_used_at = NOW()
        WHERE id = v_session.id;

        RETURN jsonb_build_object(
            'status', 'EXPIRED',
            'user_id', v_session.user_id
        );
    END IF;

    SELECT
        id,
        email,
        first_name,
        last_name,
        full_name,
        roles,
        university_id,
        is_active,
        token_version,
        email_verified_at,
        is_onboarding_complete,
        verification_status,
        deleted_at
    INTO v_user
    FROM users
    WHERE id = v_session.user_id
    FOR SHARE;

    IF NOT FOUND OR v_user.deleted_at IS NOT NULL OR NOT v_user.is_active THEN
        UPDATE user_sessions
        SET revoked_at = NOW()
        WHERE token_family_id = v_session.token_family_id
          AND revoked_at IS NULL;

        RETURN jsonb_build_object(
            'status', 'USER_INACTIVE',
            'user_id', v_session.user_id
        );
    END IF;

    INSERT INTO user_sessions (
        user_id,
        token_hash,
        token_family_id,
        active_portal,
        user_agent,
        ip_address,
        expires_at,
        last_used_at
    ) VALUES (
        v_session.user_id,
        p_new_token_hash,
        v_session.token_family_id,
        v_session.active_portal,
        p_user_agent,
        v_ip,
        p_new_expires_at,
        NOW()
    )
    RETURNING id INTO v_new_session_id;

    UPDATE user_sessions
    SET revoked_at = NOW(),
        replaced_by_id = v_new_session_id,
        last_used_at = NOW()
    WHERE id = v_session.id;

    RETURN jsonb_build_object(
        'status', 'OK',
        'session_id', v_new_session_id,
        'token_family_id', v_session.token_family_id,
        'active_portal', v_session.active_portal,
        'user', jsonb_build_object(
            'id', v_user.id,
            'email', v_user.email,
            'first_name', v_user.first_name,
            'last_name', v_user.last_name,
            'full_name', v_user.full_name,
            'roles', to_jsonb(v_user.roles),
            'university_id', v_user.university_id,
            'is_active', v_user.is_active,
            'token_version', v_user.token_version,
            'email_verified_at', v_user.email_verified_at,
            'is_onboarding_complete', v_user.is_onboarding_complete,
            'verification_status', v_user.verification_status
        )
    );
END;
$$;

CREATE OR REPLACE FUNCTION rpc_register_athlete(
    p_email VARCHAR,
    p_password_hash VARCHAR,
    p_first_name VARCHAR DEFAULT '',
    p_last_name VARCHAR DEFAULT '',
    p_verify_token_hash VARCHAR DEFAULT NULL,
    p_verify_expires_at TIMESTAMP WITH TIME ZONE DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
    v_email VARCHAR(255);
    v_first_name VARCHAR(100);
    v_last_name VARCHAR(100);
    v_user RECORD;
BEGIN
    v_email := LOWER(TRIM(p_email));

    IF v_email IS NULL OR v_email = '' THEN
        RETURN jsonb_build_object('status', 'invalid_email');
    END IF;

    IF EXISTS (
        SELECT 1
        FROM users
        WHERE LOWER(email) = v_email
          AND deleted_at IS NULL
    ) THEN
        RETURN jsonb_build_object('status', 'email_exists');
    END IF;

    v_first_name := COALESCE(NULLIF(TRIM(p_first_name), ''), SPLIT_PART(v_email, '@', 1));
    v_last_name := COALESCE(TRIM(p_last_name), '');

    INSERT INTO users (
        email,
        password_hash,
        first_name,
        last_name,
        roles,
        is_active,
        token_version,
        email_verified_at,
        is_onboarding_complete
    ) VALUES (
        v_email,
        p_password_hash,
        v_first_name,
        v_last_name,
        ARRAY['ATHLETE']::user_role[],
        TRUE,
        1,
        NULL,
        FALSE
    )
    RETURNING
        id,
        email,
        first_name,
        last_name,
        full_name,
        roles,
        university_id,
        is_active,
        token_version,
        email_verified_at,
        is_onboarding_complete,
        verification_status
    INTO v_user;

    INSERT INTO athlete_profiles (user_id)
    VALUES (v_user.id);

    IF p_verify_token_hash IS NOT NULL AND p_verify_expires_at IS NOT NULL THEN
        INSERT INTO auth_action_tokens (
            user_id,
            purpose,
            token_hash,
            expires_at
        ) VALUES (
            v_user.id,
            'EMAIL_VERIFY',
            p_verify_token_hash,
            p_verify_expires_at
        );
    END IF;

    RETURN jsonb_build_object(
        'status', 'created',
        'user', jsonb_build_object(
            'id', v_user.id,
            'email', v_user.email,
            'first_name', v_user.first_name,
            'last_name', v_user.last_name,
            'full_name', v_user.full_name,
            'roles', to_jsonb(v_user.roles),
            'university_id', v_user.university_id,
            'is_active', v_user.is_active,
            'token_version', v_user.token_version,
            'email_verified_at', v_user.email_verified_at,
            'is_onboarding_complete', v_user.is_onboarding_complete,
            'verification_status', v_user.verification_status
        )
    );
EXCEPTION
    WHEN unique_violation THEN
        RETURN jsonb_build_object('status', 'email_exists');
END;
$$;

CREATE OR REPLACE FUNCTION rpc_accept_invitation(
    p_token_hash VARCHAR,
    p_password_hash VARCHAR DEFAULT NULL,
    p_first_name VARCHAR DEFAULT NULL,
    p_last_name VARCHAR DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
    v_invite user_invitations%ROWTYPE;
    v_existing users%ROWTYPE;
    v_user RECORD;
    v_new_roles user_role[];
    v_mode VARCHAR(32);
    v_first_name VARCHAR(100);
    v_last_name VARCHAR(100);
BEGIN
    SELECT * INTO v_invite
    FROM user_invitations
    WHERE token_hash = p_token_hash
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('status', 'INVALID');
    END IF;

    IF v_invite.revoked_at IS NOT NULL THEN
        RETURN jsonb_build_object('status', 'revoked');
    END IF;

    IF v_invite.accepted_at IS NOT NULL THEN
        RETURN jsonb_build_object('status', 'already_accepted');
    END IF;

    IF v_invite.expires_at <= NOW() THEN
        RETURN jsonb_build_object('status', 'expired');
    END IF;

    SELECT * INTO v_existing
    FROM users
    WHERE LOWER(email) = LOWER(v_invite.email)
      AND deleted_at IS NULL
    FOR UPDATE;

    IF FOUND THEN
        IF NOT v_existing.is_active THEN
            RETURN jsonb_build_object('status', 'user_suspended');
        END IF;

        v_new_roles := CASE
            WHEN v_invite.role = ANY(v_existing.roles) THEN v_existing.roles
            ELSE array_append(v_existing.roles, v_invite.role)
        END;

        UPDATE users
        SET roles = v_new_roles,
            university_id = COALESCE(v_invite.university_id, university_id),
            email_verified_at = COALESCE(email_verified_at, NOW()),
            token_version = token_version + 1,
            first_name = CASE
                WHEN TRIM(first_name) = '' AND NULLIF(TRIM(p_first_name), '') IS NOT NULL
                    THEN TRIM(p_first_name)
                ELSE first_name
            END,
            last_name = CASE
                WHEN TRIM(last_name) = '' AND NULLIF(TRIM(p_last_name), '') IS NOT NULL
                    THEN TRIM(p_last_name)
                ELSE last_name
            END
        WHERE id = v_existing.id
        RETURNING
            id,
            email,
            first_name,
            last_name,
            full_name,
            roles,
            university_id,
            is_active,
            token_version,
            email_verified_at,
            is_onboarding_complete,
            verification_status
        INTO v_user;

        v_mode := 'role_appended';
    ELSE
        IF p_password_hash IS NULL OR TRIM(p_password_hash) = '' THEN
            RETURN jsonb_build_object('status', 'password_required');
        END IF;

        v_first_name := COALESCE(NULLIF(TRIM(p_first_name), ''), SPLIT_PART(LOWER(TRIM(v_invite.email)), '@', 1));
        v_last_name := COALESCE(TRIM(p_last_name), '');

        INSERT INTO users (
            email,
            password_hash,
            first_name,
            last_name,
            roles,
            university_id,
            is_active,
            token_version,
            email_verified_at,
            is_onboarding_complete
        ) VALUES (
            LOWER(TRIM(v_invite.email)),
            p_password_hash,
            v_first_name,
            v_last_name,
            ARRAY[v_invite.role]::user_role[],
            v_invite.university_id,
            TRUE,
            1,
            NOW(),
            TRUE
        )
        RETURNING
            id,
            email,
            first_name,
            last_name,
            full_name,
            roles,
            university_id,
            is_active,
            token_version,
            email_verified_at,
            is_onboarding_complete,
            verification_status
        INTO v_user;

        v_mode := 'user_created';
    END IF;

    UPDATE user_invitations
    SET accepted_at = NOW()
    WHERE id = v_invite.id;

    INSERT INTO audit_logs (
        event_type,
        description,
        actor_user_id,
        actor_email,
        entity_type,
        entity_id,
        metadata
    ) VALUES (
        'INVITATION_ACCEPTED',
        'Invitation accepted for role ' || v_invite.role::TEXT || ' (' || v_mode || ').',
        v_user.id,
        v_user.email,
        'user_invitation',
        v_invite.id,
        jsonb_build_object(
            'role', v_invite.role,
            'university_id', v_invite.university_id,
            'invited_by', v_invite.invited_by,
            'mode', v_mode
        )
    );

    RETURN jsonb_build_object(
        'status', 'accepted',
        'mode', v_mode,
        'password_unchanged', (v_mode = 'role_appended'),
        'user', jsonb_build_object(
            'id', v_user.id,
            'email', v_user.email,
            'first_name', v_user.first_name,
            'last_name', v_user.last_name,
            'full_name', v_user.full_name,
            'roles', to_jsonb(v_user.roles),
            'university_id', v_user.university_id,
            'is_active', v_user.is_active,
            'token_version', v_user.token_version,
            'email_verified_at', v_user.email_verified_at,
            'is_onboarding_complete', v_user.is_onboarding_complete,
            'verification_status', v_user.verification_status
        )
    );
END;
$$;

CREATE OR REPLACE FUNCTION rpc_consume_action_token(
    p_token_hash VARCHAR,
    p_purpose VARCHAR,
    p_new_password_hash VARCHAR DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
    v_token auth_action_tokens%ROWTYPE;
    v_user RECORD;
BEGIN
    IF p_purpose NOT IN ('EMAIL_VERIFY', 'PASSWORD_RESET') THEN
        RETURN jsonb_build_object('status', 'INVALID_PURPOSE');
    END IF;

    SELECT * INTO v_token
    FROM auth_action_tokens
    WHERE token_hash = p_token_hash
      AND purpose = p_purpose
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('status', 'INVALID');
    END IF;

    IF v_token.consumed_at IS NOT NULL THEN
        RETURN jsonb_build_object('status', 'ALREADY_USED');
    END IF;

    IF v_token.expires_at <= NOW() THEN
        RETURN jsonb_build_object('status', 'EXPIRED');
    END IF;

    SELECT id, email, is_active, deleted_at
    INTO v_user
    FROM users
    WHERE id = v_token.user_id
    FOR UPDATE;

    IF NOT FOUND OR v_user.deleted_at IS NOT NULL OR NOT v_user.is_active THEN
        RETURN jsonb_build_object('status', 'USER_INACTIVE');
    END IF;

    IF p_purpose = 'PASSWORD_RESET' THEN
        IF p_new_password_hash IS NULL OR TRIM(p_new_password_hash) = '' THEN
            RETURN jsonb_build_object('status', 'PASSWORD_REQUIRED');
        END IF;

        UPDATE users
        SET password_hash = p_new_password_hash,
            token_version = token_version + 1,
            email_verified_at = COALESCE(email_verified_at, NOW())
        WHERE id = v_user.id;

        UPDATE user_sessions
        SET revoked_at = NOW()
        WHERE user_id = v_user.id
          AND revoked_at IS NULL;

        UPDATE auth_action_tokens
        SET consumed_at = NOW()
        WHERE user_id = v_user.id
          AND purpose = 'PASSWORD_RESET'
          AND consumed_at IS NULL;

        INSERT INTO audit_logs (
            event_type,
            description,
            actor_user_id,
            actor_email,
            entity_type,
            entity_id,
            metadata
        ) VALUES (
            'PASSWORD_RESET_COMPLETED',
            'Password reset completed; token_version incremented and all sessions revoked.',
            v_user.id,
            v_user.email,
            'user',
            v_user.id,
            '{}'::jsonb
        );
    ELSE
        UPDATE users
        SET email_verified_at = COALESCE(email_verified_at, NOW())
        WHERE id = v_user.id;

        UPDATE auth_action_tokens
        SET consumed_at = NOW()
        WHERE id = v_token.id;
    END IF;

    RETURN jsonb_build_object(
        'status', 'OK',
        'user_id', v_user.id,
        'email', v_user.email
    );
END;
$$;

-- ==========================================
-- 15. ATOMIC TOURNAMENT VISIBILITY & FEATURED RPC FUNCTIONS
-- ==========================================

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

-- ==========================================
-- 16. ATOMIC GROUP STANDINGS RECALCULATION RPC FUNCTIONS
-- ==========================================

CREATE OR REPLACE FUNCTION rpc_recalculate_group_standings(
    p_group_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
    v_group RECORD;
    v_teams_updated INT := 0;
BEGIN
    PERFORM pg_advisory_xact_lock(hashtext('fnctn_group_standings:' || p_group_id::text));

    SELECT
        g.id AS group_id,
        g.tournament_id,
        t.points_win,
        t.points_draw,
        t.points_loss
    INTO v_group
    FROM tournament_groups g
    JOIN tournaments t ON t.id = g.tournament_id
    WHERE g.id = p_group_id
      AND t.deleted_at IS NULL
    FOR SHARE OF t;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('status', 'not_found');
    END IF;

    UPDATE group_standings
    SET matches_played = 0,
        wins = 0,
        draws = 0,
        losses = 0,
        goals_for = 0,
        goals_against = 0,
        goal_difference = 0,
        points = 0
    WHERE group_id = p_group_id;

    GET DIAGNOSTICS v_teams_updated = ROW_COUNT;

    WITH match_legs AS (
        SELECT
            m.team_a_id AS team_id,
            m.score_team_a AS gf,
            m.score_team_b AS ga
        FROM matches m
        WHERE m.group_id = p_group_id
          AND m.match_type = 'GROUP'
          AND m.status = 'COMPLETED'
          AND m.team_a_id IS NOT NULL
          AND m.team_b_id IS NOT NULL
          AND m.score_team_a IS NOT NULL
          AND m.score_team_b IS NOT NULL

        UNION ALL

        SELECT
            m.team_b_id AS team_id,
            m.score_team_b AS gf,
            m.score_team_a AS ga
        FROM matches m
        WHERE m.group_id = p_group_id
          AND m.match_type = 'GROUP'
          AND m.status = 'COMPLETED'
          AND m.team_a_id IS NOT NULL
          AND m.team_b_id IS NOT NULL
          AND m.score_team_a IS NOT NULL
          AND m.score_team_b IS NOT NULL
    ),
    aggregated AS (
        SELECT
            team_id,
            COUNT(*)::INT AS played,
            SUM(CASE WHEN gf > ga THEN 1 ELSE 0 END)::INT AS won,
            SUM(CASE WHEN gf = ga THEN 1 ELSE 0 END)::INT AS drawn,
            SUM(CASE WHEN gf < ga THEN 1 ELSE 0 END)::INT AS lost,
            SUM(gf)::INT AS scored,
            SUM(ga)::INT AS conceded
        FROM match_legs
        GROUP BY team_id
    )
    UPDATE group_standings gs
    SET matches_played = agg.played,
        wins = agg.won,
        draws = agg.drawn,
        losses = agg.lost,
        goals_for = agg.scored,
        goals_against = agg.conceded,
        goal_difference = agg.scored - agg.conceded,
        points = (agg.won * v_group.points_win)
               + (agg.drawn * v_group.points_draw)
               + (agg.lost * v_group.points_loss)
    FROM aggregated agg
    WHERE gs.group_id = p_group_id
      AND gs.team_id = agg.team_id;

    RETURN jsonb_build_object(
        'status', 'ok',
        'group_id', p_group_id,
        'tournament_id', v_group.tournament_id,
        'teams_count', v_teams_updated
    );
END;
$$;

CREATE OR REPLACE FUNCTION rpc_recalculate_tournament_standings(
    p_tournament_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
    v_exists BOOLEAN;
    v_grp RECORD;
    v_groups_count INT := 0;
BEGIN
    SELECT EXISTS (
        SELECT 1
        FROM tournaments
        WHERE id = p_tournament_id
          AND deleted_at IS NULL
    ) INTO v_exists;

    IF NOT v_exists THEN
        RETURN jsonb_build_object('status', 'not_found');
    END IF;

    FOR v_grp IN
        SELECT id
        FROM tournament_groups
        WHERE tournament_id = p_tournament_id
        ORDER BY sort_order, name
    LOOP
        PERFORM rpc_recalculate_group_standings(v_grp.id);
        v_groups_count := v_groups_count + 1;
    END LOOP;

    RETURN jsonb_build_object(
        'status', 'ok',
        'tournament_id', p_tournament_id,
        'groups_recalculated', v_groups_count
    );
END;
$$;