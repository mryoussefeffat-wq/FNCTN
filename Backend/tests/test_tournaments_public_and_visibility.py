"""Automated test suite for Tournament Website Visibility (`is_published`),
Featured Hero Selection (`is_featured`), Public Endpoints, and Organizer Studio alignment.
"""

from datetime import datetime, timezone
import os
import sys
from typing import Any, Dict, List, Optional
import uuid

import pytest
from fastapi import HTTPException, status as http_status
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
    _clean_optional_str,
    infer_bracket_size,
    is_valid_uuid,
    parse_iso_datetime,
)
from Public.Repositories.Implementations.SupaBase.supaBase_publicRepository import (
    _map_public_status,
)
from tests.test_auth_and_rbac import InMemoryAuthRepo


# ============================================================================
# Shared In-Memory Tournament Store Mirroring Exact PostgreSQL Constraints
# ============================================================================

class InMemoryTournamentStore:
    """Backs both Organizer and Public fake repos so mutations flow end-to-end
    and enforces the same SQL constraints & RPC invariants as migration 003.
    """

    def __init__(self) -> None:
        self.tournaments: Dict[str, Dict[str, Any]] = {}
        self.sponsors: Dict[str, List[Dict[str, Any]]] = {}
        self.fan_services: Dict[str, List[Dict[str, Any]]] = {}
        self.tickets: Dict[str, List[Dict[str, Any]]] = {}
        self.enrolled_universities: Dict[str, List[str]] = {}
        self.mailing_list: Dict[str, Dict[str, Any]] = {}

    def _assert_db_invariants(self) -> None:
        featured_active = [
            tid
            for tid, row in self.tournaments.items()
            if row["deleted_at"] is None and row["is_featured"]
        ]
        # Mirror uq_tournaments_single_featured
        assert len(featured_active) <= 1, f"Multiple active featured tournaments: {featured_active}"
        # Mirror chk_tournaments_featured_requires_published
        for tid, row in self.tournaments.items():
            assert not (row["is_featured"] and not row["is_published"]), (
                f"Constraint violation on {tid}: is_featured=True while is_published=False"
            )

    def create(self, organizer_id: str, payload: Dict[str, Any]) -> Dict[str, Any]:
        tid = str(uuid.uuid4())
        max_t = payload.get("maxTeams", 8)
        b_size = infer_bracket_size(max_t, payload.get("bracketSize"))
        status_upper = (payload.get("status") or "upcoming").upper()
        row = {
            "id": tid,
            "title": payload["title"].strip(),
            "sport": payload["sport"],
            "league": payload.get("universityLeague") or "",
            "status": status_upper if status_upper in ("UPCOMING", "LIVE", "COMPLETED") else "UPCOMING",
            "start_date": parse_iso_datetime(payload.get("startDate")),
            "end_date": parse_iso_datetime(payload.get("endDate")),
            "venue_name": payload.get("venue") or "",
            "pitch_name": payload.get("pitchName") or "",
            "city": _clean_optional_str(payload.get("city")),
            "cover_image_url": _clean_optional_str(payload.get("coverImageUrl")),
            "is_published": bool(payload.get("isPublished", False)),
            "is_featured": False,
            "rules_summary": payload.get("rulesSummary") or "",
            "payment_instructions": payload.get("paymentInstructions") or "",
            "bracket_size": b_size,
            "max_teams": max_t,
            "entry_fee_egp": payload.get("entryFeeEgp", 0),
            "prize_pool_egp": payload.get("prizePoolEgp"),
            "show_prize_pool": bool(payload.get("showPrizePool", False)),
            "show_fan_tickets": bool(payload.get("showFanTickets", False)),
            "show_ticket_capacity": bool(payload.get("showTicketCapacity", False)),
            "fan_ticket_modalities": _clean_optional_str(payload.get("fanTicketModalities")),
            "organizer_id": organizer_id,
            "deleted_at": None,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        self.tournaments[tid] = row
        self.fan_services[tid] = [
            {
                "id": str(uuid.uuid4()),
                "icon": fs.get("icon") or "",
                "label": fs["label"].strip(),
                "enabled": True,
            }
            for fs in (payload.get("fanServices") or [])
            if fs.get("label") and fs["label"].strip()
        ]
        self.sponsors[tid] = [
            {
                "id": str(uuid.uuid4()),
                "name": sp["name"].strip(),
                "badge": _clean_optional_str(sp.get("badge")),
                "tier": sp.get("tier") or "Official Partner",
                "logoUrl": sp.get("logoUrl") or "",
                "tagline": _clean_optional_str(sp.get("tagline")) or _clean_optional_str(sp.get("description")),
                "description": _clean_optional_str(sp.get("description")) or _clean_optional_str(sp.get("tagline")),
            }
            for sp in (payload.get("sponsors") or [])
            if sp.get("name") and sp["name"].strip()
        ]
        self.enrolled_universities[tid] = []
        _, _, validated_inserts = SupaBaseOrganizerRepository._validate_ticket_sync(
            None, [], payload.get("fanTickets") or []  # type: ignore[arg-type]
        )
        self.tickets[tid] = [
            {"id": str(uuid.uuid4()), "tournament_id": tid, **tk}
            for tk in validated_inserts
        ]
        self._assert_db_invariants()
        return row

    def rpc_set_visibility(self, tournament_id: str, is_published: bool) -> Dict[str, Any]:
        row = self.tournaments.get(tournament_id)
        if not row or row["deleted_at"] is not None:
            return {"status": "not_found"}
        row["is_published"] = bool(is_published)
        if not is_published:
            row["is_featured"] = False
        self._assert_db_invariants()
        return {
            "status": "ok",
            "tournament_id": tournament_id,
            "is_published": row["is_published"],
            "is_featured": row["is_featured"],
        }

    def rpc_set_featured(self, tournament_id: Optional[str]) -> Dict[str, Any]:
        if tournament_id is None:
            for r in self.tournaments.values():
                if r["deleted_at"] is None and r["is_featured"]:
                    r["is_featured"] = False
            self._assert_db_invariants()
            return {"status": "cleared", "tournament_id": None}

        row = self.tournaments.get(tournament_id)
        if not row or row["deleted_at"] is not None:
            return {"status": "not_found"}
        if not row["is_published"]:
            return {"status": "not_published"}
        if row["is_featured"]:
            return {"status": "ok", "tournament_id": tournament_id}

        # Clear any previously featured row BEFORE featuring the target
        for tid, other in self.tournaments.items():
            if tid != tournament_id and other["deleted_at"] is None and other["is_featured"]:
                other["is_featured"] = False
        row["is_featured"] = True
        self._assert_db_invariants()
        return {"status": "ok", "tournament_id": tournament_id}


class InMemoryOrganizerRepo:
    def __init__(self, store: InMemoryTournamentStore) -> None:
        self.store = store

    def _get_active(self, tournament_id: str) -> Dict[str, Any]:
        if not is_valid_uuid(tournament_id):
            raise HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail="Tournament not found")
        row = self.store.tournaments.get(tournament_id)
        if not row or row["deleted_at"] is not None:
            raise HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail="Tournament not found")
        return row

    def _sorted_tickets_dto(self, tournament_id: str) -> List[Dict[str, Any]]:
        rows = sorted(
            self.store.tickets.get(tournament_id, []),
            key=lambda r: (int(r.get("sort_order") or 0), str(r["id"])),
        )
        return [
            SupaBaseOrganizerRepository._map_ticket_row(None, r)  # type: ignore[arg-type]
            for r in rows
        ]

    def get_dashboard(self, organizer_id: str) -> Dict[str, Any]:
        tournaments = []
        for row in self.store.tournaments.values():
            if row["deleted_at"] is not None:
                continue
            tid = row["id"]
            tournaments.append({
                "id": tid,
                "title": row["title"],
                "sport": row["sport"],
                "universityLeague": row["league"],
                "status": row["status"].lower(),
                "startDate": row["start_date"],
                "endDate": row["end_date"],
                "venue": row["venue_name"],
                "pitchName": row["pitch_name"],
                "city": row["city"],
                "coverImageUrl": row["cover_image_url"],
                "isPublished": row["is_published"],
                "isFeatured": row["is_featured"],
                "enrolledTeamsCount": len(self.store.enrolled_universities.get(tid, [])),
                "maxTeams": row["max_teams"],
                "entryFeeEgp": row["entry_fee_egp"],
                "prizePoolEgp": row["prize_pool_egp"],
                "showPrizePool": row["show_prize_pool"],
                "showFanTickets": row["show_fan_tickets"],
                "showTicketCapacity": row["show_ticket_capacity"],
                "fanTicketModalities": row["fan_ticket_modalities"],
                "fanTickets": self._sorted_tickets_dto(tid),
                "collectedFeesEgp": 0,
                "totalExpectedFeesEgp": row["max_teams"] * row["entry_fee_egp"],
                "pendingVerificationsCount": 0,
                "fanServices": self.store.fan_services.get(tid, []),
            })
        return {
            "organizerCommittee": "FNCTN Committee Pitch Tools",
            "distinctUniversitiesCount": 0,
            "pendingIdCount": 0,
            "pendingFeeCount": 0,
            "tournaments": tournaments,
        }

    def list_tournaments(self) -> List[Dict[str, Any]]:
        return [
            {
                "id": row["id"],
                "title": row["title"],
                "sport": row["sport"],
                "status": row["status"].lower(),
                "isPublished": row["is_published"],
                "isFeatured": row["is_featured"],
                "enrolledTeamsCount": len(self.store.enrolled_universities.get(row["id"], [])),
                "maxTeams": row["max_teams"],
                "bracketSize": row["bracket_size"],
            }
            for row in self.store.tournaments.values()
            if row["deleted_at"] is None
        ]

    def create_tournament(self, organizer_id: str, payload: Dict[str, Any]) -> Dict[str, Any]:
        row = self.store.create(organizer_id, payload)
        return self.get_tournament_setup(row["id"])

    def get_tournament_setup(self, tournament_id: str) -> Dict[str, Any]:
        row = self._get_active(tournament_id)
        return {
            "id": row["id"],
            "title": row["title"],
            "sport": row["sport"],
            "universityLeague": row["league"],
            "status": row["status"].lower(),
            "startDate": row["start_date"],
            "endDate": row["end_date"],
            "venue": row["venue_name"],
            "pitchName": row["pitch_name"],
            "city": row["city"],
            "coverImageUrl": row["cover_image_url"],
            "isPublished": row["is_published"],
            "isFeatured": row["is_featured"],
            "maxTeams": row["max_teams"],
            "enrolledTeamsCount": len(self.store.enrolled_universities.get(tournament_id, [])),
            "entryFeeEgp": row["entry_fee_egp"],
            "prizePoolEgp": row["prize_pool_egp"],
            "showPrizePool": row["show_prize_pool"],
            "showFanTickets": row["show_fan_tickets"],
            "showTicketCapacity": row["show_ticket_capacity"],
            "fanTicketModalities": row["fan_ticket_modalities"],
            "fanTickets": self._sorted_tickets_dto(tournament_id),
            "paymentInstructions": row["payment_instructions"],
            "bracketSize": row["bracket_size"],
            "rules": {"summary": row["rules_summary"]},
            "sponsors": self.store.sponsors.get(tournament_id, []),
            "fanServices": self.store.fan_services.get(tournament_id, []),
        }

    def update_tournament_setup(self, tournament_id: str, updates: Dict[str, Any]) -> Dict[str, Any]:
        row = self._get_active(tournament_id)
        if "title" in updates and updates["title"] is not None:
            row["title"] = updates["title"].strip()
        if "sport" in updates and updates["sport"] is not None:
            row["sport"] = updates["sport"]
        if "universityLeague" in updates and updates["universityLeague"] is not None:
            row["league"] = updates["universityLeague"]
        if "status" in updates and updates["status"] is not None:
            row["status"] = updates["status"].upper()
        if "startDate" in updates:
            row["start_date"] = parse_iso_datetime(updates["startDate"])
        if "endDate" in updates:
            row["end_date"] = parse_iso_datetime(updates["endDate"])
        if "city" in updates:
            row["city"] = _clean_optional_str(updates["city"])
        if "coverImageUrl" in updates:
            row["cover_image_url"] = _clean_optional_str(updates["coverImageUrl"])
        if "venue" in updates and updates["venue"] is not None:
            row["venue_name"] = updates["venue"]
        if "pitchName" in updates and updates["pitchName"] is not None:
            row["pitch_name"] = updates["pitchName"]
        if "rulesSummary" in updates and updates["rulesSummary"] is not None:
            row["rules_summary"] = updates["rulesSummary"]
        elif isinstance(updates.get("rules"), dict) and "summary" in updates["rules"]:
            row["rules_summary"] = updates["rules"]["summary"]

        if "prizePoolEgp" in updates or "showPrizePool" in updates:
            effective_prize = (
                updates["prizePoolEgp"] if "prizePoolEgp" in updates else row["prize_pool_egp"]
            )
            effective_show = (
                bool(updates["showPrizePool"])
                if ("showPrizePool" in updates and updates["showPrizePool"] is not None)
                else bool(row["show_prize_pool"])
            )
            if effective_show and (effective_prize is None or int(effective_prize) <= 0):
                raise HTTPException(
                    status_code=http_status.HTTP_400_BAD_REQUEST,
                    detail="Enter a positive prize pool amount (EGP) before enabling prize visibility on the website.",
                )
            if "prizePoolEgp" in updates:
                row["prize_pool_egp"] = (
                    int(effective_prize) if effective_prize is not None else None
                )
            if "showPrizePool" in updates and updates["showPrizePool"] is not None:
                row["show_prize_pool"] = effective_show

        if "showTicketCapacity" in updates and updates["showTicketCapacity"] is not None:
            row["show_ticket_capacity"] = bool(updates["showTicketCapacity"])

        if (
            "fanTickets" in updates
            or "showFanTickets" in updates
            or "fanTicketModalities" in updates
        ):
            existing_tk = self.store.tickets.get(tournament_id, [])
            sync_plan = None
            if "fanTickets" in updates and updates["fanTickets"] is not None:
                sync_plan = SupaBaseOrganizerRepository._validate_ticket_sync(
                    None, existing_tk, updates["fanTickets"]  # type: ignore[arg-type]
                )
                effective_tiers_count = len(sync_plan[1]) + len(sync_plan[2])
            else:
                effective_tiers_count = len(existing_tk)

            effective_show_tk = (
                bool(updates["showFanTickets"])
                if ("showFanTickets" in updates and updates["showFanTickets"] is not None)
                else bool(row["show_fan_tickets"])
            )
            effective_mod = (
                _clean_optional_str(updates["fanTicketModalities"])
                if "fanTicketModalities" in updates
                else row["fan_ticket_modalities"]
            )
            if effective_show_tk and effective_tiers_count == 0 and not effective_mod:
                raise HTTPException(
                    status_code=http_status.HTTP_400_BAD_REQUEST,
                    detail="Add at least one fan ticket tier or entry modality details before showing fan tickets on the website.",
                )

            if "showFanTickets" in updates and updates["showFanTickets"] is not None:
                row["show_fan_tickets"] = effective_show_tk
            if "fanTicketModalities" in updates:
                row["fan_ticket_modalities"] = effective_mod

            if sync_plan is not None:
                removable_ids, updates_list, inserts_list = sync_plan
                rem_set = set(removable_ids)
                kept = [r for r in existing_tk if str(r["id"]) not in rem_set]
                upd_map = dict(updates_list)
                for r in kept:
                    if str(r["id"]) in upd_map:
                        r.update(upd_map[str(r["id"])])
                for ins in inserts_list:
                    kept.append({"id": str(uuid.uuid4()), "tournament_id": tournament_id, **ins})
                self.store.tickets[tournament_id] = kept

        # Route visibility through atomic RPC (mirrors SupaBaseOrganizerRepository)
        if "isPublished" in updates and updates["isPublished"] is not None:
            self.set_tournament_visibility(tournament_id, bool(updates["isPublished"]))

        self.store._assert_db_invariants()
        return self.get_tournament_setup(tournament_id)

    def delete_tournament(self, tournament_id: str) -> bool:
        row = self._get_active(tournament_id)
        row["deleted_at"] = datetime.now(timezone.utc).isoformat()
        row["is_published"] = False
        row["is_featured"] = False
        self.store._assert_db_invariants()
        return True

    def set_tournament_visibility(self, tournament_id: str, is_published: bool) -> Dict[str, Any]:
        if not is_valid_uuid(tournament_id):
            raise HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail="Tournament not found")
        data = self.store.rpc_set_visibility(tournament_id, is_published)
        if data["status"] == "not_found":
            raise HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail="Tournament not found")
        return {
            "tournamentId": data["tournament_id"],
            "isPublished": data["is_published"],
            "isFeatured": data["is_featured"],
        }

    def set_featured_tournament(self, tournament_id: Optional[str]) -> Dict[str, Any]:
        if tournament_id is not None and not is_valid_uuid(tournament_id):
            raise HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail="Tournament not found")
        data = self.store.rpc_set_featured(tournament_id)
        if data["status"] == "not_found":
            raise HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail="Tournament not found")
        if data["status"] == "not_published":
            raise HTTPException(
                status_code=http_status.HTTP_400_BAD_REQUEST,
                detail="Publish the tournament before featuring it on the website.",
            )
        if data["status"] == "cleared":
            return {"tournamentId": None, "isFeatured": False}
        return {"tournamentId": data["tournament_id"], "isFeatured": True}


class InMemoryPublicRepo:
    def __init__(self, store: InMemoryTournamentStore) -> None:
        self.store = store

    def _to_public_dto(self, row: Dict[str, Any]) -> Dict[str, Any]:
        tid = row["id"]
        sponsors = [
            {
                "name": s["name"],
                "badge": s.get("badge") or s["name"][:10].upper(),
                "tier": s.get("tier"),
                "tagline": s.get("tagline"),
                "description": s.get("description"),
                "logoUrl": _clean_optional_str(s.get("logoUrl")),
            }
            for s in self.store.sponsors.get(tid, [])
        ]
        services = [
            {"icon": fs.get("icon") or "", "label": fs["label"]}
            for fs in self.store.fan_services.get(tid, [])
            if fs.get("enabled", True)
        ]
        unis = sorted(set(self.store.enrolled_universities.get(tid, [])))
        raw_prize = row.get("prize_pool_egp")
        show_prize = bool(row.get("show_prize_pool", False))
        public_prize = (
            int(raw_prize) if show_prize and raw_prize is not None and int(raw_prize) > 0 else None
        )
        show_tickets = bool(row.get("show_fan_tickets", False))
        show_cap = bool(row.get("show_ticket_capacity", False))
        public_tickets: List[Dict[str, Any]] = []
        if show_tickets:
            sorted_tk = sorted(
                self.store.tickets.get(tid, []),
                key=lambda r: (int(r.get("sort_order") or 0), str(r["id"])),
            )
            for tk in sorted_tk:
                raw_cap = tk.get("total_capacity")
                cap = int(raw_cap) if (show_cap and raw_cap is not None) else None
                sold = int(tk.get("sold_count") or 0)
                public_tickets.append({
                    "id": str(tk["id"]),
                    "tier": tk["tier"],
                    "priceEgp": int(tk.get("price_egp") or 0),
                    "description": _clean_optional_str(tk.get("description")),
                    "totalCapacity": cap,
                    "remainingCapacity": max(0, cap - sold) if cap is not None else None,
                    "status": tk.get("status") or "AVAILABLE",
                    "sortOrder": int(tk.get("sort_order") or 0),
                })

        return {
            "id": tid,
            "title": row["title"],
            "sport": row["sport"],
            "universityLeague": _clean_optional_str(row["league"]),
            "statusCategory": _map_public_status(row["status"]),
            "isFeatured": bool(row["is_featured"]),
            "startDate": row["start_date"],
            "endDate": row["end_date"],
            "venue": _clean_optional_str(row["venue_name"]),
            "pitchName": _clean_optional_str(row["pitch_name"]),
            "city": row["city"],
            "coverImageUrl": row["cover_image_url"],
            "maxTeams": row["max_teams"],
            "enrolledTeamsCount": len(self.store.enrolled_universities.get(tid, [])),
            "teamsCount": row["max_teams"],
            "prizePoolEgp": public_prize,
            "rulesSummary": _clean_optional_str(row["rules_summary"]),
            "sponsor": sponsors[0] if sponsors else None,
            "sponsors": sponsors,
            "participatingUniversities": unis,
            "fanServices": services,
            "fanTickets": public_tickets,
            "fanTicketModalities": row.get("fan_ticket_modalities") if show_tickets else None,
        }

    def get_featured_tournaments(self) -> List[Dict[str, Any]]:
        rows = [
            row
            for row in self.store.tournaments.values()
            if row["is_published"] and row["deleted_at"] is None
        ]
        return [self._to_public_dto(r) for r in rows]

    def get_published_tournament_by_id(self, tournament_id: str) -> Optional[Dict[str, Any]]:
        if not is_valid_uuid(tournament_id):
            return None
        row = self.store.tournaments.get(tournament_id)
        if not row or not row["is_published"] or row["deleted_at"] is not None:
            return None
        return self._to_public_dto(row)

    def get_published_tournament_schedule(self, tournament_id: str) -> Optional[Dict[str, Any]]:
        if not is_valid_uuid(tournament_id):
            return None
        row = self.store.tournaments.get(tournament_id)
        if not row or not row["is_published"] or row["deleted_at"] is not None:
            return None
        return {
            "tournamentId": row["id"],
            "tournamentTitle": row["title"],
            "sport": row["sport"],
            "statusCategory": _map_public_status(row["status"]),
            "venue": _clean_optional_str(row["venue_name"]),
            "startDate": row["start_date"],
            "endDate": row["end_date"],
            "champion": None,
            "rounds": [],
        }

    def subscribe_mailing_list(
        self, email: str, source: str = "operations_desk"
    ) -> Dict[str, Any]:
        clean_email = email.strip().lower()
        clean_source = (source or "operations_desk").strip()[:100] or "operations_desk"
        now_iso = datetime.now(timezone.utc).isoformat()
        existing = self.store.mailing_list.get(clean_email)
        if existing:
            if existing["status"] == "UNSUBSCRIBED":
                existing["status"] = "ACTIVE"
                existing["source"] = clean_source
                existing["subscribed_at"] = now_iso
                existing["unsubscribed_at"] = None
        else:
            self.store.mailing_list[clean_email] = {
                "id": str(uuid.uuid4()),
                "email": clean_email,
                "source": clean_source,
                "status": "ACTIVE",
                "subscribed_at": now_iso,
                "unsubscribed_at": None,
            }
        return {
            "subscribed": True,
            "message": "You're subscribed to FNCTN updates.",
        }


# ============================================================================
# Fixtures & Helpers
# ============================================================================

@pytest.fixture()
def env():
    rate_limiter._buckets.clear()
    auth_repo = InMemoryAuthRepo()
    store = InMemoryTournamentStore()
    org_repo = InMemoryOrganizerRepo(store)
    pub_repo = InMemoryPublicRepo(store)

    auth_repo.seed_user("admin@fnctn.eg", "AdminPass123!", ["ADMIN", "ORGANIZER"], "Sara", "Admin")
    auth_repo.seed_user("organizer@fnctn.eg", "OrgPass123!", ["ORGANIZER"], "Omar", "Staff")
    auth_repo.seed_user("athlete@fnctn.eg", "AthPass123!", ["ATHLETE"], "Ali", "Player")
    auth_repo.seed_user("dual@fnctn.eg", "DualPass123!", ["ATHLETE", "ORGANIZER"], "Youssef", "Dual")

    app.dependency_overrides[get_auth_repo] = lambda: auth_repo
    app.dependency_overrides[get_organizer_repo] = lambda: org_repo
    app.dependency_overrides[get_public_repo] = lambda: pub_repo

    try:
        yield {
            "auth_repo": auth_repo,
            "store": store,
            "org_repo": org_repo,
            "pub_repo": pub_repo,
        }
    finally:
        app.dependency_overrides.clear()


def _login(client: TestClient, email: str, password: str, portal: str) -> str:
    res = client.post(
        "/api/auth/login",
        json={"email": email, "password": password, "portal": portal},
    )
    assert res.status_code == 200, res.text
    csrf = res.cookies.get("fnctn_csrf") or client.cookies.get("fnctn_csrf")
    assert csrf
    return csrf


def _csrf(token: str) -> Dict[str, str]:
    return {"X-CSRF-Token": token}


# ============================================================================
# Tests
# ============================================================================

def test_public_landing_empty_when_no_published_tournaments(env):
    client = TestClient(app)
    res = client.get("/api/public/landing")
    assert res.status_code == 200
    body = res.json()
    assert body["featuredTournament"] is None
    assert body["featuredTournaments"] == []

    missing = client.get(f"/api/public/tournaments/{uuid.uuid4()}")
    assert missing.status_code == 404


def test_create_tournament_defaults_to_draft_and_hidden_from_public(env):
    client = TestClient(app)
    csrf = _login(client, "organizer@fnctn.eg", "OrgPass123!", "staff")

    create_res = client.post(
        "/api/organizer/tournaments",
        headers=_csrf(csrf),
        json={
            "title": "Cairo Inter-University Cup",
            "sport": "Football",
            "venue": "Cairo Stadium",
            "maxTeams": 8,
            "entryFeeEgp": 2000,
        },
    )
    assert create_res.status_code == 201, create_res.text
    created = create_res.json()
    assert created["isPublished"] is False
    assert created["isFeatured"] is False
    assert created["startDate"] is None
    assert created["endDate"] is None
    assert created["city"] is None
    assert created["coverImageUrl"] is None

    # Hidden from public landing and direct ID fetch
    landing = client.get("/api/public/landing").json()
    assert landing["featuredTournament"] is None
    assert landing["featuredTournaments"] == []

    detail = client.get(f"/api/public/tournaments/{created['id']}")
    assert detail.status_code == 404

    # Visible on organizer dashboard & dropdown with draft flags
    dash = client.get("/api/organizer/dashboard").json()
    assert len(dash["tournaments"]) == 1
    assert dash["tournaments"][0]["isPublished"] is False
    assert dash["tournaments"][0]["isFeatured"] is False

    dropdown = client.get("/api/organizer/tournaments").json()
    assert len(dropdown) == 1
    assert dropdown[0]["isPublished"] is False
    assert dropdown[0]["isFeatured"] is False


def test_cannot_feature_draft_tournament(env):
    client = TestClient(app)
    csrf = _login(client, "organizer@fnctn.eg", "OrgPass123!", "staff")

    tid = client.post(
        "/api/organizer/tournaments",
        headers=_csrf(csrf),
        json={"title": "Draft Basketball Cup", "sport": "Basketball", "venue": "AUC Court"},
    ).json()["id"]

    feat_res = client.put(f"/api/organizer/tournaments/{tid}/featured", headers=_csrf(csrf))
    assert feat_res.status_code == 400
    assert "Publish the tournament" in feat_res.json()["detail"]


def test_publish_exposes_tournament_without_fabricated_placeholders(env):
    client = TestClient(app)
    csrf = _login(client, "organizer@fnctn.eg", "OrgPass123!", "staff")

    created = client.post(
        "/api/organizer/tournaments",
        headers=_csrf(csrf),
        json={
            "title": "Spring Padel Masters",
            "sport": "Padel",
            "status": "completed",
            "venue": "Palm Hills Club",
            "pitchName": "Court A",
            "city": "Giza",
            "coverImageUrl": "https://cdn.fnctn.eg/padel-spring.jpg",
            "rulesSummary": "Best of 3 sets, golden point.",
            "sponsors": [],
            "fanServices": [],
        },
    ).json()
    tid = created["id"]
    env["store"].enrolled_universities[tid] = ["AUC", "GUC", "AUC"]

    pub_res = client.patch(
        f"/api/organizer/tournaments/{tid}/visibility",
        headers=_csrf(csrf),
        json={"isPublished": True},
    )
    assert pub_res.status_code == 200
    assert pub_res.json() == {"tournamentId": tid, "isPublished": True, "isFeatured": False}

    detail_res = client.get(f"/api/public/tournaments/{tid}")
    assert detail_res.status_code == 200
    detail = detail_res.json()
    assert detail["statusCategory"] == "past"
    assert detail["city"] == "Giza"
    assert detail["coverImageUrl"] == "https://cdn.fnctn.eg/padel-spring.jpg"
    assert detail["rulesSummary"] == "Best of 3 sets, golden point."
    assert detail["startDate"] is None
    assert detail["endDate"] is None
    assert detail["sponsor"] is None
    assert detail["sponsors"] == []
    assert detail["fanServices"] == []
    assert detail["participatingUniversities"] == ["AUC", "GUC"]


def test_hero_option_a_fallback_and_explicit_featured_override(env):
    client = TestClient(app)
    csrf = _login(client, "organizer@fnctn.eg", "OrgPass123!", "staff")

    def _create_published(title: str, status_val: str, start: Optional[str] = None, end: Optional[str] = None) -> str:
        res = client.post(
            "/api/organizer/tournaments",
            headers=_csrf(csrf),
            json={
                "title": title,
                "sport": "Football",
                "status": status_val,
                "startDate": start,
                "endDate": end,
                "venue": "Main Arena",
                "isPublished": True,
            },
        )
        assert res.status_code == 201, res.text
        return res.json()["id"]

    # 1. Only past tournaments -> latest endDate wins
    past_old = _create_published("Winter Cup 2025", "completed", "2025-01-10", "2025-01-20")
    past_new = _create_published("Spring Cup 2026", "completed", "2026-02-01", "2026-02-15")
    assert client.get("/api/public/landing").json()["featuredTournament"]["id"] == past_new

    # 2. Add upcoming tournaments (one with no date, two with dates) -> earliest upcoming wins
    _create_published("TBD Upcoming", "upcoming", None, None)
    upcoming_later = _create_published("Autumn Cup", "upcoming", "2026-10-05", "2026-10-15")
    upcoming_sooner = _create_published("Summer Cup", "upcoming", "2026-06-01", "2026-06-10")
    assert client.get("/api/public/landing").json()["featuredTournament"]["id"] == upcoming_sooner

    # 3. Add a live tournament -> live beats upcoming
    live_id = _create_published("Live Derby", "live", "2026-05-01", "2026-05-10")
    assert client.get("/api/public/landing").json()["featuredTournament"]["id"] == live_id

    # 4. Explicitly feature `past_old` -> overrides live fallback
    feat = client.put(f"/api/organizer/tournaments/{past_old}/featured", headers=_csrf(csrf))
    assert feat.status_code == 200
    assert feat.json() == {"tournamentId": past_old, "isFeatured": True}

    landing = client.get("/api/public/landing").json()
    assert landing["featuredTournament"]["id"] == past_old
    assert landing["featuredTournament"]["isFeatured"] is True
    assert len(landing["featuredTournaments"]) == 6
    assert upcoming_later in [t["id"] for t in landing["featuredTournaments"]]


def test_single_featured_invariant_idempotency_and_clear(env):
    client = TestClient(app)
    csrf = _login(client, "organizer@fnctn.eg", "OrgPass123!", "staff")

    t_a = client.post(
        "/api/organizer/tournaments",
        headers=_csrf(csrf),
        json={"title": "Tournament Alpha", "sport": "Football", "venue": "Venue A", "isPublished": True},
    ).json()["id"]
    t_b = client.post(
        "/api/organizer/tournaments",
        headers=_csrf(csrf),
        json={"title": "Tournament Beta", "sport": "Volleyball", "venue": "Venue B", "isPublished": True},
    ).json()["id"]

    # Feature A
    assert client.put(f"/api/organizer/tournaments/{t_a}/featured", headers=_csrf(csrf)).status_code == 200
    assert env["store"].tournaments[t_a]["is_featured"] is True

    # Feature B -> atomically unfeatures A
    assert client.put(f"/api/organizer/tournaments/{t_b}/featured", headers=_csrf(csrf)).status_code == 200
    assert env["store"].tournaments[t_a]["is_featured"] is False
    assert env["store"].tournaments[t_b]["is_featured"] is True

    # Re-featuring B is idempotent
    repeat = client.put(f"/api/organizer/tournaments/{t_b}/featured", headers=_csrf(csrf))
    assert repeat.status_code == 200
    assert repeat.json() == {"tournamentId": t_b, "isFeatured": True}

    # DELETE /api/organizer/tournaments/featured clears featured cleanly
    clear = client.delete("/api/organizer/tournaments/featured", headers=_csrf(csrf))
    assert clear.status_code == 200
    assert clear.json() == {"tournamentId": None, "isFeatured": False}
    assert env["store"].tournaments[t_b]["is_featured"] is False


def test_unpublishing_featured_clears_featured_via_visibility_and_info_put(env):
    client = TestClient(app)
    csrf = _login(client, "organizer@fnctn.eg", "OrgPass123!", "staff")

    tid = client.post(
        "/api/organizer/tournaments",
        headers=_csrf(csrf),
        json={"title": "Featured Showcase Cup", "sport": "Football", "venue": "Cairo Pitch", "isPublished": True},
    ).json()["id"]

    # Feature then unpublish via PATCH /visibility
    assert client.put(f"/api/organizer/tournaments/{tid}/featured", headers=_csrf(csrf)).status_code == 200
    unpub = client.patch(
        f"/api/organizer/tournaments/{tid}/visibility",
        headers=_csrf(csrf),
        json={"isPublished": False},
    )
    assert unpub.status_code == 200
    assert unpub.json() == {"tournamentId": tid, "isPublished": False, "isFeatured": False}
    assert client.get(f"/api/public/tournaments/{tid}").status_code == 404
    assert client.get("/api/public/landing").json()["featuredTournaments"] == []

    # Re-publish, re-feature, then unpublish via PUT /info (must not collide with CHECK constraint)
    assert client.patch(
        f"/api/organizer/tournaments/{tid}/visibility",
        headers=_csrf(csrf),
        json={"isPublished": True},
    ).status_code == 200
    assert client.put(f"/api/organizer/tournaments/{tid}/featured", headers=_csrf(csrf)).status_code == 200

    put_res = client.put(
        f"/api/organizer/tournaments/{tid}/info",
        headers=_csrf(csrf),
        json={"title": "Updated Draft Cup", "isPublished": False},
    )
    assert put_res.status_code == 200, put_res.text
    body = put_res.json()
    assert body["title"] == "Updated Draft Cup"
    assert body["isPublished"] is False
    assert body["isFeatured"] is False
    assert client.get(f"/api/public/tournaments/{tid}").status_code == 404


def test_soft_delete_clears_published_and_featured_and_enforces_admin_role(env):
    org_client = TestClient(app)
    org_csrf = _login(org_client, "organizer@fnctn.eg", "OrgPass123!", "staff")

    tid = org_client.post(
        "/api/organizer/tournaments",
        headers=_csrf(org_csrf),
        json={"title": "Admin Delete Target", "sport": "Football", "venue": "Alexandria Arena", "isPublished": True},
    ).json()["id"]
    assert org_client.put(f"/api/organizer/tournaments/{tid}/featured", headers=_csrf(org_csrf)).status_code == 200

    # Non-ADMIN organizer cannot delete
    forbidden = org_client.delete(f"/api/organizer/tournaments/{tid}", headers=_csrf(org_csrf))
    assert forbidden.status_code == 403

    # ADMIN in staff portal can delete; clears is_published & is_featured atomically
    admin_client = TestClient(app)
    admin_csrf = _login(admin_client, "admin@fnctn.eg", "AdminPass123!", "staff")
    deleted = admin_client.delete(f"/api/organizer/tournaments/{tid}", headers=_csrf(admin_csrf))
    assert deleted.status_code == 200
    assert deleted.json() == {"success": True}

    row = env["store"].tournaments[tid]
    assert row["deleted_at"] is not None
    assert row["is_published"] is False
    assert row["is_featured"] is False

    # Gone from public endpoints and organizer setup
    assert admin_client.get("/api/public/landing").json()["featuredTournaments"] == []
    assert admin_client.get(f"/api/public/tournaments/{tid}").status_code == 404
    assert admin_client.get(f"/api/organizer/tournaments/{tid}/setup").status_code == 404


def test_portal_scoped_rbac_and_csrf_guards_on_visibility_and_featured(env):
    # Create one published tournament as staff
    staff_client = TestClient(app)
    staff_csrf = _login(staff_client, "organizer@fnctn.eg", "OrgPass123!", "staff")
    tid = staff_client.post(
        "/api/organizer/tournaments",
        headers=_csrf(staff_csrf),
        json={"title": "Guarded Cup", "sport": "Football", "venue": "GUC Pitch", "isPublished": True},
    ).json()["id"]

    # 1. Missing CSRF header on authenticated staff request -> 403
    no_csrf = staff_client.patch(
        f"/api/organizer/tournaments/{tid}/visibility",
        json={"isPublished": False},
    )
    assert no_csrf.status_code == 403

    # 2. Unauthenticated -> 401 (with valid CSRF omitted or included, auth runs or CSRF rejects)
    anon_client = TestClient(app)
    anon_res = anon_client.get("/api/organizer/tournaments")
    assert anon_res.status_code == 401

    # 3. Athlete in athlete portal -> 403 PORTAL_MISMATCH
    ath_client = TestClient(app)
    ath_csrf = _login(ath_client, "athlete@fnctn.eg", "AthPass123!", "athlete")
    ath_res = ath_client.patch(
        f"/api/organizer/tournaments/{tid}/visibility",
        headers=_csrf(ath_csrf),
        json={"isPublished": False},
    )
    assert ath_res.status_code == 403

    # 4. Dual-role (ATHLETE + ORGANIZER) logged into athlete portal -> 403 PORTAL_MISMATCH
    dual_client = TestClient(app)
    dual_csrf = _login(dual_client, "dual@fnctn.eg", "DualPass123!", "athlete")
    for method, url, kwargs in [
        ("patch", f"/api/organizer/tournaments/{tid}/visibility", {"json": {"isPublished": False}}),
        ("put", f"/api/organizer/tournaments/{tid}/featured", {}),
        ("delete", "/api/organizer/tournaments/featured", {}),
    ]:
        res = getattr(dual_client, method)(url, headers=_csrf(dual_csrf), **kwargs)
        assert res.status_code == 403
        body = res.json()
        assert body["code"] == "PORTAL_MISMATCH"
        assert body["activePortal"] == "athlete"
        assert body["requiredPortal"] == "staff"


def test_prize_pool_hidden_in_public_and_exposed_when_enabled(env):
    client = TestClient(app)
    csrf = _login(client, "organizer@fnctn.eg", "OrgPass123!", "staff")

    # 1. Create published tournament with prizePoolEgp=250000 and showPrizePool=False
    create_res = client.post(
        "/api/organizer/tournaments",
        headers=_csrf(csrf),
        json={
            "title": "Prize Masked Championship",
            "sport": "Football",
            "venue": "Cairo Stadium",
            "isPublished": True,
            "prizePoolEgp": 250000,
            "showPrizePool": False,
        },
    )
    assert create_res.status_code == 201, create_res.text
    created = create_res.json()
    tid = created["id"]
    assert created["prizePoolEgp"] == 250000
    assert created["showPrizePool"] is False

    # Dashboard retains real configured value for organizers
    dash = client.get("/api/organizer/dashboard").json()
    assert dash["tournaments"][0]["prizePoolEgp"] == 250000
    assert dash["tournaments"][0]["showPrizePool"] is False

    # Public landing & detail MUST mask hidden prize to None
    landing = client.get("/api/public/landing").json()
    assert landing["featuredTournament"]["prizePoolEgp"] is None
    assert landing["featuredTournaments"][0]["prizePoolEgp"] is None
    assert client.get(f"/api/public/tournaments/{tid}").json()["prizePoolEgp"] is None

    # 2. Enable showPrizePool=True (without resending prizePoolEgp) -> exposes exact amount publicly
    enable_res = client.put(
        f"/api/organizer/tournaments/{tid}/info",
        headers=_csrf(csrf),
        json={"showPrizePool": True},
    )
    assert enable_res.status_code == 200, enable_res.text
    assert enable_res.json()["prizePoolEgp"] == 250000
    assert enable_res.json()["showPrizePool"] is True

    landing_shown = client.get("/api/public/landing").json()
    assert landing_shown["featuredTournament"]["prizePoolEgp"] == 250000
    assert landing_shown["featuredTournaments"][0]["prizePoolEgp"] == 250000
    assert client.get(f"/api/public/tournaments/{tid}").json()["prizePoolEgp"] == 250000

    # 3. Disable showPrizePool=False -> keeps 250000 in Organizer Studio, masks public back to None
    hide_res = client.put(
        f"/api/organizer/tournaments/{tid}/info",
        headers=_csrf(csrf),
        json={"showPrizePool": False},
    )
    assert hide_res.status_code == 200
    assert hide_res.json()["prizePoolEgp"] == 250000
    assert hide_res.json()["showPrizePool"] is False
    assert client.get(f"/api/public/tournaments/{tid}").json()["prizePoolEgp"] is None


def test_prize_pool_validation_rejects_visible_without_positive_amount(env):
    client = TestClient(app)
    csrf = _login(client, "organizer@fnctn.eg", "OrgPass123!", "staff")

    # Create with showPrizePool=True and null amount -> 422
    bad_null = client.post(
        "/api/organizer/tournaments",
        headers=_csrf(csrf),
        json={
            "title": "Invalid Null Prize",
            "sport": "Basketball",
            "venue": "AUC Arena",
            "prizePoolEgp": None,
            "showPrizePool": True,
        },
    )
    assert bad_null.status_code == 422

    # Create with showPrizePool=True and 0 amount -> 422
    bad_zero = client.post(
        "/api/organizer/tournaments",
        headers=_csrf(csrf),
        json={
            "title": "Invalid Zero Prize",
            "sport": "Basketball",
            "venue": "AUC Arena",
            "prizePoolEgp": 0,
            "showPrizePool": True,
        },
    )
    assert bad_zero.status_code == 422

    # Create valid tournament with no prize -> partial update enabling showPrizePool without prize fails (400)
    tid = client.post(
        "/api/organizer/tournaments",
        headers=_csrf(csrf),
        json={"title": "No Prize Yet", "sport": "Padel", "venue": "GUC Court"},
    ).json()["id"]

    bad_enable = client.put(
        f"/api/organizer/tournaments/{tid}/info",
        headers=_csrf(csrf),
        json={"showPrizePool": True},
    )
    assert bad_enable.status_code == 400

    bad_update_zero = client.put(
        f"/api/organizer/tournaments/{tid}/info",
        headers=_csrf(csrf),
        json={"prizePoolEgp": 0, "showPrizePool": True},
    )
    assert bad_update_zero.status_code == 422

    # Set valid visible prize, then attempt to clear amount to 0 while still visible -> 400
    ok_res = client.put(
        f"/api/organizer/tournaments/{tid}/info",
        headers=_csrf(csrf),
        json={"prizePoolEgp": 50000, "showPrizePool": True},
    )
    assert ok_res.status_code == 200

    bad_clear = client.put(
        f"/api/organizer/tournaments/{tid}/info",
        headers=_csrf(csrf),
        json={"prizePoolEgp": 0},
    )
    assert bad_clear.status_code == 400


def test_fan_tickets_hidden_in_public_and_exposed_ordered_when_enabled(env):
    client = TestClient(app)
    csrf = _login(client, "organizer@fnctn.eg", "OrgPass123!", "staff")

    # 1. Create published tournament with showFanTickets=False + tiers + modalities
    create_res = client.post(
        "/api/organizer/tournaments",
        headers=_csrf(csrf),
        json={
            "title": "Cairo Collegiate Derby",
            "sport": "Football",
            "venue": "Cairo University Stadium",
            "isPublished": True,
            "showFanTickets": False,
            "fanTicketModalities": "Pay at Gate 2 or via InstaPay. Valid university ID required.",
            "fanTickets": [
                {
                    "tier": "VIP Lounge",
                    "priceEgp": 200,
                    "description": "Shaded lounge + complimentary drink",
                    "totalCapacity": 50,
                    "status": "LIMITED",
                    "sortOrder": 2,
                },
                {
                    "tier": "Student Free Pass",
                    "priceEgp": 0,
                    "description": "Open stand entry with campus ID",
                    "totalCapacity": None,
                    "status": "AVAILABLE",
                    "sortOrder": 0,
                },
                {
                    "tier": "General Admission",
                    "priceEgp": 50,
                    "description": "Main stand seating",
                    "totalCapacity": 500,
                    "status": "AVAILABLE",
                    "sortOrder": 1,
                },
            ],
        },
    )
    assert create_res.status_code == 201, create_res.text
    created = create_res.json()
    tid = created["id"]

    # Organizer Studio sees saved tiers ordered by sortOrder + modalities
    assert created["showFanTickets"] is False
    assert created["fanTicketModalities"] == "Pay at Gate 2 or via InstaPay. Valid university ID required."
    assert [t["tier"] for t in created["fanTickets"]] == [
        "Student Free Pass",
        "General Admission",
        "VIP Lounge",
    ]
    assert created["fanTickets"][0]["priceEgp"] == 0
    assert created["fanTickets"][0]["totalCapacity"] is None

    # Public endpoints MUST mask hidden tickets and modalities
    landing = client.get("/api/public/landing").json()
    assert landing["featuredTournament"]["fanTickets"] == []
    assert landing["featuredTournament"]["fanTicketModalities"] is None
    detail = client.get(f"/api/public/tournaments/{tid}").json()
    assert detail["fanTickets"] == []
    assert detail["fanTicketModalities"] is None

    # 2. Enable showFanTickets=True (with showTicketCapacity still False -> capacities masked publicly)
    enable_res = client.put(
        f"/api/organizer/tournaments/{tid}/info",
        headers=_csrf(csrf),
        json={"showFanTickets": True},
    )
    assert enable_res.status_code == 200, enable_res.text

    pub_detail = client.get(f"/api/public/tournaments/{tid}").json()
    assert pub_detail["fanTicketModalities"] == "Pay at Gate 2 or via InstaPay. Valid university ID required."
    assert [t["tier"] for t in pub_detail["fanTickets"]] == [
        "Student Free Pass",
        "General Admission",
        "VIP Lounge",
    ]
    assert pub_detail["fanTickets"][0]["priceEgp"] == 0
    assert pub_detail["fanTickets"][0]["totalCapacity"] is None
    assert pub_detail["fanTickets"][2]["totalCapacity"] is None  # Masked while showTicketCapacity=False
    assert pub_detail["fanTickets"][2]["remainingCapacity"] is None

    # 2b. Enable showTicketCapacity=True -> exposes totalCapacity publicly
    cap_res = client.put(
        f"/api/organizer/tournaments/{tid}/info",
        headers=_csrf(csrf),
        json={"showTicketCapacity": True},
    )
    assert cap_res.status_code == 200
    pub_with_cap = client.get(f"/api/public/tournaments/{tid}").json()
    assert pub_with_cap["fanTickets"][0]["totalCapacity"] is None  # Unlimited tier stays None
    assert pub_with_cap["fanTickets"][2]["totalCapacity"] == 50
    assert pub_with_cap["fanTickets"][2]["remainingCapacity"] == 50

    # 3. Toggle showFanTickets=False again -> tiers stay in Studio, public returns empty/None
    hide_res = client.put(
        f"/api/organizer/tournaments/{tid}/info",
        headers=_csrf(csrf),
        json={"showFanTickets": False},
    )
    assert hide_res.status_code == 200
    assert len(hide_res.json()["fanTickets"]) == 3
    assert hide_res.json()["fanTicketModalities"] is not None
    assert client.get(f"/api/public/tournaments/{tid}").json()["fanTickets"] == []
    assert client.get(f"/api/public/tournaments/{tid}").json()["fanTicketModalities"] is None


def test_fan_tickets_safe_upsert_preserves_id_and_sold_count_and_blocks_unsafe_mutations(env):
    client = TestClient(app)
    csrf = _login(client, "organizer@fnctn.eg", "OrgPass123!", "staff")

    created = client.post(
        "/api/organizer/tournaments",
        headers=_csrf(csrf),
        json={
            "title": "Ticket Sync Protection Cup",
            "sport": "Basketball",
            "venue": "AUC Sports Arena",
            "isPublished": True,
            "showFanTickets": True,
            "showTicketCapacity": True,
            "fanTickets": [
                {"tier": "Courtside", "priceEgp": 150, "totalCapacity": 50, "status": "AVAILABLE", "sortOrder": 0},
                {"tier": "Balcony", "priceEgp": 50, "totalCapacity": 200, "status": "AVAILABLE", "sortOrder": 1},
            ],
        },
    ).json()
    tid = created["id"]
    courtside_id = created["fanTickets"][0]["id"]
    balcony_id = created["fanTickets"][1]["id"]

    # Simulate 15 purchased tickets on Courtside tier
    for tk in env["store"].tickets[tid]:
        if tk["id"] == courtside_id:
            tk["sold_count"] = 15

    # 1. Safe sync: update Courtside in place, delete unsold Balcony, insert new VIP tier
    upd = client.put(
        f"/api/organizer/tournaments/{tid}/info",
        headers=_csrf(csrf),
        json={
            "fanTickets": [
                {
                    "id": courtside_id,
                    "tier": "Courtside Premium",
                    "priceEgp": 180,
                    "description": "Front-row seating",
                    "totalCapacity": 60,
                    "status": "LIMITED",
                    "sortOrder": 0,
                },
                {
                    "tier": "Student Bleachers",
                    "priceEgp": 0,
                    "totalCapacity": None,
                    "status": "AVAILABLE",
                    "sortOrder": 1,
                },
            ]
        },
    )
    assert upd.status_code == 200, upd.text
    tiers = upd.json()["fanTickets"]
    assert len(tiers) == 2
    assert tiers[0]["id"] == courtside_id
    assert tiers[0]["tier"] == "Courtside Premium"
    assert tiers[0]["soldCount"] == 15  # Preserved!
    assert tiers[0]["totalCapacity"] == 60
    assert tiers[1]["id"] != balcony_id
    assert tiers[1]["soldCount"] == 0

    # Verify public remainingCapacity accounts for sold_count
    pub = client.get(f"/api/public/tournaments/{tid}").json()
    assert pub["fanTickets"][0]["remainingCapacity"] == 45

    # 2. Reject deleting a tier with sold_count > 0 -> 409 Conflict
    del_sold = client.put(
        f"/api/organizer/tournaments/{tid}/info",
        headers=_csrf(csrf),
        json={
            "fanTickets": [
                {
                    "id": tiers[1]["id"],
                    "tier": "Student Bleachers",
                    "priceEgp": 0,
                    "totalCapacity": None,
                    "status": "AVAILABLE",
                    "sortOrder": 0,
                }
            ]
        },
    )
    assert del_sold.status_code == 409
    assert "already been sold" in del_sold.json()["detail"]

    # 3. Reject shrinking totalCapacity below sold_count (10 < 15) -> 400 Bad Request
    shrink = client.put(
        f"/api/organizer/tournaments/{tid}/info",
        headers=_csrf(csrf),
        json={
            "fanTickets": [
                {
                    "id": courtside_id,
                    "tier": "Courtside Premium",
                    "priceEgp": 180,
                    "totalCapacity": 10,
                    "status": "LIMITED",
                    "sortOrder": 0,
                }
            ]
        },
    )
    assert shrink.status_code == 400
    assert "below already sold tickets" in shrink.json()["detail"]


def test_fan_tickets_validation_rejects_visible_without_tiers_or_modalities(env):
    client = TestClient(app)
    csrf = _login(client, "organizer@fnctn.eg", "OrgPass123!", "staff")

    # Create with showFanTickets=True and neither tiers nor modalities -> 422
    bad_create = client.post(
        "/api/organizer/tournaments",
        headers=_csrf(csrf),
        json={
            "title": "Invalid Visible Tickets",
            "sport": "Padel",
            "venue": "GUC Arena",
            "showFanTickets": True,
            "fanTickets": [],
            "fanTicketModalities": None,
        },
    )
    assert bad_create.status_code == 422

    # Create with showFanTickets=True and modalities only -> allowed (201)
    mod_only = client.post(
        "/api/organizer/tournaments",
        headers=_csrf(csrf),
        json={
            "title": "Modalities Only Cup",
            "sport": "Padel",
            "venue": "GUC Arena",
            "showFanTickets": True,
            "fanTicketModalities": "Free open spectator access with university ID at Main Gate.",
        },
    )
    assert mod_only.status_code == 201

    # Partial update enabling showFanTickets on tournament with 0 tiers & no modalities -> 400
    empty_tid = client.post(
        "/api/organizer/tournaments",
        headers=_csrf(csrf),
        json={"title": "No Tickets Yet", "sport": "Football", "venue": "BUE Pitch"},
    ).json()["id"]
    bad_enable = client.put(
        f"/api/organizer/tournaments/{empty_tid}/info",
        headers=_csrf(csrf),
        json={"showFanTickets": True},
    )
    assert bad_enable.status_code == 400


def test_mailing_list_subscribe_idempotency_reactivation_validation_and_rate_limit(env):
    client = TestClient(app)

    # 1. Invalid email -> 422
    bad = client.post(
        "/api/public/mailing-list/subscribe",
        json={"email": "not-an-email", "source": "operations_desk"},
    )
    assert bad.status_code == 422

    # 2. Valid signup (normalized lowercase)
    ok1 = client.post(
        "/api/public/mailing-list/subscribe",
        json={"email": "Fan.Updates@University.EDU.EG", "source": "operations_desk"},
    )
    assert ok1.status_code == 200, ok1.text
    assert ok1.json() == {
        "subscribed": True,
        "message": "You're subscribed to FNCTN updates.",
    }
    assert "fan.updates@university.edu.eg" in env["store"].mailing_list
    assert env["store"].mailing_list["fan.updates@university.edu.eg"]["status"] == "ACTIVE"

    # 3. Duplicate active email -> idempotent 200, still 1 record
    ok2 = client.post(
        "/api/public/mailing-list/subscribe",
        json={"email": "fan.updates@university.edu.eg"},
    )
    assert ok2.status_code == 200
    assert ok2.json()["subscribed"] is True
    assert len(env["store"].mailing_list) == 1

    # 4. Previously UNSUBSCRIBED email -> reactivated to ACTIVE
    env["store"].mailing_list["fan.updates@university.edu.eg"]["status"] = "UNSUBSCRIBED"
    env["store"].mailing_list["fan.updates@university.edu.eg"]["unsubscribed_at"] = (
        datetime.now(timezone.utc).isoformat()
    )
    ok3 = client.post(
        "/api/public/mailing-list/subscribe",
        json={"email": "fan.updates@university.edu.eg", "source": "footer"},
    )
    assert ok3.status_code == 200
    row = env["store"].mailing_list["fan.updates@university.edu.eg"]
    assert row["status"] == "ACTIVE"
    assert row["unsubscribed_at"] is None
    assert row["source"] == "footer"

    # 5. Authenticated visitor without CSRF header can still subscribe (CSRF-exempt public route)
    ath_client = TestClient(app)
    _login(ath_client, "athlete@fnctn.eg", "AthPass123!", "athlete")
    ok4 = ath_client.post(
        "/api/public/mailing-list/subscribe",
        json={"email": "athlete.updates@fnctn.eg"},
    )
    assert ok4.status_code == 200, ok4.text

    # 6. Rate limiting -> 5th request succeeds, 6th returns 429
    ok5 = client.post(
        "/api/public/mailing-list/subscribe",
        json={"email": "fifth@fnctn.eg"},
    )
    assert ok5.status_code == 200
    limited = client.post(
        "/api/public/mailing-list/subscribe",
        json={"email": "sixth@fnctn.eg"},
    )
    assert limited.status_code == 429


def test_public_tournament_schedule_respects_published_filter(env):
    client = TestClient(app)
    csrf = _login(client, "organizer@fnctn.eg", "OrgPass123!", "staff")

    draft_id = client.post(
        "/api/organizer/tournaments",
        headers=_csrf(csrf),
        json={"title": "Draft Schedule Cup", "sport": "Football", "venue": "Cairo Pitch"},
    ).json()["id"]

    # Draft hidden (404)
    assert client.get(f"/api/public/tournaments/{draft_id}/schedule").status_code == 404

    # Publish -> schedule accessible (200)
    assert (
        client.patch(
            f"/api/organizer/tournaments/{draft_id}/visibility",
            headers=_csrf(csrf),
            json={"isPublished": True},
        ).status_code
        == 200
    )
    sched = client.get(f"/api/public/tournaments/{draft_id}/schedule")
    assert sched.status_code == 200
    body = sched.json()
    assert body["tournamentId"] == draft_id
    assert body["tournamentTitle"] == "Draft Schedule Cup"
    assert body["rounds"] == []



