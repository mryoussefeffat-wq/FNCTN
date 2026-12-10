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
    is_onboarding_complete BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMP WITH TIME ZONE -- GDPR Soft Delete
);

CREATE TABLE user_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(255) UNIQUE NOT NULL,
    user_agent TEXT,
    ip_address INET,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    revoked_at TIMESTAMP WITH TIME ZONE,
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
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMP WITH TIME ZONE, -- Soft delete protects paid enrollments and fan tickets
    CONSTRAINT chk_tournament_dates CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)
);

CREATE TABLE tournament_groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tournament_id UUID NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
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
    points INT NOT NULL DEFAULT 0,
    goal_difference INT NOT NULL DEFAULT 0,
    CONSTRAINT uq_group_standing_team UNIQUE (group_id, team_id)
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
    total_capacity INT NOT NULL CHECK (total_capacity >= 0),
    sold_count INT NOT NULL DEFAULT 0 CHECK (sold_count >= 0 AND sold_count <= total_capacity),
    status ticket_status NOT NULL DEFAULT 'AVAILABLE'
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
    pitch_id UUID REFERENCES pitches(id) ON DELETE RESTRICT,
    venue_text VARCHAR(255), -- Free-text match venue / pitch (Staff Studio Organization)
    stage VARCHAR(100) NOT NULL,
    label VARCHAR(30), -- Display label e.g. 'R16 1', 'QF 1', 'SF 1', 'FINAL'
    round_number SMALLINT CHECK (round_number IS NULL OR round_number > 0),
    match_number SMALLINT CHECK (match_number IS NULL OR match_number > 0),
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
CREATE TRIGGER trg_athlete_profiles_updated_at BEFORE UPDATE ON athlete_profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_teams_updated_at BEFORE UPDATE ON teams FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_venues_updated_at BEFORE UPDATE ON venues FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_pitches_updated_at BEFORE UPDATE ON pitches FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_tournaments_updated_at BEFORE UPDATE ON tournaments FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_matches_updated_at BEFORE UPDATE ON matches FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ==========================================
-- 13. CONSTRAINTS & PERFORMANCE INDEXES
-- ==========================================

-- Users & Auth
CREATE UNIQUE INDEX uq_users_active_email ON users (LOWER(email)) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_roles_gin ON users USING GIN (roles);
CREATE INDEX idx_users_university_id ON users (university_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_verification_queue ON users (verification_status, verification_submitted_at) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_full_name_trgm ON users USING GIN (full_name gin_trgm_ops);
CREATE INDEX idx_users_student_academic_id ON users (student_academic_id) WHERE student_academic_id IS NOT NULL;
CREATE INDEX idx_user_sessions_active ON user_sessions (user_id, expires_at) WHERE revoked_at IS NULL;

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
CREATE INDEX idx_tournament_sponsors_tournament_id ON tournament_sponsors (tournament_id, sort_order);
CREATE INDEX idx_tournament_fan_services_tournament_id ON tournament_fan_services (tournament_id, sort_order);
CREATE INDEX idx_tournament_news_tournament_published ON tournament_news (tournament_id, published_at DESC);
CREATE INDEX idx_tickets_tournament_id ON tickets (tournament_id);
CREATE INDEX idx_purchased_tickets_option_id ON purchased_tickets (ticket_option_id);

-- Registrations & Payments
CREATE INDEX idx_tournament_teams_tournament_id ON tournament_teams (tournament_id);
CREATE INDEX idx_tournament_teams_team_id ON tournament_teams (team_id);
CREATE INDEX idx_payments_tournament_team_submitted ON payments (tournament_team_id, submitted_at DESC);
CREATE INDEX idx_payments_status_submitted ON payments (status, submitted_at DESC);
CREATE INDEX idx_tournament_rosters_tournament_team_id ON tournament_rosters (tournament_team_id);
CREATE INDEX idx_tournament_rosters_user_id ON tournament_rosters (user_id);

-- Matches & Events
CREATE UNIQUE INDEX uq_match_bracket_position
    ON matches (tournament_id, round_number, match_number)
    WHERE round_number IS NOT NULL AND match_number IS NOT NULL;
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