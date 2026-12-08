-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ==========================================
-- 1. ENUMS
-- ==========================================
CREATE TYPE user_role AS ENUM ('ATHLETE', 'ORGANIZER', 'UNI_ADMIN', 'SCOUT', 'ADMIN');
CREATE TYPE verification_status AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'ACTION_REQUIRED');
CREATE TYPE dominant_foot AS ENUM ('RIGHT', 'LEFT', 'BOTH');
CREATE TYPE gender_category AS ENUM ('MEN', 'WOMEN', 'MIXED');
CREATE TYPE member_role AS ENUM ('CAPTAIN', 'PLAYER', 'SUBSTITUTE');
CREATE TYPE member_status AS ENUM ('ACTIVE', 'FORMER');
CREATE TYPE tournament_status AS ENUM ('UPCOMING', 'LIVE', 'PAST');
CREATE TYPE ticket_status AS ENUM ('AVAILABLE', 'LIMITED', 'SOLD_OUT');
CREATE TYPE purchased_ticket_status AS ENUM ('VALID', 'SCANNED', 'CANCELLED');
CREATE TYPE approval_status AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
CREATE TYPE payment_method AS ENUM ('INSTAPAY', 'BANK_TRANSFER', 'CASH');
CREATE TYPE payment_status AS ENUM ('PENDING', 'PAID', 'REJECTED');
CREATE TYPE match_status AS ENUM ('SCHEDULED', 'LIVE', 'HALFTIME', 'FULLTIME');
CREATE TYPE match_slot AS ENUM ('TEAM_A', 'TEAM_B');
CREATE TYPE roll_call_status AS ENUM ('UNMARKED', 'PRESENT', 'NO_SHOW');
CREATE TYPE event_team AS ENUM ('TEAMA', 'TEAMB');

-- ==========================================
-- 2. CORE ENTITIES
-- ==========================================
CREATE TABLE universities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    logo_url VARCHAR(255),
    city VARCHAR(100)
);

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    phone VARCHAR(50),
    roles user_role[] DEFAULT '{}',
    university_id UUID REFERENCES universities(id) ON DELETE SET NULL,
    national_id_front_url VARCHAR(255),
    national_id_back_url VARCHAR(255),
    student_id_card_url VARCHAR(255),
    verification_status verification_status DEFAULT 'PENDING',
    rejection_reason TEXT,
    is_onboarding_complete BOOLEAN DEFAULT FALSE,
    deleted_at TIMESTAMP WITH TIME ZONE -- GDPR Soft Delete
);

CREATE TABLE athlete_profiles (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    gender VARCHAR(50),
    bio TEXT,
    avatar_url VARCHAR(255),
    age INT,
    height_cm INT,
    weight_kg INT,
    jersey_number INT,
    dominant_foot dominant_foot,
    primary_position VARCHAR(100),
    sports TEXT[],
    cumulative_stats JSONB DEFAULT '{}'::jsonb
);

-- ==========================================
-- 3. TEAMS & ROSTERS
-- ==========================================
CREATE TABLE teams (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    logo_url VARCHAR(255),
    sport VARCHAR(100) NOT NULL,
    color VARCHAR(7),
    university_id UUID REFERENCES universities(id) ON DELETE RESTRICT,
    owner_id UUID REFERENCES users(id) ON DELETE RESTRICT, -- Administrative Owner
    category gender_category NOT NULL, -- Eligibility Constraint
    invite_code VARCHAR(6) UNIQUE NOT NULL
);

CREATE TABLE team_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id UUID REFERENCES teams(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    role member_role DEFAULT 'PLAYER',
    status member_status DEFAULT 'ACTIVE',
    joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    left_at TIMESTAMP WITH TIME ZONE
);

-- ==========================================
-- 4. VENUES & PITCHES (Normalization)
-- ==========================================
CREATE TABLE venues (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    location TEXT
);

CREATE TABLE pitches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    venue_id UUID REFERENCES venues(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    surface_type VARCHAR(100)
);

-- ==========================================
-- 5. TOURNAMENTS & GROUPS
-- ==========================================
CREATE TABLE tournaments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    sport VARCHAR(100) NOT NULL,
    city VARCHAR(100),
    cover_image_url VARCHAR(255),
    organizer_id UUID REFERENCES users(id) ON DELETE RESTRICT,
    category gender_category NOT NULL, -- Eligibility Constraint
    status tournament_status DEFAULT 'UPCOMING',
    start_date TIMESTAMP WITH TIME ZONE,
    end_date TIMESTAMP WITH TIME ZONE,
    venue_details JSONB,
    rules JSONB,
    max_teams INT NOT NULL,
    min_team_size INT DEFAULT 1,
    entry_fee_egp INT DEFAULT 0
);

CREATE TABLE tournament_groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tournament_id UUID REFERENCES tournaments(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL
);

CREATE TABLE group_standings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID REFERENCES tournament_groups(id) ON DELETE CASCADE,
    team_id UUID REFERENCES teams(id) ON DELETE CASCADE,
    matches_played INT DEFAULT 0,
    wins INT DEFAULT 0,
    draws INT DEFAULT 0,
    losses INT DEFAULT 0,
    points INT DEFAULT 0,
    goal_difference INT DEFAULT 0
);

CREATE TABLE tournament_sponsors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tournament_id UUID REFERENCES tournaments(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    badge VARCHAR(50),
    tier VARCHAR(100),
    logo_url VARCHAR(255),
    tagline VARCHAR(255),
    offer_text VARCHAR(255)
);

CREATE TABLE tournament_fan_services (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tournament_id UUID REFERENCES tournaments(id) ON DELETE CASCADE,
    icon VARCHAR(10),
    label VARCHAR(100) NOT NULL,
    enabled BOOLEAN DEFAULT TRUE
);

CREATE TABLE tournament_news (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tournament_id UUID REFERENCES tournaments(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    category VARCHAR(100),
    snippet TEXT,
    published_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ==========================================
-- 6. TICKETING
-- ==========================================
CREATE TABLE tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tournament_id UUID REFERENCES tournaments(id) ON DELETE CASCADE,
    tier VARCHAR(100) NOT NULL,
    price_egp INT DEFAULT 0,
    total_capacity INT NOT NULL,
    sold_count INT DEFAULT 0,
    status ticket_status DEFAULT 'AVAILABLE'
);

CREATE TABLE purchased_tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_option_id UUID REFERENCES tickets(id) ON DELETE RESTRICT,
    fan_name VARCHAR(255) NOT NULL,
    fan_email VARCHAR(255) NOT NULL,
    fan_phone VARCHAR(50),
    quantity INT NOT NULL,
    qr_code_string VARCHAR(255) UNIQUE NOT NULL,
    status purchased_ticket_status DEFAULT 'VALID'
);

-- ==========================================
-- 7. REGISTRATIONS & PAYMENTS
-- ==========================================
CREATE TABLE tournament_teams (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tournament_id UUID REFERENCES tournaments(id) ON DELETE CASCADE,
    team_id UUID REFERENCES teams(id) ON DELETE CASCADE,
    approval_status approval_status DEFAULT 'PENDING',
    official_permit_code VARCHAR(100),
    latest_payment_id UUID -- Foreign Key added via ALTER TABLE below
);

CREATE TABLE payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tournament_team_id UUID REFERENCES tournament_teams(id) ON DELETE CASCADE,
    amount_egp INT NOT NULL,
    method payment_method NOT NULL,
    reference_code VARCHAR(255),
    receipt_image_url VARCHAR(255),
    rejection_reason TEXT,
    status payment_status DEFAULT 'PENDING',
    submitted_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Resolve circular dependency between payments and tournament_teams
ALTER TABLE tournament_teams 
ADD CONSTRAINT fk_latest_payment 
FOREIGN KEY (latest_payment_id) REFERENCES payments(id) ON DELETE SET NULL;

CREATE TABLE tournament_rosters (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tournament_team_id UUID REFERENCES tournament_teams(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    jersey_number INT,
    position VARCHAR(100)
);

-- ==========================================
-- 8. MATCHES & TIMELINES
-- ==========================================
CREATE TABLE matches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tournament_id UUID REFERENCES tournaments(id) ON DELETE CASCADE,
    pitch_id UUID REFERENCES pitches(id) ON DELETE RESTRICT,
    stage VARCHAR(100) NOT NULL,
    status match_status DEFAULT 'SCHEDULED',
    period VARCHAR(50),
    clock_base_seconds INT DEFAULT 0,
    clock_started_at TIMESTAMP WITH TIME ZONE,
    team_a_id UUID REFERENCES teams(id) ON DELETE SET NULL,
    team_b_id UUID REFERENCES teams(id) ON DELETE SET NULL,
    placeholder_team_a VARCHAR(255),
    placeholder_team_b VARCHAR(255),
    next_match_id UUID REFERENCES matches(id) ON DELETE SET NULL,
    next_match_slot match_slot,
    loser_next_match_id UUID REFERENCES matches(id) ON DELETE SET NULL,
    loser_next_match_slot match_slot,
    score_team_a INT DEFAULT 0,
    score_team_b INT DEFAULT 0,
    penalty_score_team_a INT, -- Penalty Shootout Tracking
    penalty_score_team_b INT, -- Penalty Shootout Tracking
    set_scores JSONB,
    winner_team_id UUID REFERENCES teams(id) ON DELETE SET NULL,
    stats JSONB,
    scheduled_time TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE match_rosters (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    match_id UUID REFERENCES matches(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    team_id UUID REFERENCES teams(id) ON DELETE CASCADE,
    roll_call_status roll_call_status DEFAULT 'UNMARKED',
    check_in_time TIMESTAMP WITH TIME ZONE
);

CREATE TABLE match_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    match_id UUID REFERENCES matches(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    tournament_roster_id UUID REFERENCES tournament_rosters(id) ON DELETE SET NULL,
    minute INT NOT NULL,
    type VARCHAR(100) NOT NULL,
    team event_team NOT NULL,
    detail TEXT
);

-- ==========================================
-- 9. SCOUTING & ADMIN LOGS
-- ==========================================
CREATE TABLE scout_bookmarks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scout_id UUID REFERENCES users(id) ON DELETE CASCADE,
    athlete_id UUID REFERENCES users(id) ON DELETE CASCADE,
    notes TEXT
);

CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_type VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    actor_email VARCHAR(255) NOT NULL,
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);