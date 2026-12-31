-- ============================================================================
-- Migration: 008_match_center_and_scoring_rules_down.sql
-- Purpose:
--   Revert migration 008_match_center_and_scoring_rules_up.sql cleanly.
-- ============================================================================

BEGIN;

-- 1. Drop standings recalculation RPCs
DROP FUNCTION IF EXISTS rpc_recalculate_tournament_standings(UUID);
DROP FUNCTION IF EXISTS rpc_recalculate_group_standings(UUID);

-- 2. Revert matches indexes, constraints, and columns
DROP INDEX IF EXISTS idx_matches_public_scores;
DROP INDEX IF EXISTS idx_matches_group_id;
DROP INDEX IF EXISTS uq_match_third_place;
DROP INDEX IF EXISTS uq_match_bracket_position;

-- Clear round/match coordinates on any GROUP or third-place rows before restoring legacy index
UPDATE matches
SET round_number = NULL,
    match_number = NULL
WHERE match_type = 'GROUP' OR is_third_place = TRUE;

ALTER TABLE matches
    DROP CONSTRAINT IF EXISTS chk_matches_bracket_slot_positive,
    DROP CONSTRAINT IF EXISTS chk_matches_group_type,
    DROP CONSTRAINT IF EXISTS chk_matches_match_type,
    DROP COLUMN IF EXISTS is_third_place,
    DROP COLUMN IF EXISTS bracket_slot,
    DROP COLUMN IF EXISTS match_type,
    DROP COLUMN IF EXISTS group_id;

CREATE UNIQUE INDEX uq_match_bracket_position
    ON matches (tournament_id, round_number, match_number)
    WHERE round_number IS NOT NULL AND match_number IS NOT NULL;

-- 3. Revert group_standings and tournament_groups extensions
DROP INDEX IF EXISTS idx_group_standings_group_rank;

ALTER TABLE group_standings
    DROP CONSTRAINT IF EXISTS chk_group_standings_goals_non_negative,
    DROP COLUMN IF EXISTS goals_against,
    DROP COLUMN IF EXISTS goals_for;

DROP INDEX IF EXISTS idx_tournament_groups_tournament_sort;

ALTER TABLE tournament_groups
    DROP COLUMN IF EXISTS created_at,
    DROP COLUMN IF EXISTS sort_order;

-- 4. Revert tournaments scoring rule columns
ALTER TABLE tournaments
    DROP CONSTRAINT IF EXISTS chk_tournaments_scoring_points_non_negative,
    DROP COLUMN IF EXISTS points_loss,
    DROP COLUMN IF EXISTS points_draw,
    DROP COLUMN IF EXISTS points_win;

NOTIFY pgrst, 'reload schema';

COMMIT;
