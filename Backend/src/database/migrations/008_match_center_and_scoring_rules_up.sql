-- ============================================================================
-- Migration: 008_match_center_and_scoring_rules_up.sql
-- Purpose:
--   Add per-tournament configurable Win/Draw/Loss scoring rules, group-stage
--   match linkage & standings columns (goals_for / goals_against), knockout
--   bracket_slot & Third Place support, scoped bracket uniqueness indexes,
--   and atomic PostgreSQL RPCs for recalculating group & tournament standings.
--
-- Safety:
--   - Existing `matches` rows default safely to `match_type = 'KNOCKOUT'` with
--     `group_id = NULL` and `is_third_place = FALSE`.
--   - `matches.group_id` uses `ON DELETE CASCADE` so deleting a group cleanly
--     removes its group matches without violating `chk_matches_group_type`.
--   - `uq_match_bracket_position` is scoped strictly to non-third-place
--     knockout matches so group fixtures never collide with knockout rounds.
--   - `uq_match_third_place` guarantees at most one Third Place match per
--     tournament.
--   - Do NOT execute automatically; review and approve before applying.
-- ============================================================================

BEGIN;

-- ==========================================
-- 1. PER-TOURNAMENT CONFIGURABLE SCORING RULES
-- ==========================================
ALTER TABLE tournaments
    ADD COLUMN IF NOT EXISTS points_win INT NOT NULL DEFAULT 3,
    ADD COLUMN IF NOT EXISTS points_draw INT NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS points_loss INT NOT NULL DEFAULT 0;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_tournaments_scoring_points_non_negative'
          AND conrelid = 'tournaments'::regclass
    ) THEN
        ALTER TABLE tournaments
            ADD CONSTRAINT chk_tournaments_scoring_points_non_negative
            CHECK (points_win >= 0 AND points_draw >= 0 AND points_loss >= 0);
    END IF;
END $$;

-- ==========================================
-- 2. TOURNAMENT GROUPS & GROUP STANDINGS EXTENSIONS
-- ==========================================
ALTER TABLE tournament_groups
    ADD COLUMN IF NOT EXISTS sort_order INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_tournament_groups_tournament_sort
    ON tournament_groups (tournament_id, sort_order, name);

ALTER TABLE group_standings
    ADD COLUMN IF NOT EXISTS goals_for INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS goals_against INT NOT NULL DEFAULT 0;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_group_standings_goals_non_negative'
          AND conrelid = 'group_standings'::regclass
    ) THEN
        ALTER TABLE group_standings
            ADD CONSTRAINT chk_group_standings_goals_non_negative
            CHECK (goals_for >= 0 AND goals_against >= 0);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_group_standings_group_rank
    ON group_standings (group_id, points DESC, goal_difference DESC, goals_for DESC);

-- ==========================================
-- 3. MATCHES: GROUP LINKAGE, BRACKET SLOT & THIRD PLACE SUPPORT
-- ==========================================
ALTER TABLE matches
    ADD COLUMN IF NOT EXISTS group_id UUID NULL REFERENCES tournament_groups(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS match_type VARCHAR(16) NOT NULL DEFAULT 'KNOCKOUT',
    ADD COLUMN IF NOT EXISTS bracket_slot INT NULL,
    ADD COLUMN IF NOT EXISTS is_third_place BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_matches_match_type'
          AND conrelid = 'matches'::regclass
    ) THEN
        ALTER TABLE matches
            ADD CONSTRAINT chk_matches_match_type
            CHECK (match_type IN ('GROUP', 'KNOCKOUT'));
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_matches_group_type'
          AND conrelid = 'matches'::regclass
    ) THEN
        ALTER TABLE matches
            ADD CONSTRAINT chk_matches_group_type
            CHECK (
                (match_type = 'GROUP' AND group_id IS NOT NULL AND is_third_place = FALSE)
                OR (match_type = 'KNOCKOUT' AND group_id IS NULL)
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_matches_bracket_slot_positive'
          AND conrelid = 'matches'::regclass
    ) THEN
        ALTER TABLE matches
            ADD CONSTRAINT chk_matches_bracket_slot_positive
            CHECK (bracket_slot IS NULL OR bracket_slot > 0);
    END IF;
END $$;

-- Scope bracket position uniqueness strictly to non-third-place knockout matches
DROP INDEX IF EXISTS uq_match_bracket_position;
CREATE UNIQUE INDEX uq_match_bracket_position
    ON matches (tournament_id, round_number, match_number)
    WHERE match_type = 'KNOCKOUT'
      AND is_third_place = FALSE
      AND round_number IS NOT NULL
      AND match_number IS NOT NULL;

-- Guarantee at most one Third Place match per tournament
CREATE UNIQUE INDEX IF NOT EXISTS uq_match_third_place
    ON matches (tournament_id)
    WHERE match_type = 'KNOCKOUT' AND is_third_place = TRUE;

CREATE INDEX IF NOT EXISTS idx_matches_group_id
    ON matches (group_id, scheduled_time ASC NULLS LAST, id)
    WHERE group_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_matches_public_scores
    ON matches (tournament_id, status, scheduled_time ASC NULLS LAST);

-- ==========================================
-- 4. ATOMIC STANDINGS RECALCULATION RPCs (PostgREST / supabase-py)
-- ==========================================

-- 4A. Recalculate all standings rows for a single group from COMPLETED group matches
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

    -- Lock and reset all standings rows in this group to 0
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

    -- Aggregate all COMPLETED group matches atomically in a single set-based update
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

-- 4B. Recalculate standings across every group in a tournament (e.g. after scoring rules update)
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

-- Production Hardening Note (Supabase — MANDATORY PRE-PRODUCTION BLOCKER):
-- Once SUPABASE_SERVICE_ROLE_KEY is configured in production, uncomment and run:
--   REVOKE ALL ON FUNCTION rpc_recalculate_group_standings(UUID) FROM PUBLIC, anon, authenticated;
--   GRANT EXECUTE ON FUNCTION rpc_recalculate_group_standings(UUID) TO service_role;
--   REVOKE ALL ON FUNCTION rpc_recalculate_tournament_standings(UUID) FROM PUBLIC, anon, authenticated;
--   GRANT EXECUTE ON FUNCTION rpc_recalculate_tournament_standings(UUID) TO service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
