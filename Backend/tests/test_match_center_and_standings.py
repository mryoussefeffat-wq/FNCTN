"""Automated Phase 2 test suite for Public Match Center (`/api/public/scores`),
Staff Studio Groups & Auto-Calculated Standings, Knockout Bracket & Third Place,
Completed Match Validation, Safe Reverts, Approved-Teams-Only Enforcement, and RBAC.

Uses a constraint-enforcing FakeSupabaseClient so tests execute the REAL
SupaBaseOrganizerRepository and SupaBasePublicRepository code end-to-end.
"""

from copy import deepcopy
from datetime import datetime, timezone
import os
import sys
from types import SimpleNamespace
from typing import Any, Dict, List, Optional
import uuid

import pytest
from fastapi.testclient import TestClient

# Ensure Backend/src and Backend/src/Services are on sys.path
BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SRC_DIR = os.path.join(BACKEND_DIR, "src")
SERVICES_DIR = os.path.join(SRC_DIR, "Services")
for p in (SRC_DIR, SERVICES_DIR):
    if p not in sys.path:
        sys.path.insert(0, p)

os.environ.setdefault("ENVIRONMENT", "development")
os.environ.setdefault("JWT_SECRET", "test-jwt-secret-key-for-fnctn-phase2-pytest-suite-2026")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_KEY", "test-supabase-key")
os.environ.setdefault("ALLOWED_ORIGINS", "http://localhost:8443,http://localhost:5173")
os.environ["EMAIL_PROVIDER"] = "console"

from main import app
from Authentication.Security.rate_limit import rate_limiter
from Authentication.dependencies import get_auth_repo
from Organizer.dependencies import get_organizer_repo
from Public.dependencies import get_public_repo
from Organizer.Repositories.Implementations.SupaBase.supaBase_organizerRepository import (
    SupaBaseOrganizerRepository,
)
from Public.Repositories.Implementations.SupaBase.supaBase_publicRepository import (
    SupaBasePublicRepository,
)
from tests.test_auth_and_rbac import InMemoryAuthRepo


# ============================================================================
# Constraint-Enforcing Fake Supabase Client (PostgREST + Migration 008 RPCs)
# ============================================================================

class FakeQueryBuilder:
    def __init__(self, db: "FakeSupabaseClient", table_name: str) -> None:
        self._db = db
        self._table = table_name
        self._op: str = "select"
        self._select_cols: str = "*"
        self._payload: Any = None
        self._filters: List[Any] = []
        self._orders: List[tuple] = []
        self._limit: Optional[int] = None

    def select(self, cols: str = "*") -> "FakeQueryBuilder":
        self._op = "select"
        self._select_cols = cols
        return self

    def insert(self, payload: Any) -> "FakeQueryBuilder":
        self._op = "insert"
        self._payload = payload
        return self

    def update(self, payload: Dict[str, Any]) -> "FakeQueryBuilder":
        self._op = "update"
        self._payload = payload
        return self

    def delete(self) -> "FakeQueryBuilder":
        self._op = "delete"
        return self

    def eq(self, col: str, val: Any) -> "FakeQueryBuilder":
        self._filters.append(("eq", col, val))
        return self

    def neq(self, col: str, val: Any) -> "FakeQueryBuilder":
        self._filters.append(("neq", col, val))
        return self

    def in_(self, col: str, vals: List[Any]) -> "FakeQueryBuilder":
        self._filters.append(("in", col, set(vals)))
        return self

    def is_(self, col: str, val: Any) -> "FakeQueryBuilder":
        self._filters.append(("is", col, val))
        return self

    def ilike(self, col: str, val: str) -> "FakeQueryBuilder":
        self._filters.append(("ilike", col, val.lower()))
        return self

    def or_(self, expr: str) -> "FakeQueryBuilder":
        self._filters.append(("or", expr, None))
        return self

    def order(self, col: str, desc: bool = False) -> "FakeQueryBuilder":
        self._orders.append((col, desc))
        return self

    def limit(self, n: int) -> "FakeQueryBuilder":
        self._limit = n
        return self

    def _matches(self, row: Dict[str, Any]) -> bool:
        for op, col, val in self._filters:
            if op == "eq":
                if row.get(col) != val:
                    return False
            elif op == "neq":
                if row.get(col) == val:
                    return False
            elif op == "in":
                if row.get(col) not in val:
                    return False
            elif op == "is":
                if str(val).lower() == "null" and row.get(col) is not None:
                    return False
            elif op == "ilike":
                if str(row.get(col) or "").lower() != val:
                    return False
            elif op == "or":
                clauses = [c.strip() for c in col.split(",") if c.strip()]
                any_hit = False
                for cl in clauses:
                    parts = cl.split(".", 2)
                    if len(parts) == 3 and parts[1] == "eq":
                        if str(row.get(parts[0]) or "") == parts[2]:
                            any_hit = True
                            break
                if not any_hit:
                    return False
        return True

    def _hydrate_joins(self, row: Dict[str, Any]) -> Dict[str, Any]:
        out = deepcopy(row)
        if self._table == "teams" and "universities(" in self._select_cols:
            uni = next(
                (u for u in self._db.tables["universities"] if u["id"] == row.get("university_id")),
                None,
            )
            out["universities"] = {"name": uni["name"]} if uni else None
        elif self._table == "tournament_teams" and "teams(" in self._select_cols:
            tm = next(
                (t for t in self._db.tables["teams"] if t["id"] == row.get("team_id")),
                None,
            )
            if tm:
                uni = next(
                    (u for u in self._db.tables["universities"] if u["id"] == tm.get("university_id")),
                    None,
                )
                out["teams"] = {
                    "deleted_at": tm.get("deleted_at"),
                    "universities": {"name": uni["name"]} if uni else None,
                }
            else:
                out["teams"] = None
        return out

    def execute(self) -> SimpleNamespace:
        rows = self._db.tables[self._table]
        if self._op == "select":
            matched = [self._hydrate_joins(r) for r in rows if self._matches(r)]
            for col, desc in reversed(self._orders):
                def _sort_key(r: Dict[str, Any], c: str = col):
                    v = r.get(c)
                    if v is None:
                        return (1, "")
                    if isinstance(v, bool):
                        return (0, int(v))
                    return (0, v)
                matched.sort(key=_sort_key, reverse=desc)
            if self._limit is not None:
                matched = matched[: self._limit]
            return SimpleNamespace(data=matched)

        if self._op == "insert":
            items = self._payload if isinstance(self._payload, list) else [self._payload]
            inserted = []
            for item in items:
                rec = self._db._apply_defaults(self._table, deepcopy(item))
                rows.append(rec)
                inserted.append(deepcopy(rec))
            self._db._assert_constraints()
            return SimpleNamespace(data=inserted)

        if self._op == "update":
            updated = []
            for r in rows:
                if self._matches(r):
                    for k, v in self._payload.items():
                        r[k] = deepcopy(v)
                    updated.append(deepcopy(r))
            self._db._assert_constraints()
            return SimpleNamespace(data=updated)

        if self._op == "delete":
            removed = [r for r in rows if self._matches(r)]
            self._db.tables[self._table] = [r for r in rows if not self._matches(r)]
            # Mirror ON DELETE CASCADE on tournament_groups -> group_standings & matches
            if self._table == "tournament_groups" and removed:
                removed_gids = {r["id"] for r in removed}
                self._db.tables["group_standings"] = [
                    gs for gs in self._db.tables["group_standings"]
                    if gs.get("group_id") not in removed_gids
                ]
                self._db.tables["matches"] = [
                    m for m in self._db.tables["matches"]
                    if m.get("group_id") not in removed_gids
                ]
            # Mirror ON DELETE SET NULL on matches.next_match_id / loser_next_match_id
            if self._table == "matches" and removed:
                removed_mids = {r["id"] for r in removed}
                for m in self._db.tables["matches"]:
                    if m.get("next_match_id") in removed_mids:
                        m["next_match_id"] = None
                    if m.get("loser_next_match_id") in removed_mids:
                        m["loser_next_match_id"] = None
            self._db._assert_constraints()
            return SimpleNamespace(data=deepcopy(removed))

        raise ValueError(f"Unsupported op: {self._op}")


class FakeRpcBuilder:
    def __init__(self, db: "FakeSupabaseClient", fn_name: str, params: Dict[str, Any]) -> None:
        self._db = db
        self._fn_name = fn_name
        self._params = params

    def execute(self) -> SimpleNamespace:
        return SimpleNamespace(data=self._db._execute_rpc(self._fn_name, self._params))


class FakeSupabaseClient:
    """In-memory PostgREST + PostgreSQL constraint & RPC simulator."""

    def __init__(self) -> None:
        self.tables: Dict[str, List[Dict[str, Any]]] = {
            "universities": [],
            "users": [],
            "teams": [],
            "team_members": [],
            "tournaments": [],
            "tournament_teams": [],
            "tournament_sponsors": [],
            "tournament_fan_services": [],
            "tickets": [],
            "payments": [],
            "tournament_groups": [],
            "group_standings": [],
            "matches": [],
            "mailing_list_subscribers": [],
        }

    def table(self, name: str) -> FakeQueryBuilder:
        return FakeQueryBuilder(self, name)

    def rpc(self, fn_name: str, params: Dict[str, Any]) -> FakeRpcBuilder:
        return FakeRpcBuilder(self, fn_name, params)

    def _apply_defaults(self, table: str, rec: Dict[str, Any]) -> Dict[str, Any]:
        now_iso = datetime.now(timezone.utc).isoformat()
        rec.setdefault("id", str(uuid.uuid4()))
        if table == "tournaments":
            rec.setdefault("deleted_at", None)
            rec.setdefault("created_at", now_iso)
            rec.setdefault("is_published", False)
            rec.setdefault("is_featured", False)
            rec.setdefault("points_win", 3)
            rec.setdefault("points_draw", 1)
            rec.setdefault("points_loss", 0)
            rec.setdefault("max_teams", 8)
            rec.setdefault("entry_fee_egp", 0)
            rec.setdefault("show_prize_pool", False)
            rec.setdefault("show_fan_tickets", False)
            rec.setdefault("show_ticket_capacity", False)
        elif table == "teams":
            rec.setdefault("deleted_at", None)
            rec.setdefault("created_at", now_iso)
        elif table == "tournament_teams":
            rec.setdefault("enrolled_at", now_iso)
            rec.setdefault("approval_status", "PENDING")
        elif table == "tournament_groups":
            rec.setdefault("sort_order", 0)
        elif table == "group_standings":
            rec.setdefault("matches_played", 0)
            rec.setdefault("wins", 0)
            rec.setdefault("draws", 0)
            rec.setdefault("losses", 0)
            rec.setdefault("goals_for", 0)
            rec.setdefault("goals_against", 0)
            rec.setdefault("goal_difference", 0)
            rec.setdefault("points", 0)
        elif table == "matches":
            rec.setdefault("match_type", "KNOCKOUT")
            rec.setdefault("group_id", None)
            rec.setdefault("is_third_place", False)
            rec.setdefault("status", "SCHEDULED")
            rec.setdefault("score_team_a", 0)
            rec.setdefault("score_team_b", 0)
            rec.setdefault("penalty_score_team_a", None)
            rec.setdefault("penalty_score_team_b", None)
            rec.setdefault("winner_team_id", None)
            rec.setdefault("next_match_id", None)
            rec.setdefault("next_match_slot", None)
            rec.setdefault("loser_next_match_id", None)
            rec.setdefault("loser_next_match_slot", None)
            rec.setdefault("status_note", None)
            rec.setdefault("scheduled_time", None)
            rec.setdefault("scheduled_end_time", None)
            rec.setdefault("venue_text", None)
        return rec

    def _assert_constraints(self) -> None:
        # 1. Tournament visibility & single featured constraints
        featured = [
            t["id"]
            for t in self.tables["tournaments"]
            if t.get("deleted_at") is None and t.get("is_featured")
        ]
        assert len(featured) <= 1, f"Multiple featured tournaments: {featured}"
        for t in self.tables["tournaments"]:
            assert not (t.get("is_featured") and not t.get("is_published"))

        # 2. Match constraints from migration 008
        seen_bracket_pos = set()
        seen_third_place = set()
        group_ids = {g["id"] for g in self.tables["tournament_groups"]}
        for m in self.tables["matches"]:
            mt = str(m.get("match_type") or "").upper()
            gid = m.get("group_id")
            is_tp = bool(m.get("is_third_place", False))
            # chk_matches_group_type
            if mt == "GROUP":
                assert gid is not None and not is_tp, f"chk_matches_group_type violated: {m}"
                assert gid in group_ids, f"FK matches.group_id violated: {m}"
            elif mt == "KNOCKOUT":
                assert gid is None, f"chk_matches_group_type violated: {m}"
            else:
                raise AssertionError(f"Invalid match_type: {mt}")

            # chk_distinct_teams
            if m.get("team_a_id") and m.get("team_b_id"):
                assert m["team_a_id"] != m["team_b_id"], f"chk_distinct_teams violated: {m}"

            # chk_valid_winner
            if m.get("winner_team_id") is not None:
                assert m["winner_team_id"] in (m.get("team_a_id"), m.get("team_b_id")), (
                    f"chk_valid_winner violated: {m}"
                )

            # uq_match_bracket_position
            if mt == "KNOCKOUT" and not is_tp and m.get("round_number") and m.get("match_number"):
                key = (m["tournament_id"], m["round_number"], m["match_number"])
                assert key not in seen_bracket_pos, f"uq_match_bracket_position violated: {key}"
                seen_bracket_pos.add(key)

            # uq_match_third_place
            if mt == "KNOCKOUT" and is_tp:
                tid = m["tournament_id"]
                assert tid not in seen_third_place, f"uq_match_third_place violated: {tid}"
                seen_third_place.add(tid)

    def _execute_rpc(self, fn_name: str, params: Dict[str, Any]) -> Dict[str, Any]:
        if fn_name == "rpc_set_tournament_visibility":
            tid = params["p_tournament_id"]
            pub = bool(params["p_is_published"])
            row = next((t for t in self.tables["tournaments"] if t["id"] == tid and t.get("deleted_at") is None), None)
            if not row:
                return {"status": "not_found"}
            row["is_published"] = pub
            if not pub:
                row["is_featured"] = False
            self._assert_constraints()
            return {"status": "ok", "tournament_id": tid, "is_published": row["is_published"], "is_featured": row["is_featured"]}

        if fn_name == "rpc_set_featured_tournament":
            tid = params.get("p_tournament_id")
            if tid is None:
                for t in self.tables["tournaments"]:
                    if t.get("deleted_at") is None:
                        t["is_featured"] = False
                return {"status": "cleared", "tournament_id": None}
            row = next((t for t in self.tables["tournaments"] if t["id"] == tid and t.get("deleted_at") is None), None)
            if not row:
                return {"status": "not_found"}
            if not row.get("is_published"):
                return {"status": "not_published"}
            for t in self.tables["tournaments"]:
                if t.get("deleted_at") is None:
                    t["is_featured"] = (t["id"] == tid)
            self._assert_constraints()
            return {"status": "ok", "tournament_id": tid}

        if fn_name == "rpc_recalculate_group_standings":
            gid = params["p_group_id"]
            grp = next((g for g in self.tables["tournament_groups"] if g["id"] == gid), None)
            if not grp:
                return {"status": "not_found"}
            tourn = next((t for t in self.tables["tournaments"] if t["id"] == grp["tournament_id"]), None)
            if not tourn:
                return {"status": "not_found"}
            p_win = int(tourn.get("points_win") if tourn.get("points_win") is not None else 3)
            p_draw = int(tourn.get("points_draw") if tourn.get("points_draw") is not None else 1)
            p_loss = int(tourn.get("points_loss") if tourn.get("points_loss") is not None else 0)

            gs_rows = [gs for gs in self.tables["group_standings"] if gs["group_id"] == gid]
            stats = {
                gs["team_id"]: {"p": 0, "w": 0, "d": 0, "l": 0, "gf": 0, "ga": 0}
                for gs in gs_rows
            }
            for m in self.tables["matches"]:
                if (
                    m.get("group_id") == gid
                    and str(m.get("match_type") or "").upper() == "GROUP"
                    and str(m.get("status") or "").upper() == "COMPLETED"
                    and m.get("team_a_id") in stats
                    and m.get("team_b_id") in stats
                    and m.get("score_team_a") is not None
                    and m.get("score_team_b") is not None
                ):
                    sa = int(m["score_team_a"])
                    sb = int(m["score_team_b"])
                    a = stats[m["team_a_id"]]
                    b = stats[m["team_b_id"]]
                    a["p"] += 1
                    b["p"] += 1
                    a["gf"] += sa
                    a["ga"] += sb
                    b["gf"] += sb
                    b["ga"] += sa
                    if sa > sb:
                        a["w"] += 1
                        b["l"] += 1
                    elif sb > sa:
                        b["w"] += 1
                        a["l"] += 1
                    else:
                        a["d"] += 1
                        b["d"] += 1

            for gs in gs_rows:
                s = stats[gs["team_id"]]
                gs["matches_played"] = s["p"]
                gs["wins"] = s["w"]
                gs["draws"] = s["d"]
                gs["losses"] = s["l"]
                gs["goals_for"] = s["gf"]
                gs["goals_against"] = s["ga"]
                gs["goal_difference"] = s["gf"] - s["ga"]
                gs["points"] = s["w"] * p_win + s["d"] * p_draw + s["l"] * p_loss

            return {"status": "ok", "group_id": gid, "teams_updated": len(gs_rows)}

        if fn_name == "rpc_recalculate_tournament_standings":
            tid = params["p_tournament_id"]
            tourn = next((t for t in self.tables["tournaments"] if t["id"] == tid and t.get("deleted_at") is None), None)
            if not tourn:
                return {"status": "not_found"}
            g_ids = [g["id"] for g in self.tables["tournament_groups"] if g["tournament_id"] == tid]
            for gid in g_ids:
                self._execute_rpc("rpc_recalculate_group_standings", {"p_group_id": gid})
            return {"status": "ok", "tournament_id": tid, "groups_recalculated": len(g_ids)}

        raise ValueError(f"Unknown RPC: {fn_name}")


def _build_real_repos(fake_db: FakeSupabaseClient):
    org_repo = SupaBaseOrganizerRepository.__new__(SupaBaseOrganizerRepository)
    org_repo.client = fake_db
    org_repo._legacy_live_state = {}

    pub_repo = SupaBasePublicRepository.__new__(SupaBasePublicRepository)
    pub_repo.client = fake_db
    return org_repo, pub_repo


# ============================================================================
# Pytest Fixtures & Helpers
# ============================================================================

@pytest.fixture
def env():
    rate_limiter._buckets.clear()
    auth_repo = InMemoryAuthRepo()
    fake_db = FakeSupabaseClient()
    org_repo, pub_repo = _build_real_repos(fake_db)

    # Seed two universities and 6 teams
    uni_auc = str(uuid.uuid4())
    uni_guc = str(uuid.uuid4())
    fake_db.tables["universities"].extend([
        {"id": uni_auc, "name": "AUC", "is_accredited": True},
        {"id": uni_guc, "name": "GUC", "is_accredited": True},
    ])

    teams: Dict[str, str] = {}
    for idx, (name, code, uni) in enumerate([
        ("AUC Eagles", "AUC", uni_auc),
        ("GUC Lions", "GUC", uni_guc),
        ("AUC Falcons", "FAL", uni_auc),
        ("GUC Wolves", "WLV", uni_guc),
        ("Pending United", "PND", uni_auc),
        ("Unenrolled FC", "UNR", uni_guc),
    ]):
        tid = str(uuid.uuid4())
        teams[code] = tid
        fake_db.tables["teams"].append({
            "id": tid,
            "name": name,
            "short_code": code,
            "sport": "Football",
            "color": "#A60E13",
            "university_id": uni,
            "category": "MEN",
            "deleted_at": None,
            "created_at": datetime.now(timezone.utc).isoformat(),
        })

    app.dependency_overrides[get_auth_repo] = lambda: auth_repo
    app.dependency_overrides[get_organizer_repo] = lambda: org_repo
    app.dependency_overrides[get_public_repo] = lambda: pub_repo

    try:
        with TestClient(app) as client:
            yield SimpleNamespace(
                client=client,
                auth_repo=auth_repo,
                db=fake_db,
                org_repo=org_repo,
                pub_repo=pub_repo,
                teams=teams,
            )
    finally:
        app.dependency_overrides.clear()
        rate_limiter._buckets.clear()


def _login_staff(client: TestClient, auth_repo: InMemoryAuthRepo, roles: List[str] = None) -> Dict[str, str]:
    roles = roles or ["ORGANIZER", "ADMIN"]
    email = f"staff-{uuid.uuid4().hex[:8]}@fnctn.eg"
    auth_repo.seed_user(email=email, password="Password123!", roles=roles)
    res = client.post(
        "/api/auth/login",
        json={"email": email, "password": "Password123!", "portal": "staff"},
    )
    assert res.status_code == 200, res.text
    csrf = res.cookies.get("fnctn_csrf") or client.cookies.get("fnctn_csrf")
    return {"X-CSRF-Token": csrf}


def _create_published_tournament(
    client: TestClient,
    headers: Dict[str, str],
    title: str = "Cairo Spring Cup",
    sport: str = "Football",
    is_published: bool = True,
    points_win: int = 3,
    points_draw: int = 1,
    points_loss: int = 0,
) -> str:
    res = client.post(
        "/api/organizer/tournaments",
        headers=headers,
        json={
            "title": title,
            "sport": sport,
            "venue": "New Cairo Stadium",
            "maxTeams": 8,
            "isPublished": is_published,
            "pointsWin": points_win,
            "pointsDraw": points_draw,
            "pointsLoss": points_loss,
        },
    )
    assert res.status_code == 201, res.text
    return res.json()["id"]


def _enroll(db: FakeSupabaseClient, tournament_id: str, team_id: str, approval_status: str = "APPROVED") -> None:
    db.tables["tournament_teams"].append({
        "id": str(uuid.uuid4()),
        "tournament_id": tournament_id,
        "team_id": team_id,
        "approval_status": approval_status,
        "fee_due_egp": 0,
        "enrolled_at": datetime.now(timezone.utc).isoformat(),
    })


# ============================================================================
# 1. Custom Scoring Rules & Automatic Standings Recalculation
# ============================================================================

def test_scoring_rules_update_recalculates_standings_automatically(env):
    headers = _login_staff(env.client, env.auth_repo)
    tid = _create_published_tournament(
        env.client, headers, title="Basketball Open", sport="Basketball",
        points_win=3, points_draw=1, points_loss=0,
    )
    a, b, c = env.teams["AUC"], env.teams["GUC"], env.teams["FAL"]
    for tm in (a, b, c):
        _enroll(env.db, tid, tm, "APPROVED")

    # Create Group A with 3 teams
    g_res = env.client.post(
        f"/api/organizer/tournaments/{tid}/groups",
        headers=headers,
        json={"name": "Group A", "teamIds": [a, b, c]},
    )
    assert g_res.status_code == 201, g_res.text
    gid = g_res.json()["groups"][0]["id"]

    # Create & complete two group matches: A beats B (70-60), B beats C (65-55)
    m1 = env.client.post(
        f"/api/organizer/tournaments/{tid}/matches",
        headers=headers,
        json={"matchType": "group", "groupId": gid, "teamAId": a, "teamBId": b},
    ).json()
    m2 = env.client.post(
        f"/api/organizer/tournaments/{tid}/matches",
        headers=headers,
        json={"matchType": "group", "groupId": gid, "teamAId": b, "teamBId": c},
    ).json()

    r1 = env.client.put(
        f"/api/organizer/matches/{m1['matchId']}",
        headers=headers,
        json={"status": "completed", "scoreA": 70, "scoreB": 60},
    )
    assert r1.status_code == 200, r1.text
    r2 = env.client.put(
        f"/api/organizer/matches/{m2['matchId']}",
        headers=headers,
        json={"status": "completed", "scoreA": 65, "scoreB": 55},
    )
    assert r2.status_code == 200, r2.text

    # Under Football 3/1/0: A (1W=3pts, GD +10), B (1W 1L=3pts, GD 0), C (1L=0pts, GD -10)
    standings_fb = env.client.get(f"/api/organizer/tournaments/{tid}/groups", headers=headers).json()["groups"][0]["standings"]
    by_id = {r["teamId"]: r for r in standings_fb}
    assert by_id[a]["points"] == 3 and by_id[a]["rank"] == 1
    assert by_id[b]["points"] == 3 and by_id[b]["rank"] == 2  # same pts, worse GD
    assert by_id[c]["points"] == 0 and by_id[c]["rank"] == 3

    # Update tournament rules to Basketball (2 win / 0 draw / 1 loss) -> auto recalc
    upd = env.client.put(
        f"/api/organizer/tournaments/{tid}/setup",
        headers=headers,
        json={"pointsWin": 2, "pointsDraw": 0, "pointsLoss": 1},
    )
    assert upd.status_code == 200, upd.text
    assert (upd.json()["pointsWin"], upd.json()["pointsDraw"], upd.json()["pointsLoss"]) == (2, 0, 1)

    # Now B (1W + 1L = 3 pts) leads A (1W = 2 pts) and C (1L = 1 pt)!
    pub_scores = env.client.get(f"/api/public/scores?tournament_id={tid}").json()
    rows = pub_scores["standings"][0]["rows"]
    assert [(r["teamId"], r["points"], r["rank"]) for r in rows] == [
        (b, 3, 1),
        (a, 2, 2),
        (c, 1, 3),
    ]


# ============================================================================
# 2. Group Match Lifecycle (Edit, Revert, Delete) & Tiebreaker Ordering
# ============================================================================

def test_group_standings_recalculate_on_edit_revert_delete_and_tiebreakers(env):
    headers = _login_staff(env.client, env.auth_repo)
    tid = _create_published_tournament(env.client, headers)
    a, b, c = env.teams["AUC"], env.teams["GUC"], env.teams["FAL"]
    for tm in (a, b, c):
        _enroll(env.db, tid, tm, "APPROVED")

    gid = env.client.post(
        f"/api/organizer/tournaments/{tid}/groups",
        headers=headers,
        json={"name": "Group A", "teamIds": [a, b, c]},
    ).json()["groups"][0]["id"]

    m1 = env.client.post(
        f"/api/organizer/tournaments/{tid}/matches",
        headers=headers,
        json={"matchType": "group", "groupId": gid, "teamAId": a, "teamBId": c},
    ).json()
    m2 = env.client.post(
        f"/api/organizer/tournaments/{tid}/matches",
        headers=headers,
        json={"matchType": "group", "groupId": gid, "teamAId": b, "teamBId": c},
    ).json()

    # A beats C 2-1 (GD +1, GF 2); B beats C 3-2 (GD +1, GF 3) -> B ranks #1 on Goals Scored!
    assert env.client.put(f"/api/organizer/matches/{m1['matchId']}", headers=headers, json={"status": "completed", "scoreA": 2, "scoreB": 1}).status_code == 200
    assert env.client.put(f"/api/organizer/matches/{m2['matchId']}", headers=headers, json={"status": "completed", "scoreA": 3, "scoreB": 2}).status_code == 200

    rows = env.client.get(f"/api/organizer/tournaments/{tid}/groups", headers=headers).json()["groups"][0]["standings"]
    assert [r["teamId"] for r in rows] == [b, a, c]

    # Edit m1 score to 5-1 -> A now has GD +4 and jumps to #1
    assert env.client.put(f"/api/organizer/matches/{m1['matchId']}", headers=headers, json={"status": "completed", "scoreA": 5, "scoreB": 1}).status_code == 200
    rows = env.client.get(f"/api/organizer/tournaments/{tid}/groups", headers=headers).json()["groups"][0]["standings"]
    assert rows[0]["teamId"] == a and rows[0]["diff"] == 4

    # Revert m1 back to live -> A drops back to 0 played, 0 pts
    rev = env.client.put(f"/api/organizer/matches/{m1['matchId']}", headers=headers, json={"status": "live", "scoreA": 1, "scoreB": 1})
    assert rev.status_code == 200
    assert rev.json()["updatedMatch"]["status"] == "live"
    by_id = {r["teamId"]: r for r in env.client.get(f"/api/organizer/tournaments/{tid}/groups", headers=headers).json()["groups"][0]["standings"]}
    assert by_id[a]["played"] == 0 and by_id[a]["points"] == 0
    assert by_id[c]["played"] == 1  # only m2 remains completed

    # Delete completed m2 -> everyone back to 0 played
    del_res = env.client.delete(f"/api/organizer/matches/{m2['matchId']}", headers=headers)
    assert del_res.status_code == 200
    rows = env.client.get(f"/api/organizer/tournaments/{tid}/groups", headers=headers).json()["groups"][0]["standings"]
    assert all(r["played"] == 0 and r["points"] == 0 for r in rows)

    # Delete group -> cascades group matches & standings cleanly
    del_g = env.client.delete(f"/api/organizer/tournaments/{tid}/groups/{gid}", headers=headers)
    assert del_g.status_code == 200
    assert len(env.db.tables["matches"]) == 0
    assert len(env.db.tables["group_standings"]) == 0


# ============================================================================
# 3 & 4. Completed Match Validation, Drawn Knockout Tiebreaker,
#        Third Place Advancement & Safe Downstream Revert (409)
# ============================================================================

def test_knockout_validation_penalties_third_place_and_safe_revert(env):
    headers = _login_staff(env.client, env.auth_repo)
    tid = _create_published_tournament(env.client, headers)
    a, b, c, d = env.teams["AUC"], env.teams["GUC"], env.teams["FAL"], env.teams["WLV"]
    for tm in (a, b, c, d):
        _enroll(env.db, tid, tm, "APPROVED")

    # Save 4-team knockout bracket WITH Third Place match
    br = env.client.put(
        f"/api/organizer/tournaments/{tid}/bracket",
        headers=headers,
        json={
            "bracketSize": 4,
            "includeThirdPlace": True,
            "bracketMatches": [
                {"matchNumber": 1, "label": "SF 1", "teamAId": a, "teamBId": b},
                {"matchNumber": 2, "label": "SF 2", "teamAId": c, "teamBId": d},
            ],
        },
    )
    assert br.status_code == 200, br.text
    assert br.json()["includeThirdPlace"] is True

    fx = env.client.get(f"/api/organizer/tournaments/{tid}/fixtures", headers=headers).json()
    sf1 = fx["rounds"][0]["matches"][0]
    sf2 = fx["rounds"][0]["matches"][1]
    final_m = fx["rounds"][1]["matches"][0]
    third_m = fx["thirdPlaceMatch"]
    assert third_m is not None and third_m["isThirdPlace"] is True

    # Missing scores on COMPLETED -> 400
    bad_missing = env.client.put(
        f"/api/organizer/matches/{sf1['matchId']}",
        headers=headers,
        json={"status": "completed"},
    )
    assert bad_missing.status_code == 400

    # Negative score -> 422
    bad_neg = env.client.put(
        f"/api/organizer/matches/{sf1['matchId']}",
        headers=headers,
        json={"status": "completed", "scoreA": -1, "scoreB": 0},
    )
    assert bad_neg.status_code == 422

    # Drawn knockout match WITHOUT winnerSlot/winnerTeamId -> 400
    bad_draw = env.client.put(
        f"/api/organizer/matches/{sf1['matchId']}",
        headers=headers,
        json={"status": "completed", "scoreA": 1, "scoreB": 1},
    )
    assert bad_draw.status_code == 400

    # Drawn knockout match WITH winnerSlot + penalties + note -> 200 & advances winner + loser
    ok_pen = env.client.put(
        f"/api/organizer/matches/{sf1['matchId']}",
        headers=headers,
        json={
            "status": "completed",
            "scoreA": 1,
            "scoreB": 1,
            "winnerSlot": "teamB",
            "penaltyScoreA": 3,
            "penaltyScoreB": 4,
            "note": "Penalties 4–3",
        },
    )
    assert ok_pen.status_code == 200, ok_pen.text
    fx = ok_pen.json()
    assert fx["rounds"][1]["matches"][0]["teamA"]["id"] == b  # winner B -> Final teamA
    assert fx["thirdPlaceMatch"]["teamA"]["id"] == a          # loser A -> Third Place teamA

    # Complete SF2 normally: C beats D 2-0 -> C -> Final teamB, D -> Third Place teamB
    ok_sf2 = env.client.put(
        f"/api/organizer/matches/{sf2['matchId']}",
        headers=headers,
        json={"status": "completed", "scoreA": 2, "scoreB": 0},
    )
    assert ok_sf2.status_code == 200, ok_sf2.text
    fx = ok_sf2.json()
    assert fx["rounds"][1]["matches"][0]["teamB"]["id"] == c
    assert fx["thirdPlaceMatch"]["teamB"]["id"] == d

    # Complete Final (B beats C 3-1) -> B is champion
    ok_final = env.client.put(
        f"/api/organizer/matches/{final_m['matchId']}",
        headers=headers,
        json={"status": "completed", "scoreA": 3, "scoreB": 1},
    )
    assert ok_final.status_code == 200
    assert ok_final.json()["champion"]["id"] == b

    # Attempting to revert SF1 while Final is COMPLETED -> 409 Conflict!
    blocked_rev = env.client.put(
        f"/api/organizer/matches/{sf1['matchId']}",
        headers=headers,
        json={"status": "live", "scoreA": 1, "scoreB": 1},
    )
    assert blocked_rev.status_code == 409

    # Attempting to delete SF1 while Final is COMPLETED -> 409 Conflict!
    blocked_del = env.client.delete(
        f"/api/organizer/matches/{sf1['matchId']}",
        headers=headers,
    )
    assert blocked_del.status_code == 409

    # Revert Final first -> then revert SF1 succeeds and clears BOTH Final teamA and Third Place teamA
    assert env.client.put(
        f"/api/organizer/matches/{final_m['matchId']}",
        headers=headers,
        json={"status": "scheduled", "scoreA": 0, "scoreB": 0},
    ).status_code == 200

    unblocked_rev = env.client.put(
        f"/api/organizer/matches/{sf1['matchId']}",
        headers=headers,
        json={"status": "scheduled", "scoreA": 0, "scoreB": 0},
    )
    assert unblocked_rev.status_code == 200, unblocked_rev.text
    fx_after = unblocked_rev.json()
    assert fx_after["rounds"][1]["matches"][0]["teamA"] is None
    assert fx_after["thirdPlaceMatch"]["teamA"] is None
    assert fx_after["champion"] is None


# ============================================================================
# 5. Strict APPROVED Enrolled Teams Only & Single-Group / Unenroll Conflicts
# ============================================================================

def test_approved_enrolled_only_single_group_and_unenroll_protections(env):
    headers = _login_staff(env.client, env.auth_repo)
    tid = _create_published_tournament(env.client, headers)
    a, b, c = env.teams["AUC"], env.teams["GUC"], env.teams["FAL"]
    pending_t = env.teams["PND"]
    unenrolled_t = env.teams["UNR"]

    _enroll(env.db, tid, a, "APPROVED")
    _enroll(env.db, tid, b, "APPROVED")
    _enroll(env.db, tid, c, "APPROVED")
    _enroll(env.db, tid, pending_t, "PENDING")

    # Pending & unenrolled teams rejected in group creation (400)
    assert env.client.post(f"/api/organizer/tournaments/{tid}/groups", headers=headers, json={"name": "Group X", "teamIds": [pending_t]}).status_code == 400
    assert env.client.post(f"/api/organizer/tournaments/{tid}/groups", headers=headers, json={"name": "Group X", "teamIds": [unenrolled_t]}).status_code == 400

    # Pending & unenrolled teams rejected in bracket & match creation (400)
    assert env.client.put(
        f"/api/organizer/tournaments/{tid}/bracket",
        headers=headers,
        json={"bracketSize": 4, "bracketMatches": [{"matchNumber": 1, "label": "SF 1", "teamAId": pending_t, "teamBId": a}]},
    ).status_code == 400
    assert env.client.post(
        f"/api/organizer/tournaments/{tid}/matches",
        headers=headers,
        json={"matchType": "knockout", "teamAId": unenrolled_t, "teamBId": a},
    ).status_code == 400

    # Create Group A with [a, b, c]
    ga = env.client.post(
        f"/api/organizer/tournaments/{tid}/groups",
        headers=headers,
        json={"name": "Group A", "teamIds": [a, b, c]},
    )
    assert ga.status_code == 201
    gid_a = ga.json()["groups"][0]["id"]

    # Assigning team `a` (already in Group A) to Group B -> 409 Conflict
    gb_conflict = env.client.post(
        f"/api/organizer/tournaments/{tid}/groups",
        headers=headers,
        json={"name": "Group B", "teamIds": [a]},
    )
    assert gb_conflict.status_code == 409

    # Complete a match between a and b in Group A
    m = env.client.post(
        f"/api/organizer/tournaments/{tid}/matches",
        headers=headers,
        json={"matchType": "group", "groupId": gid_a, "teamAId": a, "teamBId": b},
    ).json()
    assert env.client.put(
        f"/api/organizer/matches/{m['matchId']}",
        headers=headers,
        json={"status": "completed", "scoreA": 2, "scoreB": 0},
    ).status_code == 200

    # Removing `a` from Group A -> 409 Conflict (has completed match)
    rm_grp = env.client.put(
        f"/api/organizer/tournaments/{tid}/groups/{gid_a}",
        headers=headers,
        json={"teamIds": [b, c]},
    )
    assert rm_grp.status_code == 409

    # Unenrolling `a` from tournament -> 409 Conflict (has completed match)
    unenroll_blocked = env.client.delete(
        f"/api/organizer/tournaments/{tid}/enrollments/{a}",
        headers=headers,
    )
    assert unenroll_blocked.status_code == 409

    # Unenrolling `c` (0 completed matches) -> 200 OK, removed from Group A standings cleanly
    unenroll_ok = env.client.delete(
        f"/api/organizer/tournaments/{tid}/enrollments/{c}",
        headers=headers,
    )
    assert unenroll_ok.status_code == 200
    g_after = env.client.get(f"/api/organizer/tournaments/{tid}/groups", headers=headers).json()["groups"][0]
    assert c not in g_after["teamIds"]
    assert all(r["teamId"] != c for r in g_after["standings"])


# ============================================================================
# 6. Zero Write Side-Effects on GET /schedule & GET /fixtures
# ============================================================================

def test_get_schedule_and_fixtures_have_no_write_side_effects(env):
    headers = _login_staff(env.client, env.auth_repo)
    tid = _create_published_tournament(env.client, headers, title="Group-Only League")

    sched = env.client.get(f"/api/organizer/tournaments/{tid}/schedule", headers=headers)
    assert sched.status_code == 200
    assert sched.json()["matches"] == []
    assert len(env.db.tables["matches"]) == 0

    fx = env.client.get(f"/api/organizer/tournaments/{tid}/fixtures", headers=headers)
    assert fx.status_code == 200
    assert fx.json()["rounds"] == []
    assert fx.json()["thirdPlaceMatch"] is None
    assert len(env.db.tables["matches"]) == 0


# ============================================================================
# 7. Public Match Center (`GET /api/public/scores`) & Legacy Schedule Fix
# ============================================================================

def test_public_scores_filtering_cancelled_exclusion_and_draft_isolation(env):
    headers = _login_staff(env.client, env.auth_repo)
    pub_tid = _create_published_tournament(env.client, headers, title="Published Cup", is_published=True)
    draft_tid = _create_published_tournament(env.client, headers, title="Secret Draft Cup", is_published=False)
    del_tid = _create_published_tournament(env.client, headers, title="Deleted Cup", is_published=True)

    a, b, c, d = env.teams["AUC"], env.teams["GUC"], env.teams["FAL"], env.teams["WLV"]
    for tm in (a, b, c, d):
        _enroll(env.db, pub_tid, tm, "APPROVED")
        _enroll(env.db, draft_tid, tm, "APPROVED")

    # Soft-delete del_tid
    assert env.client.delete(f"/api/organizer/tournaments/{del_tid}", headers=headers).status_code == 200

    # Create a group & 4 matches in pub_tid: ongoing (LIVE), upcoming (SCHEDULED), past (COMPLETED), cancelled (CANCELLED)
    gid = env.client.post(
        f"/api/organizer/tournaments/{pub_tid}/groups",
        headers=headers,
        json={"name": "Group A", "teamIds": [a, b, c, d]},
    ).json()["groups"][0]["id"]

    m_live = env.client.post(f"/api/organizer/tournaments/{pub_tid}/matches", headers=headers, json={"matchType": "group", "groupId": gid, "teamAId": a, "teamBId": b}).json()
    m_up = env.client.post(f"/api/organizer/tournaments/{pub_tid}/matches", headers=headers, json={"matchType": "group", "groupId": gid, "teamAId": c, "teamBId": d}).json()
    m_past = env.client.post(f"/api/organizer/tournaments/{pub_tid}/matches", headers=headers, json={"matchType": "group", "groupId": gid, "teamAId": a, "teamBId": c}).json()
    m_canc = env.client.post(f"/api/organizer/tournaments/{pub_tid}/matches", headers=headers, json={"matchType": "group", "groupId": gid, "teamAId": b, "teamBId": d}).json()

    assert env.client.put(f"/api/organizer/matches/{m_live['matchId']}", headers=headers, json={"status": "live", "scoreA": 1, "scoreB": 0, "note": "HT"}).status_code == 200
    assert env.client.put(f"/api/organizer/matches/{m_past['matchId']}", headers=headers, json={"status": "completed", "scoreA": 4, "scoreB": 2}).status_code == 200
    assert env.client.put(f"/api/organizer/matches/{m_canc['matchId']}", headers=headers, json={"status": "cancelled"}).status_code == 200

    # Draft & deleted & invalid UUIDs return 404 on /api/public/scores
    assert env.client.get(f"/api/public/scores?tournament_id={draft_tid}").status_code == 404
    assert env.client.get(f"/api/public/scores?tournament_id={del_tid}").status_code == 404
    assert env.client.get("/api/public/scores?tournament_id=not-a-uuid").status_code == 404

    # All-tournaments mode shows ONLY pub_tid and excludes CANCELLED match
    all_res = env.client.get("/api/public/scores").json()
    assert [t["id"] for t in all_res["tournaments"]] == [pub_tid]
    assert all_res["tournaments"][0]["hasGroups"] is True
    assert all_res["tournaments"][0]["hasKnockout"] is False
    assert all_res["selectedTournament"] is None
    assert all_res["hasOngoingMatches"] is True
    returned_ids = {m["matchId"] for m in all_res["matches"]}
    assert returned_ids == {m_live["matchId"], m_up["matchId"], m_past["matchId"]}
    assert m_canc["matchId"] not in returned_ids

    # Staff Studio STILL sees CANCELLED match
    studio_matches = env.client.get(f"/api/organizer/tournaments/{pub_tid}/matches", headers=headers).json()["matches"]
    assert m_canc["matchId"] in {m["matchId"] for m in studio_matches}

    # Status query filters work cleanly
    ongoing = env.client.get("/api/public/scores?status=ongoing").json()
    assert [m["matchId"] for m in ongoing["matches"]] == [m_live["matchId"]]
    assert ongoing["matches"][0]["note"] == "HT"
    assert ongoing["matches"][0]["scoreA"] == 1

    upcoming = env.client.get("/api/public/scores?status=upcoming").json()
    assert [m["matchId"] for m in upcoming["matches"]] == [m_up["matchId"]]

    past = env.client.get(f"/api/public/scores?tournament_id={pub_tid}&status=past").json()
    assert [m["matchId"] for m in past["matches"]] == [m_past["matchId"]]
    assert len(past["standings"]) == 1 and past["standings"][0]["rows"][0]["teamId"] == a
    assert past["bracket"] is None

    # Regression check: GET /api/public/tournaments/{id}/schedule reads score_team_a / score_team_b
    legacy_sched = env.client.get(f"/api/public/tournaments/{pub_tid}/schedule")
    assert legacy_sched.status_code == 200, legacy_sched.text
    all_legacy = [m for r in legacy_sched.json()["rounds"] for m in r["matches"]]
    past_legacy = next(m for m in all_legacy if m["matchId"] == m_past["matchId"])
    assert (past_legacy["scoreA"], past_legacy["scoreB"]) == (4, 2)
    assert all(m["matchId"] != m_canc["matchId"] for m in all_legacy)


# ============================================================================
# 8. Portal-Scoped RBAC & CSRF Protection on New Organizer Endpoints
# ============================================================================

def test_new_group_and_match_routes_enforce_portal_rbac_and_csrf(env):
    # Create a dual-role user logged into the ATHLETE portal -> must get 403 PORTAL_MISMATCH
    email = "dual-role@fnctn.eg"
    env.auth_repo.seed_user(email=email, password="Password123!", roles=["ATHLETE", "ORGANIZER"])
    login = env.client.post(
        "/api/auth/login",
        json={"email": email, "password": "Password123!", "portal": "athlete"},
    )
    assert login.status_code == 200
    csrf = login.cookies.get("fnctn_csrf") or env.client.cookies.get("fnctn_csrf")
    fake_tid = str(uuid.uuid4())

    r_get = env.client.get(f"/api/organizer/tournaments/{fake_tid}/groups")
    assert r_get.status_code == 403
    assert r_get.json()["code"] == "PORTAL_MISMATCH"
    assert r_get.json()["activePortal"] == "athlete"
    assert r_get.json()["requiredPortal"] == "staff"

    r_post = env.client.post(
        f"/api/organizer/tournaments/{fake_tid}/matches",
        headers={"X-CSRF-Token": csrf},
        json={"matchType": "knockout"},
    )
    assert r_post.status_code == 403
    assert r_post.json()["code"] == "PORTAL_MISMATCH"

    # Now sign in to STAFF portal, but omit CSRF header on POST -> 403
    staff_login = env.client.post(
        "/api/auth/login",
        json={"email": email, "password": "Password123!", "portal": "staff"},
    )
    assert staff_login.status_code == 200
    r_no_csrf = env.client.post(
        f"/api/organizer/tournaments/{fake_tid}/groups",
        json={"name": "Group A", "teamIds": []},
    )
    assert r_no_csrf.status_code == 403
