"""Concrete Supabase implementation of OrganizerRepositoryInterface."""

import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException, status as http_status
from supabase import Client, create_client
from Organizer.Repositories.Interfaces.organizerRepositoryInterface import (
    OrganizerRepositoryInterface,
)

STANDARD_ATHLETE_AVATAR = "/standard-athlete-avatar.jpg"
AUTHORIZED_STAFF_ROLES = {"ORGANIZER", "ADMIN"}


def is_valid_uuid(val: Any) -> bool:
    if not val:
        return False
    try:
        uuid.UUID(str(val))
        return True
    except (ValueError, TypeError, AttributeError):
        return False


def _clean_optional_str(val: Any) -> Optional[str]:
    if val is None:
        return None
    s = str(val).strip()
    return s if s else None


def parse_iso_datetime(date_str: Optional[str], time_str: Optional[str] = None) -> Optional[str]:
    """Convert date ('YYYY-MM-DD' or ISO) + optional time ('HH:MM') into ISO 8601 UTC string."""
    if not date_str or not str(date_str).strip():
        return None
    raw = str(date_str).strip()
    if time_str and str(time_str).strip():
        t = str(time_str).strip()
        if len(t) == 5:
            t = f"{t}:00"
        return f"{raw[:10]}T{t}Z"
    if "T" in raw:
        return raw
    try:
        datetime.strptime(raw[:10], "%Y-%m-%d")
        return f"{raw[:10]}T00:00:00Z"
    except ValueError:
        return None


def split_iso_date_time(iso_val: Optional[str]) -> Tuple[str, str]:
    """Split ISO timestamp into ('YYYY-MM-DD', 'HH:MM')."""
    if not iso_val:
        return "", ""
    s = str(iso_val)
    if "T" in s:
        date_part, rest = s.split("T", 1)
        return date_part[:10], rest[:5]
    return s[:10], ""


def round_config_for_bracket(bracket_size: int) -> List[Tuple[int, str, str, int]]:
    """Return list of (round_number, stage_title, label_prefix, match_count)."""
    if bracket_size == 4:
        return [
            (1, "Semi-Finals", "SF", 2),
            (2, "Grand Final", "FINAL", 1),
        ]
    if bracket_size == 16:
        return [
            (1, "Round of 16", "R16", 8),
            (2, "Quarter-Finals", "QF", 4),
            (3, "Semi-Finals", "SF", 2),
            (4, "Grand Final", "FINAL", 1),
        ]
    return [
        (1, "Quarter-Finals", "QF", 4),
        (2, "Semi-Finals", "SF", 2),
        (3, "Grand Final", "FINAL", 1),
    ]


def infer_bracket_size(max_teams: int, explicit: Optional[int]) -> int:
    if explicit in (4, 8, 16):
        return explicit
    if max_teams <= 4:
        return 4
    if max_teams <= 8:
        return 8
    return 16


def map_payment_method_from_db(val: Optional[str]) -> str:
    upper = (val or "INSTAPAY").upper()
    if upper == "BANK_TRANSFER":
        return "Bank Transfer"
    if upper == "CASH":
        return "Cash Desk"
    return "InstaPay"


class SupaBaseOrganizerRepository(OrganizerRepositoryInterface):
    def __init__(self, supabase_url: str, supabase_key: str):
        self.client: Client = create_client(supabase_url, supabase_key)
        self._legacy_live_state: Dict[str, Any] = {}

    # ------------------------------------------
    # INTERNAL HELPERS
    # ------------------------------------------
    def _resolve_university_id(self, university_name_or_id: str) -> Tuple[str, str]:
        """Resolve university UUID + canonical name by UUID or name (auto-creating if needed)."""
        if is_valid_uuid(university_name_or_id):
            res = (
                self.client.table("universities")
                .select("id, name")
                .eq("id", university_name_or_id)
                .limit(1)
                .execute()
            )
            if res.data:
                return str(res.data[0]["id"]), res.data[0]["name"]

        res = (
            self.client.table("universities")
            .select("id, name")
            .ilike("name", university_name_or_id.strip())
            .limit(1)
            .execute()
        )
        if res.data:
            return str(res.data[0]["id"]), res.data[0]["name"]

        new_id = str(uuid.uuid4())
        self.client.table("universities").insert({
            "id": new_id,
            "name": university_name_or_id.strip(),
            "is_accredited": True,
        }).execute()
        return new_id, university_name_or_id.strip()

    def _get_university_map(self) -> Dict[str, str]:
        res = self.client.table("universities").select("id, name").execute()
        return {str(r["id"]): r["name"] for r in (res.data or [])}

    def _get_tournament_row(self, tournament_id: str) -> Dict[str, Any]:
        if not is_valid_uuid(tournament_id):
            raise HTTPException(
                status_code=http_status.HTTP_404_NOT_FOUND,
                detail="Tournament not found",
            )
        res = (
            self.client.table("tournaments")
            .select("*")
            .eq("id", tournament_id)
            .is_("deleted_at", "null")
            .limit(1)
            .execute()
        )
        if not res.data:
            raise HTTPException(
                status_code=http_status.HTTP_404_NOT_FOUND,
                detail="Tournament not found",
            )
        return res.data[0]

    def _extract_venue_pitch(self, t_row: Dict[str, Any]) -> Tuple[str, str]:
        venue = t_row.get("venue_name") or ""
        pitch = t_row.get("pitch_name") or ""
        details = t_row.get("venue_details")
        if isinstance(details, dict):
            if not venue:
                venue = details.get("name") or ""
            if not pitch:
                pitch = details.get("pitch") or ""
        return venue, pitch

    def _map_ticket_row(self, row: Dict[str, Any]) -> Dict[str, Any]:
        status_val = str(row.get("status") or "AVAILABLE").upper()
        if status_val not in ("AVAILABLE", "LIMITED", "SOLD_OUT"):
            status_val = "AVAILABLE"
        cap = row.get("total_capacity")
        return {
            "id": str(row["id"]),
            "tier": row["tier"],
            "priceEgp": int(row.get("price_egp") or 0),
            "description": _clean_optional_str(row.get("description")),
            "totalCapacity": int(cap) if cap is not None else None,
            "soldCount": int(row.get("sold_count") or 0),
            "status": status_val,
            "sortOrder": int(row.get("sort_order") or 0),
        }

    def _validate_ticket_sync(
        self,
        existing_rows: List[Dict[str, Any]],
        incoming_tiers: List[Dict[str, Any]],
    ) -> Tuple[List[str], List[Tuple[str, Dict[str, Any]]], List[Dict[str, Any]]]:
        """Validate safe in-place ticket tier sync against existing DB rows.

        Returns (removable_ids, updates_list, inserts_list).
        Never overwrites `sold_count`, rejects shrinking capacity below `sold_count` (400),
        and rejects deleting any tier with `sold_count > 0` (409).
        """
        existing_by_id = {str(r["id"]): r for r in existing_rows}
        seen_ids = set()
        updates_list: List[Tuple[str, Dict[str, Any]]] = []
        inserts_list: List[Dict[str, Any]] = []

        for idx, item in enumerate(incoming_tiers):
            tier_name = str(item.get("tier") or "").strip()
            if not tier_name:
                raise HTTPException(
                    status_code=http_status.HTTP_400_BAD_REQUEST,
                    detail="Each fan ticket tier must have a non-empty name.",
                )
            price = int(item.get("priceEgp") or 0)
            if price < 0:
                raise HTTPException(
                    status_code=http_status.HTTP_400_BAD_REQUEST,
                    detail="Ticket price cannot be negative.",
                )
            raw_cap = item.get("totalCapacity")
            cap = int(raw_cap) if raw_cap is not None else None
            if cap is not None and cap < 0:
                raise HTTPException(
                    status_code=http_status.HTTP_400_BAD_REQUEST,
                    detail="Ticket capacity cannot be negative.",
                )
            status_upper = str(item.get("status") or "AVAILABLE").upper()
            if status_upper not in ("AVAILABLE", "LIMITED", "SOLD_OUT"):
                status_upper = "AVAILABLE"
            sort_order = (
                int(item["sortOrder"])
                if item.get("sortOrder") is not None
                else idx
            )
            description = _clean_optional_str(item.get("description"))

            raw_id = item.get("id")
            tid_str = str(raw_id) if raw_id is not None and str(raw_id).strip() else None

            if tid_str:
                if tid_str not in existing_by_id:
                    raise HTTPException(
                        status_code=http_status.HTTP_400_BAD_REQUEST,
                        detail=f"Ticket tier '{tid_str}' does not belong to this tournament.",
                    )
                if tid_str in seen_ids:
                    raise HTTPException(
                        status_code=http_status.HTTP_400_BAD_REQUEST,
                        detail=f"Duplicate ticket tier id '{tid_str}' in request.",
                    )
                seen_ids.add(tid_str)
                sold = int(existing_by_id[tid_str].get("sold_count") or 0)
                if cap is not None and cap < sold:
                    raise HTTPException(
                        status_code=http_status.HTTP_400_BAD_REQUEST,
                        detail=(
                            f"Cannot set capacity ({cap}) below already sold tickets ({sold}) "
                            f"for tier '{existing_by_id[tid_str]['tier']}'."
                        ),
                    )
                updates_list.append((
                    tid_str,
                    {
                        "tier": tier_name,
                        "price_egp": price,
                        "description": description,
                        "total_capacity": cap,
                        "status": status_upper,
                        "sort_order": sort_order,
                    },
                ))
            else:
                inserts_list.append({
                    "tier": tier_name,
                    "price_egp": price,
                    "description": description,
                    "total_capacity": cap,
                    "sold_count": 0,
                    "status": status_upper,
                    "sort_order": sort_order,
                })

        removable_ids: List[str] = []
        for row_id, row in existing_by_id.items():
            if row_id in seen_ids:
                continue
            sold = int(row.get("sold_count") or 0)
            if sold > 0:
                raise HTTPException(
                    status_code=http_status.HTTP_409_CONFLICT,
                    detail=(
                        f"Cannot delete ticket tier '{row['tier']}' because {sold} ticket(s) "
                        "have already been sold. Mark it as SOLD_OUT instead."
                    ),
                )
            removable_ids.append(row_id)

        return removable_ids, updates_list, inserts_list

    def _get_team_slots_by_ids(
        self,
        team_ids: List[str],
        uni_map: Optional[Dict[str, str]] = None,
        status_by_team: Optional[Dict[str, str]] = None,
    ) -> Dict[str, Dict[str, Any]]:
        unique_ids = list({str(tid) for tid in team_ids if tid})
        if not unique_ids:
            return {}
        if uni_map is None:
            uni_map = self._get_university_map()
        t_res = (
            self.client.table("teams")
            .select("id, name, short_code, color, university_id")
            .in_("id", unique_ids)
            .is_("deleted_at", "null")
            .execute()
        )
        slots: Dict[str, Dict[str, Any]] = {}
        for t in (t_res.data or []):
            tid = str(t["id"])
            slots[tid] = {
                "id": tid,
                "name": t["name"],
                "university": uni_map.get(str(t.get("university_id") or ""), "University"),
                "code": (t.get("short_code") or t["name"][:3]).upper(),
                "color": t.get("color") or "#A60E13",
                "status": (status_by_team or {}).get(tid, "verified"),
            }
        return slots

    def _get_enrolled_team_slots(
        self,
        tournament_id: str,
        uni_map: Optional[Dict[str, str]] = None,
        approved_only: bool = False,
    ) -> List[Dict[str, Any]]:
        if uni_map is None:
            uni_map = self._get_university_map()

        tt_query = (
            self.client.table("tournament_teams")
            .select("team_id, approval_status, enrolled_at")
            .eq("tournament_id", tournament_id)
        )
        if approved_only:
            tt_query = tt_query.eq("approval_status", "APPROVED")
        tt_res = tt_query.order("enrolled_at").execute()
        team_ids = [str(r["team_id"]) for r in (tt_res.data or [])]
        if not team_ids:
            return []

        status_by_team = {
            str(r["team_id"]): (
                "verified" if (r.get("approval_status") or "").upper() == "APPROVED" else "pending"
            )
            for r in (tt_res.data or [])
        }
        team_slots = self._get_team_slots_by_ids(
            team_ids, uni_map=uni_map, status_by_team=status_by_team
        )
        return [team_slots[tid] for tid in team_ids if tid in team_slots]

    def _get_approved_enrolled_team_slots(
        self, tournament_id: str, uni_map: Optional[Dict[str, str]] = None
    ) -> List[Dict[str, Any]]:
        return self._get_enrolled_team_slots(
            tournament_id, uni_map=uni_map, approved_only=True
        )

    def _get_approved_enrolled_team_ids(self, tournament_id: str) -> set:
        return {s["id"] for s in self._get_approved_enrolled_team_slots(tournament_id)}

    def _recalculate_group_standings(self, group_id: str) -> None:
        self.client.rpc(
            "rpc_recalculate_group_standings",
            {"p_group_id": str(group_id)},
        ).execute()

    def _recalculate_tournament_standings(self, tournament_id: str) -> None:
        self.client.rpc(
            "rpc_recalculate_tournament_standings",
            {"p_tournament_id": str(tournament_id)},
        ).execute()

    def _format_fixture_match(
        self,
        m: Dict[str, Any],
        team_slots: Dict[str, Dict[str, Any]],
        group_names: Optional[Dict[str, str]] = None,
    ) -> Dict[str, Any]:
        team_a_id = str(m["team_a_id"]) if m.get("team_a_id") else None
        team_b_id = str(m["team_b_id"]) if m.get("team_b_id") else None
        winner_id = str(m["winner_team_id"]) if m.get("winner_team_id") else None
        winner_slot = None
        if winner_id and winner_id == team_a_id:
            winner_slot = "teamA"
        elif winner_id and winner_id == team_b_id:
            winner_slot = "teamB"

        raw_status = (m.get("status") or "SCHEDULED").lower()
        if raw_status == "halftime":
            raw_status = "live"
        norm_status = (
            raw_status
            if raw_status in ("scheduled", "live", "completed", "postponed", "cancelled")
            else "scheduled"
        )

        date_part, start_part = split_iso_date_time(m.get("scheduled_time"))
        _, end_part = split_iso_date_time(m.get("scheduled_end_time"))
        gid = str(m["group_id"]) if m.get("group_id") else None
        m_type = "group" if str(m.get("match_type") or "KNOCKOUT").upper() == "GROUP" else "knockout"
        r_num = int(m.get("round_number") or 1)
        m_num = int(m.get("match_number") or 1)
        b_slot = (
            int(m["bracket_slot"])
            if m.get("bracket_slot") is not None
            else (m_num if m_type == "knockout" else None)
        )

        return {
            "matchId": str(m["id"]),
            "matchType": m_type,
            "groupId": gid,
            "groupName": (group_names or {}).get(gid) if gid else None,
            "roundNumber": r_num,
            "matchNumber": m_num,
            "bracketSlot": b_slot,
            "isThirdPlace": bool(m.get("is_third_place", False)),
            "stage": m.get("stage") or ((group_names or {}).get(gid) if gid else "Knockout") or "Match",
            "label": m.get("label") or f"M{m_num}",
            "teamA": team_slots.get(team_a_id) if team_a_id else None,
            "teamB": team_slots.get(team_b_id) if team_b_id else None,
            "placeholderA": m.get("placeholder_team_a") or "TBD",
            "placeholderB": m.get("placeholder_team_b") or "TBD",
            "scoreA": int(m.get("score_team_a") or 0),
            "scoreB": int(m.get("score_team_b") or 0),
            "penaltyScoreA": int(m["penalty_score_team_a"]) if m.get("penalty_score_team_a") is not None else None,
            "penaltyScoreB": int(m["penalty_score_team_b"]) if m.get("penalty_score_team_b") is not None else None,
            "winnerSlot": winner_slot,
            "winnerTeamId": winner_id,
            "status": norm_status,
            "note": m.get("status_note"),
            "date": date_part,
            "startTime": start_part,
            "endTime": end_part,
            "venue": m.get("venue_text") or "",
        }

    # ------------------------------------------
    # STAFF RBAC
    # ------------------------------------------
    def is_authorized_staff(self, user_id: str) -> bool:
        if not is_valid_uuid(user_id):
            return False
        try:
            res = (
                self.client.table("users")
                .select("roles")
                .eq("id", user_id)
                .is_("deleted_at", "null")
                .limit(1)
                .execute()
            )
            if not res.data:
                return False
            roles = res.data[0].get("roles") or []
            return any(str(r).upper() in AUTHORIZED_STAFF_ROLES for r in roles)
        except Exception as e:
            print(f"[WARN] Error verifying staff role for {user_id}: {e}")
            return False

    # ------------------------------------------
    # DASHBOARD & TOURNAMENT INFO CRUD
    # ------------------------------------------
    def get_dashboard(self, organizer_id: str) -> Dict[str, Any]:
        t_res = (
            self.client.table("tournaments")
            .select("*")
            .is_("deleted_at", "null")
            .order("created_at", desc=True)
            .execute()
        )
        t_rows = t_res.data or []
        t_ids = [str(r["id"]) for r in t_rows]

        # Enrolled teams & distinct universities
        tt_rows = []
        if t_ids:
            tt_res = (
                self.client.table("tournament_teams")
                .select("id, tournament_id, team_id, fee_due_egp")
                .in_("tournament_id", t_ids)
                .execute()
            )
            tt_rows = tt_res.data or []

        enrolled_by_t: Dict[str, List[str]] = {}
        all_team_ids: List[str] = []
        tt_to_t: Dict[str, str] = {}
        for r in tt_rows:
            tid = str(r["tournament_id"])
            tm_id = str(r["team_id"])
            enrolled_by_t.setdefault(tid, []).append(tm_id)
            all_team_ids.append(tm_id)
            tt_to_t[str(r["id"])] = tid

        distinct_uni_ids = set()
        if all_team_ids:
            tm_res = (
                self.client.table("teams")
                .select("id, university_id")
                .in_("id", list(set(all_team_ids)))
                .execute()
            )
            for tm in (tm_res.data or []):
                if tm.get("university_id"):
                    distinct_uni_ids.add(str(tm["university_id"]))

        # Payments telemetry
        collected_by_t: Dict[str, int] = {}
        pending_fee_count = 0
        if tt_to_t:
            pay_res = (
                self.client.table("payments")
                .select("tournament_team_id, amount_egp, status")
                .in_("tournament_team_id", list(tt_to_t.keys()))
                .execute()
            )
            for p in (pay_res.data or []):
                st = (p.get("status") or "").upper()
                tid = tt_to_t.get(str(p["tournament_team_id"]))
                if st == "PAID" and tid:
                    collected_by_t[tid] = collected_by_t.get(tid, 0) + (p.get("amount_egp") or 0)
                elif st == "PENDING":
                    pending_fee_count += 1

        # Pending athlete ID verifications
        pending_users_res = (
            self.client.table("users")
            .select("id")
            .eq("verification_status", "PENDING")
            .is_("deleted_at", "null")
            .execute()
        )
        pending_id_count = len(pending_users_res.data or [])

        # Fan services per tournament
        fs_by_t: Dict[str, List[Dict[str, Any]]] = {}
        tickets_by_t: Dict[str, List[Dict[str, Any]]] = {}
        if t_ids:
            fs_res = (
                self.client.table("tournament_fan_services")
                .select("id, tournament_id, icon, label, enabled, sort_order")
                .in_("tournament_id", t_ids)
                .order("sort_order")
                .execute()
            )
            for fs in (fs_res.data or []):
                if fs.get("enabled", True):
                    fs_by_t.setdefault(str(fs["tournament_id"]), []).append({
                        "id": str(fs["id"]),
                        "icon": fs.get("icon") or "",
                        "label": fs["label"],
                        "enabled": True,
                    })

            tk_res = (
                self.client.table("tickets")
                .select("id, tournament_id, tier, price_egp, description, total_capacity, sold_count, status, sort_order")
                .in_("tournament_id", t_ids)
                .order("sort_order")
                .order("id")
                .execute()
            )
            for tk in (tk_res.data or []):
                tickets_by_t.setdefault(str(tk["tournament_id"]), []).append(
                    self._map_ticket_row(tk)
                )

        tournaments: List[Dict[str, Any]] = []
        for item in t_rows:
            tid = str(item["id"])
            status_cat = (item.get("status") or "upcoming").lower()
            venue, pitch = self._extract_venue_pitch(item)
            entry_fee = item.get("entry_fee_egp") or 0
            max_t = item.get("max_teams") or 8
            enrolled_cnt = len(enrolled_by_t.get(tid, []))

            tournaments.append({
                "id": tid,
                "title": item["title"],
                "sport": item["sport"],
                "universityLeague": item.get("league") or "",
                "status": status_cat if status_cat in ("live", "upcoming", "completed") else "upcoming",
                "startDate": _clean_optional_str(item.get("start_date")),
                "endDate": _clean_optional_str(item.get("end_date")),
                "venue": venue,
                "pitchName": pitch,
                "city": _clean_optional_str(item.get("city")),
                "coverImageUrl": _clean_optional_str(item.get("cover_image_url")),
                "isPublished": bool(item.get("is_published", False)),
                "isFeatured": bool(item.get("is_featured", False)),
                "enrolledTeamsCount": enrolled_cnt,
                "maxTeams": max_t,
                "entryFeeEgp": entry_fee,
                "prizePoolEgp": item.get("prize_pool_egp"),
                "showPrizePool": bool(item.get("show_prize_pool", False)),
                "showFanTickets": bool(item.get("show_fan_tickets", False)),
                "showTicketCapacity": bool(item.get("show_ticket_capacity", False)),
                "fanTicketModalities": _clean_optional_str(item.get("fan_ticket_modalities")),
                "fanTickets": tickets_by_t.get(tid, []),
                "pointsWin": int(item["points_win"]) if item.get("points_win") is not None else 3,
                "pointsDraw": int(item["points_draw"]) if item.get("points_draw") is not None else 1,
                "pointsLoss": int(item["points_loss"]) if item.get("points_loss") is not None else 0,
                "collectedFeesEgp": collected_by_t.get(tid, 0),
                "totalExpectedFeesEgp": max_t * entry_fee,
                "pendingVerificationsCount": pending_id_count,
                "fanServices": fs_by_t.get(tid, []),
            })

        return {
            "organizerCommittee": "FNCTN Committee Pitch Tools",
            "distinctUniversitiesCount": len(distinct_uni_ids),
            "pendingIdCount": pending_id_count,
            "pendingFeeCount": pending_fee_count,
            "tournaments": tournaments,
        }

    def list_tournaments(self) -> List[Dict[str, Any]]:
        t_res = (
            self.client.table("tournaments")
            .select("id, title, sport, status, max_teams, bracket_size, is_published, is_featured")
            .is_("deleted_at", "null")
            .order("created_at", desc=True)
            .execute()
        )
        t_rows = t_res.data or []
        t_ids = [str(r["id"]) for r in t_rows]

        counts: Dict[str, int] = {}
        if t_ids:
            tt_res = (
                self.client.table("tournament_teams")
                .select("tournament_id")
                .in_("tournament_id", t_ids)
                .execute()
            )
            for r in (tt_res.data or []):
                tid = str(r["tournament_id"])
                counts[tid] = counts.get(tid, 0) + 1

        items = []
        for r in t_rows:
            tid = str(r["id"])
            status_val = (r.get("status") or "upcoming").lower()
            max_t = r.get("max_teams") or 8
            items.append({
                "id": tid,
                "title": r["title"],
                "sport": r["sport"],
                "status": status_val if status_val in ("live", "upcoming", "completed") else "upcoming",
                "isPublished": bool(r.get("is_published", False)),
                "isFeatured": bool(r.get("is_featured", False)),
                "enrolledTeamsCount": counts.get(tid, 0),
                "maxTeams": max_t,
                "bracketSize": infer_bracket_size(max_t, r.get("bracket_size")),
            })
        return items

    def create_tournament(self, organizer_id: str, payload: Dict[str, Any]) -> Dict[str, Any]:
        tourn_id = str(uuid.uuid4())
        max_t = payload.get("maxTeams", 8)
        b_size = infer_bracket_size(max_t, payload.get("bracketSize"))
        status_upper = (payload.get("status") or "upcoming").upper()

        prize_pool = payload.get("prizePoolEgp")
        show_prize = bool(payload.get("showPrizePool", False))
        if show_prize and (prize_pool is None or int(prize_pool) <= 0):
            raise HTTPException(
                status_code=http_status.HTTP_400_BAD_REQUEST,
                detail="Enter a positive prize pool amount (EGP) before enabling prize visibility on the website.",
            )

        show_fan_tickets = bool(payload.get("showFanTickets", False))
        fan_ticket_modalities = _clean_optional_str(payload.get("fanTicketModalities"))
        incoming_tickets = payload.get("fanTickets") or []
        _, _, validated_ticket_inserts = self._validate_ticket_sync([], incoming_tickets)
        if show_fan_tickets and not validated_ticket_inserts and not fan_ticket_modalities:
            raise HTTPException(
                status_code=http_status.HTTP_400_BAD_REQUEST,
                detail="Add at least one fan ticket tier or entry modality details before showing fan tickets on the website.",
            )

        record = {
            "id": tourn_id,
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
            "venue_details": {
                "name": payload.get("venue") or "",
                "pitch": payload.get("pitchName") or "",
            },
            "rules_summary": payload.get("rulesSummary") or "",
            "payment_instructions": payload.get("paymentInstructions") or "",
            "bracket_size": b_size,
            "max_teams": max_t,
            "entry_fee_egp": payload.get("entryFeeEgp", 0),
            "prize_pool_egp": int(prize_pool) if prize_pool is not None else None,
            "show_prize_pool": show_prize,
            "show_fan_tickets": show_fan_tickets,
            "show_ticket_capacity": bool(payload.get("showTicketCapacity", False)),
            "fan_ticket_modalities": fan_ticket_modalities,
            "points_win": max(0, int(payload.get("pointsWin", 3))),
            "points_draw": max(0, int(payload.get("pointsDraw", 1))),
            "points_loss": max(0, int(payload.get("pointsLoss", 0))),
            "category": "MEN",
            "organizer_id": organizer_id if is_valid_uuid(organizer_id) else None,
        }
        self.client.table("tournaments").insert(record).execute()

        # Insert fan ticket tiers into existing `tickets` table
        if validated_ticket_inserts:
            tk_rows = [
                {"tournament_id": tourn_id, **row}
                for row in validated_ticket_inserts
            ]
            self.client.table("tickets").insert(tk_rows).execute()

        # Insert text fan services
        fan_services = payload.get("fanServices") or []
        if fan_services:
            fs_rows = [
                {
                    "tournament_id": tourn_id,
                    "icon": fs.get("icon") or "",
                    "label": fs["label"].strip(),
                    "enabled": True,
                    "sort_order": idx,
                }
                for idx, fs in enumerate(fan_services)
                if fs.get("label") and fs["label"].strip()
            ]
            if fs_rows:
                self.client.table("tournament_fan_services").insert(fs_rows).execute()

        # Insert sponsors with description
        sponsors = payload.get("sponsors") or []
        if sponsors:
            sp_rows = [
                {
                    "tournament_id": tourn_id,
                    "name": sp["name"].strip(),
                    "badge": _clean_optional_str(sp.get("badge")),
                    "tier": sp.get("tier") or "Official Partner",
                    "logo_url": sp.get("logoUrl") or "",
                    "tagline": sp.get("tagline") or sp.get("description") or "",
                    "description": sp.get("description") or sp.get("tagline") or "",
                    "sort_order": idx,
                }
                for idx, sp in enumerate(sponsors)
                if sp.get("name") and sp["name"].strip()
            ]
            if sp_rows:
                self.client.table("tournament_sponsors").insert(sp_rows).execute()

        return self.get_tournament_setup(tourn_id)

    def get_tournament_setup(self, tournament_id: str) -> Dict[str, Any]:
        row = self._get_tournament_row(tournament_id)
        venue, pitch = self._extract_venue_pitch(row)

        fs_res = (
            self.client.table("tournament_fan_services")
            .select("id, icon, label, enabled, sort_order")
            .eq("tournament_id", tournament_id)
            .order("sort_order")
            .execute()
        )
        fan_services = [
            {
                "id": str(fs["id"]),
                "icon": fs.get("icon") or "",
                "label": fs["label"],
                "enabled": fs.get("enabled", True),
            }
            for fs in (fs_res.data or [])
        ]

        sp_res = (
            self.client.table("tournament_sponsors")
            .select("id, name, badge, tier, logo_url, tagline, description, sort_order")
            .eq("tournament_id", tournament_id)
            .order("sort_order")
            .execute()
        )
        sponsors = [
            {
                "id": str(sp["id"]),
                "name": sp["name"],
                "badge": _clean_optional_str(sp.get("badge")),
                "tier": sp.get("tier") or "Official Partner",
                "logoUrl": sp.get("logo_url") or "",
                "tagline": _clean_optional_str(sp.get("description")) or _clean_optional_str(sp.get("tagline")),
                "description": _clean_optional_str(sp.get("description")) or _clean_optional_str(sp.get("tagline")),
            }
            for sp in (sp_res.data or [])
        ]

        tt_res = (
            self.client.table("tournament_teams")
            .select("id")
            .eq("tournament_id", tournament_id)
            .execute()
        )

        tk_res = (
            self.client.table("tickets")
            .select("id, tier, price_egp, description, total_capacity, sold_count, status, sort_order")
            .eq("tournament_id", tournament_id)
            .order("sort_order")
            .order("id")
            .execute()
        )
        fan_tickets = [self._map_ticket_row(tk) for tk in (tk_res.data or [])]

        status_val = (row.get("status") or "upcoming").lower()
        max_t = row.get("max_teams") or 8

        return {
            "id": str(row["id"]),
            "title": row["title"],
            "sport": row["sport"],
            "universityLeague": row.get("league") or "",
            "status": status_val if status_val in ("live", "upcoming", "completed") else "upcoming",
            "startDate": _clean_optional_str(row.get("start_date")),
            "endDate": _clean_optional_str(row.get("end_date")),
            "venue": venue,
            "pitchName": pitch,
            "city": _clean_optional_str(row.get("city")),
            "coverImageUrl": _clean_optional_str(row.get("cover_image_url")),
            "isPublished": bool(row.get("is_published", False)),
            "isFeatured": bool(row.get("is_featured", False)),
            "maxTeams": max_t,
            "enrolledTeamsCount": len(tt_res.data or []),
            "entryFeeEgp": row.get("entry_fee_egp") or 0,
            "prizePoolEgp": row.get("prize_pool_egp"),
            "showPrizePool": bool(row.get("show_prize_pool", False)),
            "showFanTickets": bool(row.get("show_fan_tickets", False)),
            "showTicketCapacity": bool(row.get("show_ticket_capacity", False)),
            "fanTicketModalities": _clean_optional_str(row.get("fan_ticket_modalities")),
            "fanTickets": fan_tickets,
            "pointsWin": int(row["points_win"]) if row.get("points_win") is not None else 3,
            "pointsDraw": int(row["points_draw"]) if row.get("points_draw") is not None else 1,
            "pointsLoss": int(row["points_loss"]) if row.get("points_loss") is not None else 0,
            "paymentInstructions": row.get("payment_instructions") or "",
            "bracketSize": infer_bracket_size(max_t, row.get("bracket_size")),
            "rules": {
                "summary": row.get("rules_summary") or "",
            },
            "sponsors": sponsors,
            "fanServices": fan_services,
        }

    def update_tournament_setup(
        self, tournament_id: str, updates: Dict[str, Any]
    ) -> Dict[str, Any]:
        existing = self._get_tournament_row(tournament_id)
        db_updates: Dict[str, Any] = {}

        if "title" in updates and updates["title"] is not None:
            db_updates["title"] = updates["title"].strip()
        if "sport" in updates and updates["sport"] is not None:
            db_updates["sport"] = updates["sport"]
        if "universityLeague" in updates and updates["universityLeague"] is not None:
            db_updates["league"] = updates["universityLeague"]
        if "status" in updates and updates["status"] is not None:
            db_updates["status"] = updates["status"].upper()
        if "startDate" in updates:
            db_updates["start_date"] = parse_iso_datetime(updates["startDate"])
        if "endDate" in updates:
            db_updates["end_date"] = parse_iso_datetime(updates["endDate"])
        if "city" in updates:
            db_updates["city"] = _clean_optional_str(updates["city"])
        if "coverImageUrl" in updates:
            db_updates["cover_image_url"] = _clean_optional_str(updates["coverImageUrl"])
        if "venue" in updates or "pitchName" in updates:
            cur_v, cur_p = self._extract_venue_pitch(existing)
            new_v = updates.get("venue", cur_v)
            new_p = updates.get("pitchName", cur_p)
            db_updates["venue_name"] = new_v
            db_updates["pitch_name"] = new_p
            db_updates["venue_details"] = {"name": new_v, "pitch": new_p}
        if "maxTeams" in updates and updates["maxTeams"] is not None:
            db_updates["max_teams"] = updates["maxTeams"]
        if "entryFeeEgp" in updates and updates["entryFeeEgp"] is not None:
            db_updates["entry_fee_egp"] = updates["entryFeeEgp"]
        if "prizePoolEgp" in updates or "showPrizePool" in updates:
            effective_prize = (
                updates["prizePoolEgp"]
                if "prizePoolEgp" in updates
                else existing.get("prize_pool_egp")
            )
            effective_show = (
                bool(updates["showPrizePool"])
                if ("showPrizePool" in updates and updates["showPrizePool"] is not None)
                else bool(existing.get("show_prize_pool", False))
            )
            if effective_show and (effective_prize is None or int(effective_prize) <= 0):
                raise HTTPException(
                    status_code=http_status.HTTP_400_BAD_REQUEST,
                    detail="Enter a positive prize pool amount (EGP) before enabling prize visibility on the website.",
                )
            if "prizePoolEgp" in updates:
                db_updates["prize_pool_egp"] = (
                    int(effective_prize) if effective_prize is not None else None
                )
            if "showPrizePool" in updates and updates["showPrizePool"] is not None:
                db_updates["show_prize_pool"] = effective_show
        if "paymentInstructions" in updates and updates["paymentInstructions"] is not None:
            db_updates["payment_instructions"] = updates["paymentInstructions"]

        if "rulesSummary" in updates and updates["rulesSummary"] is not None:
            db_updates["rules_summary"] = updates["rulesSummary"]
        elif isinstance(updates.get("rules"), dict) and "summary" in updates["rules"]:
            db_updates["rules_summary"] = updates["rules"]["summary"]

        # Pre-validate fan ticket sync & visibility BEFORE writing any tournament updates
        ticket_sync_plan: Optional[Tuple[List[str], List[Tuple[str, Dict[str, Any]]], List[Dict[str, Any]]]] = None
        if (
            "fanTickets" in updates
            or "showFanTickets" in updates
            or "fanTicketModalities" in updates
        ):
            existing_tk_res = (
                self.client.table("tickets")
                .select("id, tier, sold_count, total_capacity")
                .eq("tournament_id", tournament_id)
                .execute()
            )
            existing_tk_rows = existing_tk_res.data or []

            if "fanTickets" in updates and updates["fanTickets"] is not None:
                ticket_sync_plan = self._validate_ticket_sync(
                    existing_tk_rows, updates["fanTickets"]
                )
                effective_tiers_count = len(ticket_sync_plan[1]) + len(ticket_sync_plan[2])
            else:
                effective_tiers_count = len(existing_tk_rows)

            effective_show_tickets = (
                bool(updates["showFanTickets"])
                if ("showFanTickets" in updates and updates["showFanTickets"] is not None)
                else bool(existing.get("show_fan_tickets", False))
            )
            effective_modalities = (
                _clean_optional_str(updates["fanTicketModalities"])
                if "fanTicketModalities" in updates
                else _clean_optional_str(existing.get("fan_ticket_modalities"))
            )
            if effective_show_tickets and effective_tiers_count == 0 and not effective_modalities:
                raise HTTPException(
                    status_code=http_status.HTTP_400_BAD_REQUEST,
                    detail="Add at least one fan ticket tier or entry modality details before showing fan tickets on the website.",
                )

            if "showFanTickets" in updates and updates["showFanTickets"] is not None:
                db_updates["show_fan_tickets"] = effective_show_tickets
            if "fanTicketModalities" in updates:
                db_updates["fan_ticket_modalities"] = effective_modalities

        if "showTicketCapacity" in updates and updates["showTicketCapacity"] is not None:
            db_updates["show_ticket_capacity"] = bool(updates["showTicketCapacity"])

        scoring_rules_changed = False
        for api_key, db_col, default_val in (
            ("pointsWin", "points_win", 3),
            ("pointsDraw", "points_draw", 1),
            ("pointsLoss", "points_loss", 0),
        ):
            if api_key in updates and updates[api_key] is not None:
                new_val = max(0, int(updates[api_key]))
                old_val = int(existing[db_col]) if existing.get(db_col) is not None else default_val
                db_updates[db_col] = new_val
                if new_val != old_val:
                    scoring_rules_changed = True

        if db_updates:
            self.client.table("tournaments").update(db_updates).eq("id", tournament_id).execute()

        if scoring_rules_changed:
            self._recalculate_tournament_standings(tournament_id)

        # Execute safe in-place fan ticket sync (never deletes sold tiers, never overwrites sold_count)
        if ticket_sync_plan is not None:
            removable_ids, updates_list, inserts_list = ticket_sync_plan
            if removable_ids:
                (
                    self.client.table("tickets")
                    .delete()
                    .in_("id", removable_ids)
                    .eq("tournament_id", tournament_id)
                    .execute()
                )
            for tid_str, upd_fields in updates_list:
                (
                    self.client.table("tickets")
                    .update(upd_fields)
                    .eq("id", tid_str)
                    .eq("tournament_id", tournament_id)
                    .execute()
                )
            if inserts_list:
                tk_rows = [
                    {"tournament_id": tournament_id, **row}
                    for row in inserts_list
                ]
                self.client.table("tickets").insert(tk_rows).execute()

        # Route visibility changes through atomic RPC so unpublishing clears is_featured safely
        if "isPublished" in updates and updates["isPublished"] is not None:
            self.set_tournament_visibility(tournament_id, bool(updates["isPublished"]))

        # Replace fan services if provided
        if "fanServices" in updates and updates["fanServices"] is not None:
            self.client.table("tournament_fan_services").delete().eq("tournament_id", tournament_id).execute()
            fs_rows = [
                {
                    "tournament_id": tournament_id,
                    "icon": fs.get("icon") or "",
                    "label": fs["label"].strip(),
                    "enabled": True,
                    "sort_order": idx,
                }
                for idx, fs in enumerate(updates["fanServices"])
                if fs.get("label") and fs["label"].strip()
            ]
            if fs_rows:
                self.client.table("tournament_fan_services").insert(fs_rows).execute()

        # Replace sponsors if provided
        if "sponsors" in updates and updates["sponsors"] is not None:
            self.client.table("tournament_sponsors").delete().eq("tournament_id", tournament_id).execute()
            sp_rows = [
                {
                    "tournament_id": tournament_id,
                    "name": sp["name"].strip(),
                    "badge": _clean_optional_str(sp.get("badge")),
                    "tier": sp.get("tier") or "Official Partner",
                    "logo_url": sp.get("logoUrl") or "",
                    "tagline": sp.get("tagline") or sp.get("description") or "",
                    "description": sp.get("description") or sp.get("tagline") or "",
                    "sort_order": idx,
                }
                for idx, sp in enumerate(updates["sponsors"])
                if sp.get("name") and sp["name"].strip()
            ]
            if sp_rows:
                self.client.table("tournament_sponsors").insert(sp_rows).execute()

        return self.get_tournament_setup(tournament_id)

    def delete_tournament(self, tournament_id: str) -> bool:
        self._get_tournament_row(tournament_id)
        self.client.table("tournaments").update({
            "deleted_at": datetime.now(timezone.utc).isoformat(),
            "is_published": False,
            "is_featured": False,
        }).eq("id", tournament_id).execute()
        return True

    def set_tournament_visibility(
        self, tournament_id: str, is_published: bool
    ) -> Dict[str, Any]:
        if not is_valid_uuid(tournament_id):
            raise HTTPException(
                status_code=http_status.HTTP_404_NOT_FOUND,
                detail="Tournament not found",
            )
        res = self.client.rpc(
            "rpc_set_tournament_visibility",
            {
                "p_tournament_id": str(tournament_id),
                "p_is_published": bool(is_published),
            },
        ).execute()
        data = res.data if isinstance(res.data, dict) else {}
        rpc_status = data.get("status")
        if rpc_status == "not_found":
            raise HTTPException(
                status_code=http_status.HTTP_404_NOT_FOUND,
                detail="Tournament not found",
            )
        if rpc_status != "ok":
            raise HTTPException(
                status_code=http_status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to update tournament visibility.",
            )
        return {
            "tournamentId": str(data.get("tournament_id") or tournament_id),
            "isPublished": bool(data.get("is_published", False)),
            "isFeatured": bool(data.get("is_featured", False)),
        }

    def set_featured_tournament(
        self, tournament_id: Optional[str]
    ) -> Dict[str, Any]:
        if tournament_id is not None and not is_valid_uuid(tournament_id):
            raise HTTPException(
                status_code=http_status.HTTP_404_NOT_FOUND,
                detail="Tournament not found",
            )
        res = self.client.rpc(
            "rpc_set_featured_tournament",
            {
                "p_tournament_id": str(tournament_id) if tournament_id is not None else None,
            },
        ).execute()
        data = res.data if isinstance(res.data, dict) else {}
        rpc_status = data.get("status")
        if rpc_status == "not_found":
            raise HTTPException(
                status_code=http_status.HTTP_404_NOT_FOUND,
                detail="Tournament not found",
            )
        if rpc_status == "not_published":
            raise HTTPException(
                status_code=http_status.HTTP_400_BAD_REQUEST,
                detail="Publish the tournament before featuring it on the website.",
            )
        if rpc_status == "cleared":
            return {
                "tournamentId": None,
                "isFeatured": False,
            }
        if rpc_status != "ok":
            raise HTTPException(
                status_code=http_status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to update featured tournament.",
            )
        return {
            "tournamentId": str(data.get("tournament_id") or tournament_id),
            "isFeatured": True,
        }

    # ------------------------------------------
    # TOURNAMENTS STUDIO: BRACKET SETUP
    # ------------------------------------------
    def get_tournament_bracket(self, tournament_id: str) -> Dict[str, Any]:
        row = self._get_tournament_row(tournament_id)
        bracket_size = infer_bracket_size(row.get("max_teams") or 8, row.get("bracket_size"))
        assigned_teams = self._get_approved_enrolled_team_slots(tournament_id)

        m_res = (
            self.client.table("matches")
            .select("id, match_number, label, team_a_id, team_b_id")
            .eq("tournament_id", tournament_id)
            .eq("match_type", "KNOCKOUT")
            .eq("is_third_place", False)
            .eq("round_number", 1)
            .order("match_number")
            .execute()
        )
        r1_rows = m_res.data or []
        tp_res = (
            self.client.table("matches")
            .select("id")
            .eq("tournament_id", tournament_id)
            .eq("match_type", "KNOCKOUT")
            .eq("is_third_place", True)
            .limit(1)
            .execute()
        )
        _, _, prefix, r1_count = round_config_for_bracket(bracket_size)[0]

        by_num = {r.get("match_number"): r for r in r1_rows}
        bracket_matches = []
        for idx in range(1, r1_count + 1):
            m = by_num.get(idx)
            bracket_matches.append({
                "id": str(m["id"]) if m else None,
                "matchNumber": idx,
                "label": (m.get("label") if m else None) or f"{prefix} {idx}",
                "teamAId": str(m["team_a_id"]) if (m and m.get("team_a_id")) else None,
                "teamBId": str(m["team_b_id"]) if (m and m.get("team_b_id")) else None,
            })

        return {
            "tournamentId": tournament_id,
            "bracketSize": bracket_size,
            "includeThirdPlace": bool(tp_res.data),
            "assignedTeams": assigned_teams,
            "bracketMatches": bracket_matches,
        }

    def save_tournament_bracket(
        self,
        tournament_id: str,
        bracket_size: int,
        bracket_matches: List[Dict[str, Any]],
        include_third_place: bool = False,
    ) -> Dict[str, Any]:
        row = self._get_tournament_row(tournament_id)
        venue, pitch = self._extract_venue_pitch(row)
        default_venue = f"{venue} — {pitch}" if (venue and pitch) else venue

        approved_ids = self._get_approved_enrolled_team_ids(tournament_id)
        for m in bracket_matches:
            raw_a = m.get("teamAId")
            raw_b = m.get("teamBId")
            ta = str(raw_a).strip() if raw_a else None
            tb = str(raw_b).strip() if raw_b else None
            if ta and (not is_valid_uuid(ta) or ta not in approved_ids):
                raise HTTPException(
                    status_code=http_status.HTTP_400_BAD_REQUEST,
                    detail="Only approved enrolled teams can be placed in the knockout bracket.",
                )
            if tb and (not is_valid_uuid(tb) or tb not in approved_ids):
                raise HTTPException(
                    status_code=http_status.HTTP_400_BAD_REQUEST,
                    detail="Only approved enrolled teams can be placed in the knockout bracket.",
                )
            if ta and tb and ta == tb:
                raise HTTPException(
                    status_code=http_status.HTTP_400_BAD_REQUEST,
                    detail="Team A and Team B cannot be the same team in a bracket match.",
                )

        # Fetch existing KNOCKOUT matches ONLY (never touch GROUP matches)
        existing_res = (
            self.client.table("matches")
            .select("id, round_number, match_number, is_third_place, status, team_a_id, team_b_id")
            .eq("tournament_id", tournament_id)
            .eq("match_type", "KNOCKOUT")
            .execute()
        )
        existing_rows = existing_res.data or []
        existing_by_pos: Dict[Tuple[int, int], Dict[str, Any]] = {}
        existing_tp: Optional[Dict[str, Any]] = None
        for r in existing_rows:
            if r.get("is_third_place"):
                existing_tp = r
            elif r.get("round_number") and r.get("match_number"):
                existing_by_pos[(r["round_number"], r["match_number"])] = r

        rounds_cfg = round_config_for_bracket(bracket_size)

        node_ids: Dict[Tuple[int, int], str] = {}
        for r_num, _, _, m_count in rounds_cfg:
            for m_num in range(1, m_count + 1):
                ex = existing_by_pos.get((r_num, m_num))
                node_ids[(r_num, m_num)] = str(ex["id"]) if ex else str(uuid.uuid4())

        # Check stale main bracket matches (e.g., shrinking 16 -> 8)
        valid_ids = set(node_ids.values())
        stale_rows = [r for r in existing_by_pos.values() if str(r["id"]) not in valid_ids]
        if any(str(r.get("status") or "").upper() == "COMPLETED" for r in stale_rows):
            raise HTTPException(
                status_code=http_status.HTTP_409_CONFLICT,
                detail="Cannot shrink bracket while removed knockout matches are already completed.",
            )
        if not include_third_place and existing_tp and str(existing_tp.get("status") or "").upper() == "COMPLETED":
            raise HTTPException(
                status_code=http_status.HTTP_409_CONFLICT,
                detail="Cannot remove a Third Place match that is already completed.",
            )

        r1_input_by_num = {m["matchNumber"]: m for m in bracket_matches}
        for m_num in range(1, rounds_cfg[0][3] + 1):
            ex_r1 = existing_by_pos.get((1, m_num))
            if ex_r1 and str(ex_r1.get("status") or "").upper() == "COMPLETED":
                inp = r1_input_by_num.get(m_num, {})
                new_a = str(inp["teamAId"]).strip() if inp.get("teamAId") else None
                new_b = str(inp["teamBId"]).strip() if inp.get("teamBId") else None
                old_a = str(ex_r1["team_a_id"]) if ex_r1.get("team_a_id") else None
                old_b = str(ex_r1["team_b_id"]) if ex_r1.get("team_b_id") else None
                if new_a != old_a or new_b != old_b:
                    raise HTTPException(
                        status_code=http_status.HTTP_409_CONFLICT,
                        detail=f"Revert completed match {ex_r1.get('id')} before changing its assigned teams.",
                    )

        # Update bracket_size on tournament
        self.client.table("tournaments").update({"bracket_size": bracket_size}).eq(
            "id", tournament_id
        ).execute()

        # Remove stale main bracket matches
        stale_ids = [str(r["id"]) for r in stale_rows]
        if stale_ids:
            self.client.table("matches").delete().in_("id", stale_ids).execute()

        # Create/update or remove Third Place match BEFORE semi-finals so loser_next_match_id FK is valid
        tp_id: Optional[str] = None
        final_round_num = len(rounds_cfg)
        if include_third_place:
            tp_id = str(existing_tp["id"]) if existing_tp else str(uuid.uuid4())
            if existing_tp:
                self.client.table("matches").update({
                    "stage": "Third Place",
                    "label": "3RD PLACE",
                    "round_number": final_round_num,
                    "match_number": 2,
                    "bracket_slot": 2,
                    "is_third_place": True,
                    "match_type": "KNOCKOUT",
                    "group_id": None,
                    "placeholder_team_a": "Loser SF 1",
                    "placeholder_team_b": "Loser SF 2",
                    "next_match_id": None,
                    "next_match_slot": None,
                    "loser_next_match_id": None,
                    "loser_next_match_slot": None,
                }).eq("id", tp_id).execute()
            else:
                self.client.table("matches").insert({
                    "id": tp_id,
                    "tournament_id": tournament_id,
                    "match_type": "KNOCKOUT",
                    "group_id": None,
                    "is_third_place": True,
                    "stage": "Third Place",
                    "label": "3RD PLACE",
                    "round_number": final_round_num,
                    "match_number": 2,
                    "bracket_slot": 2,
                    "status": "SCHEDULED",
                    "team_a_id": None,
                    "team_b_id": None,
                    "placeholder_team_a": "Loser SF 1",
                    "placeholder_team_b": "Loser SF 2",
                    "next_match_id": None,
                    "next_match_slot": None,
                    "loser_next_match_id": None,
                    "loser_next_match_slot": None,
                    "venue_text": default_venue,
                }).execute()
        elif existing_tp:
            # Clear loser_next_match_id references before removing Third Place match
            (
                self.client.table("matches")
                .update({"loser_next_match_id": None, "loser_next_match_slot": None})
                .eq("tournament_id", tournament_id)
                .eq("loser_next_match_id", str(existing_tp["id"]))
                .execute()
            )
            self.client.table("matches").delete().eq("id", str(existing_tp["id"])).execute()

        # Upsert from final round down to round 1 so FK next_match_id is always valid
        semi_final_round_num = final_round_num - 1
        for r_num, stage_title, prefix, m_count in reversed(rounds_cfg):
            is_final = prefix == "FINAL"
            is_semi = r_num == semi_final_round_num and m_count == 2
            for m_num in range(1, m_count + 1):
                mid = node_ids[(r_num, m_num)]
                label = "FINAL" if is_final else f"{prefix} {m_num}"

                next_match_id = None
                next_match_slot = None
                if not is_final:
                    parent_m_num = (m_num + 1) // 2
                    next_match_id = node_ids.get((r_num + 1, parent_m_num))
                    next_match_slot = "TEAM_A" if (m_num % 2 == 1) else "TEAM_B"

                loser_next_match_id = tp_id if (is_semi and include_third_place and tp_id) else None
                loser_next_match_slot = (
                    ("TEAM_A" if m_num == 1 else "TEAM_B")
                    if loser_next_match_id
                    else None
                )

                if r_num == 1:
                    inp = r1_input_by_num.get(m_num, {})
                    team_a_id = str(inp["teamAId"]).strip() if inp.get("teamAId") else None
                    team_b_id = str(inp["teamBId"]).strip() if inp.get("teamBId") else None
                    placeholder_a = "TBD (Seed A)"
                    placeholder_b = "TBD (Seed B)"
                else:
                    prev_prefix = rounds_cfg[r_num - 2][2]
                    placeholder_a = f"Winner {prev_prefix} {m_num * 2 - 1}"
                    placeholder_b = f"Winner {prev_prefix} {m_num * 2}"
                    team_a_id = None
                    team_b_id = None

                if (r_num, m_num) in existing_by_pos:
                    upd: Dict[str, Any] = {
                        "stage": stage_title,
                        "label": label,
                        "match_type": "KNOCKOUT",
                        "group_id": None,
                        "bracket_slot": m_num,
                        "is_third_place": False,
                        "next_match_id": next_match_id,
                        "next_match_slot": next_match_slot,
                        "loser_next_match_id": loser_next_match_id,
                        "loser_next_match_slot": loser_next_match_slot,
                        "placeholder_team_a": placeholder_a,
                        "placeholder_team_b": placeholder_b,
                    }
                    if r_num == 1 and str(existing_by_pos[(r_num, m_num)].get("status") or "").upper() != "COMPLETED":
                        upd["team_a_id"] = team_a_id
                        upd["team_b_id"] = team_b_id
                    self.client.table("matches").update(upd).eq("id", mid).execute()
                else:
                    self.client.table("matches").insert({
                        "id": mid,
                        "tournament_id": tournament_id,
                        "match_type": "KNOCKOUT",
                        "group_id": None,
                        "is_third_place": False,
                        "stage": stage_title,
                        "label": label,
                        "round_number": r_num,
                        "match_number": m_num,
                        "bracket_slot": m_num,
                        "status": "SCHEDULED",
                        "team_a_id": team_a_id,
                        "team_b_id": team_b_id,
                        "placeholder_team_a": placeholder_a,
                        "placeholder_team_b": placeholder_b,
                        "next_match_id": next_match_id,
                        "next_match_slot": next_match_slot,
                        "loser_next_match_id": loser_next_match_id,
                        "loser_next_match_slot": loser_next_match_slot,
                        "venue_text": default_venue,
                    }).execute()

        return self.get_tournament_bracket(tournament_id)

    # ------------------------------------------
    # TOURNAMENTS STUDIO: TOURNAMENT ORGANIZATION (SCHEDULE)
    # ------------------------------------------
    def get_tournament_schedule(self, tournament_id: str) -> Dict[str, Any]:
        row = self._get_tournament_row(tournament_id)
        venue, pitch = self._extract_venue_pitch(row)
        default_venue = f"{venue} — {pitch}" if (venue and pitch) else venue

        m_res = (
            self.client.table("matches")
            .select(
                "id, match_type, stage, label, round_number, match_number, team_a_id, team_b_id, "
                "placeholder_team_a, placeholder_team_b, scheduled_time, scheduled_end_time, venue_text"
            )
            .eq("tournament_id", tournament_id)
            .order("match_type")
            .order("round_number")
            .order("match_number")
            .execute()
        )
        m_rows = m_res.data or []
        if not m_rows:
            return {
                "tournamentId": tournament_id,
                "defaultVenue": default_venue,
                "matches": [],
            }

        team_ids = list({
            str(tid)
            for m in m_rows
            for tid in (m.get("team_a_id"), m.get("team_b_id"))
            if tid
        })
        team_names: Dict[str, str] = {}
        if team_ids:
            t_res = self.client.table("teams").select("id, name").in_("id", team_ids).execute()
            team_names = {str(t["id"]): t["name"] for t in (t_res.data or [])}

        items = []
        for m in m_rows:
            date_part, start_part = split_iso_date_time(m.get("scheduled_time"))
            _, end_part = split_iso_date_time(m.get("scheduled_end_time"))
            items.append({
                "matchId": str(m["id"]),
                "stage": m["stage"],
                "label": m.get("label") or f"M{m.get('match_number')}",
                "teamAName": team_names.get(str(m.get("team_a_id"))) or m.get("placeholder_team_a") or "TBD",
                "teamBName": team_names.get(str(m.get("team_b_id"))) or m.get("placeholder_team_b") or "TBD",
                "date": date_part,
                "startTime": start_part,
                "endTime": end_part,
                "venue": m.get("venue_text") or default_venue,
            })

        return {
            "tournamentId": tournament_id,
            "defaultVenue": default_venue,
            "matches": items,
        }

    def save_tournament_schedule(
        self, tournament_id: str, schedules: List[Dict[str, Any]]
    ) -> Dict[str, Any]:
        self._get_tournament_row(tournament_id)
        for s in schedules:
            mid = s.get("matchId")
            if not is_valid_uuid(mid):
                continue
            start_iso = parse_iso_datetime(s.get("date"), s.get("startTime"))
            end_iso = parse_iso_datetime(s.get("date"), s.get("endTime"))
            if start_iso and end_iso and end_iso <= start_iso:
                raise HTTPException(
                    status_code=http_status.HTTP_400_BAD_REQUEST,
                    detail=f"Finish time must be after start time for match {mid}",
                )
            self.client.table("matches").update({
                "scheduled_time": start_iso,
                "scheduled_end_time": end_iso,
                "venue_text": (s.get("venue") or "").strip(),
            }).eq("id", mid).eq("tournament_id", tournament_id).execute()

        return self.get_tournament_schedule(tournament_id)

    # ------------------------------------------
    # MANAGE TEAMS & SAME-UNIVERSITY ROSTERS
    # ------------------------------------------
    def list_organizer_teams(
        self,
        university: Optional[str] = None,
        search: Optional[str] = None,
        sport: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        uni_map = self._get_university_map()
        query = (
            self.client.table("teams")
            .select("id, name, short_code, sport, color, university_id, created_at")
            .is_("deleted_at", "null")
            .order("created_at", desc=True)
        )
        if sport:
            query = query.ilike("sport", sport.strip())

        if university and university.upper() != "ALL":
            if is_valid_uuid(university):
                query = query.eq("university_id", university)
            else:
                matched_ids = [uid for uid, uname in uni_map.items() if uname.lower() == university.strip().lower()]
                if not matched_ids:
                    return []
                query = query.in_("university_id", matched_ids)

        res = query.execute()
        team_rows = res.data or []
        if search and search.strip():
            q = search.strip().lower()
            team_rows = [
                t for t in team_rows
                if q in t["name"].lower()
                or q in (t.get("short_code") or "").lower()
                or q in uni_map.get(str(t.get("university_id") or ""), "").lower()
            ]

        team_ids = [str(t["id"]) for t in team_rows]
        members_by_team: Dict[str, List[str]] = {}
        captain_by_team: Dict[str, str] = {}
        if team_ids:
            m_res = (
                self.client.table("team_members")
                .select("team_id, user_id, role")
                .in_("team_id", team_ids)
                .eq("status", "ACTIVE")
                .execute()
            )
            for m in (m_res.data or []):
                tid = str(m["team_id"])
                uid = str(m["user_id"])
                members_by_team.setdefault(tid, []).append(uid)
                if (m.get("role") or "").upper() == "CAPTAIN":
                    captain_by_team[tid] = uid

        return [
            {
                "id": str(t["id"]),
                "name": t["name"],
                "code": (t.get("short_code") or t["name"][:3]).upper(),
                "university": uni_map.get(str(t.get("university_id") or ""), "University"),
                "sport": t["sport"],
                "color": t.get("color") or "#A60E13",
                "createdAt": str(t.get("created_at") or "")[:10],
                "captainPlayerId": captain_by_team.get(str(t["id"])),
                "playerIds": members_by_team.get(str(t["id"]), []),
                "playerCount": len(members_by_team.get(str(t["id"]), [])),
            }
            for t in team_rows
        ]

    def create_organizer_team(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        uni_id, uni_name = self._resolve_university_id(payload["university"])
        team_id = str(uuid.uuid4())
        name = payload["name"].strip()
        code = (payload.get("code") or name[:3]).strip().upper()[:10]
        color = payload.get("color") or "#A60E13"

        self.client.table("teams").insert({
            "id": team_id,
            "name": name,
            "short_code": code,
            "sport": payload["sport"],
            "color": color,
            "university_id": uni_id,
            "category": "MEN",
        }).execute()

        return {
            "id": team_id,
            "name": name,
            "code": code,
            "university": uni_name,
            "sport": payload["sport"],
            "color": color,
            "createdAt": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
            "captainPlayerId": None,
            "playerIds": [],
            "playerCount": 0,
        }

    def delete_organizer_team(self, team_id: str) -> bool:
        if not is_valid_uuid(team_id):
            raise HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail="Team not found")
        self.client.table("teams").update({
            "deleted_at": datetime.now(timezone.utc).isoformat()
        }).eq("id", team_id).execute()
        return True

    def get_team_roster(self, team_id: str) -> Dict[str, Any]:
        if not is_valid_uuid(team_id):
            raise HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail="Team not found")

        t_res = (
            self.client.table("teams")
            .select("id, name, university_id")
            .eq("id", team_id)
            .is_("deleted_at", "null")
            .limit(1)
            .execute()
        )
        if not t_res.data:
            raise HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail="Team not found")

        team = t_res.data[0]
        uni_map = self._get_university_map()
        uni_name = uni_map.get(str(team.get("university_id") or ""), "University")

        m_res = (
            self.client.table("team_members")
            .select("user_id, role, jersey_number, position")
            .eq("team_id", team_id)
            .eq("status", "ACTIVE")
            .execute()
        )
        members = m_res.data or []
        user_ids = [str(m["user_id"]) for m in members]
        captain_id = next(
            (str(m["user_id"]) for m in members if (m.get("role") or "").upper() == "CAPTAIN"),
            None,
        )

        players: List[Dict[str, Any]] = []
        if user_ids:
            u_res = (
                self.client.table("users")
                .select("id, full_name, first_name, last_name, faculty, student_academic_id, verification_status")
                .in_("id", user_ids)
                .is_("deleted_at", "null")
                .execute()
            )
            p_res = (
                self.client.table("athlete_profiles")
                .select("user_id, default_jersey_number, primary_position, sports")
                .in_("user_id", user_ids)
                .execute()
            )
            users_by_id = {str(u["id"]): u for u in (u_res.data or [])}
            profiles_by_id = {str(p["user_id"]): p for p in (p_res.data or [])}

            for m in members:
                uid = str(m["user_id"])
                u = users_by_id.get(uid)
                if not u:
                    continue
                prof = profiles_by_id.get(uid, {})
                sports = prof.get("sports") or []
                v_status = (u.get("verification_status") or "PENDING").upper()
                players.append({
                    "id": uid,
                    "name": u.get("full_name") or f"{u.get('first_name', '')} {u.get('last_name', '')}".strip(),
                    "university": uni_name,
                    "faculty": u.get("faculty") or "",
                    "sport": sports[0] if sports else "Football",
                    "position": m.get("position") or prof.get("primary_position") or "Player",
                    "jerseyNumber": m.get("jersey_number") or prof.get("default_jersey_number") or 0,
                    "studentAcademicId": u.get("student_academic_id") or "",
                    "avatarUrl": STANDARD_ATHLETE_AVATAR,
                    "verificationStatus": "verified" if v_status == "VERIFIED" else "pending",
                    "otherTeamNames": [],
                })

        return {
            "teamId": team_id,
            "teamName": team["name"],
            "university": uni_name,
            "captainPlayerId": captain_id,
            "players": players,
        }

    def list_university_players(
        self,
        university: str,
        search: Optional[str] = None,
        page: int = 1,
        limit: int = 30,
    ) -> Dict[str, Any]:
        uni_id, uni_name = self._resolve_university_id(university)

        u_res = (
            self.client.table("users")
            .select("id, full_name, first_name, last_name, faculty, student_academic_id, verification_status, roles")
            .eq("university_id", uni_id)
            .is_("deleted_at", "null")
            .execute()
        )
        rows = u_res.data or []

        # Keep athlete accounts (or accounts without organizer-only roles)
        athlete_rows = [
            u for u in rows
            if "ATHLETE" in [str(r).upper() for r in (u.get("roles") or [])] or not u.get("roles")
        ]

        user_ids = [str(u["id"]) for u in athlete_rows]
        profiles_by_id: Dict[str, Dict[str, Any]] = {}
        teams_by_user: Dict[str, List[str]] = {}

        if user_ids:
            p_res = (
                self.client.table("athlete_profiles")
                .select("user_id, default_jersey_number, primary_position, sports")
                .in_("user_id", user_ids)
                .execute()
            )
            profiles_by_id = {str(p["user_id"]): p for p in (p_res.data or [])}

            tm_res = (
                self.client.table("team_members")
                .select("user_id, team_id")
                .in_("user_id", user_ids)
                .eq("status", "ACTIVE")
                .execute()
            )
            active_team_ids = list({str(m["team_id"]) for m in (tm_res.data or [])})
            team_name_map: Dict[str, str] = {}
            if active_team_ids:
                t_res = (
                    self.client.table("teams")
                    .select("id, name")
                    .in_("id", active_team_ids)
                    .is_("deleted_at", "null")
                    .execute()
                )
                team_name_map = {str(t["id"]): t["name"] for t in (t_res.data or [])}

            for m in (tm_res.data or []):
                tname = team_name_map.get(str(m["team_id"]))
                if tname:
                    teams_by_user.setdefault(str(m["user_id"]), []).append(tname)

        candidates: List[Dict[str, Any]] = []
        q = (search or "").strip().lower()
        for u in athlete_rows:
            uid = str(u["id"])
            prof = profiles_by_id.get(uid, {})
            full_name = u.get("full_name") or f"{u.get('first_name', '')} {u.get('last_name', '')}".strip()
            faculty = u.get("faculty") or ""
            position = prof.get("primary_position") or "Player"
            academic_id = u.get("student_academic_id") or ""

            if q and not (
                q in full_name.lower()
                or q in faculty.lower()
                or q in position.lower()
                or q in academic_id.lower()
            ):
                continue

            sports = prof.get("sports") or []
            v_status = (u.get("verification_status") or "PENDING").upper()
            candidates.append({
                "id": uid,
                "name": full_name,
                "university": uni_name,
                "faculty": faculty,
                "sport": sports[0] if sports else "Football",
                "position": position,
                "jerseyNumber": prof.get("default_jersey_number") or 0,
                "studentAcademicId": academic_id,
                "avatarUrl": STANDARD_ATHLETE_AVATAR,
                "verificationStatus": "verified" if v_status == "VERIFIED" else "pending",
                "otherTeamNames": teams_by_user.get(uid, []),
            })

        total = len(candidates)
        start = max(0, (page - 1) * limit)
        paged = candidates[start : start + limit]

        return {
            "university": uni_name,
            "total": total,
            "page": page,
            "limit": limit,
            "players": paged,
        }

    def add_team_players(self, team_id: str, player_ids: List[str]) -> Dict[str, Any]:
        if not is_valid_uuid(team_id):
            raise HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail="Team not found")

        t_res = (
            self.client.table("teams")
            .select("id, university_id")
            .eq("id", team_id)
            .is_("deleted_at", "null")
            .limit(1)
            .execute()
        )
        if not t_res.data:
            raise HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail="Team not found")

        team_uni_id = str(t_res.data[0]["university_id"])
        valid_uuids = [pid for pid in player_ids if is_valid_uuid(pid)]
        if not valid_uuids:
            raise HTTPException(status_code=http_status.HTTP_400_BAD_REQUEST, detail="No valid player IDs provided")

        # Validate strict same-university membership before insert
        u_res = (
            self.client.table("users")
            .select("id, university_id")
            .in_("id", valid_uuids)
            .is_("deleted_at", "null")
            .execute()
        )
        users_by_id = {str(u["id"]): str(u.get("university_id") or "") for u in (u_res.data or [])}
        for pid in valid_uuids:
            if users_by_id.get(pid) != team_uni_id:
                raise HTTPException(
                    status_code=http_status.HTTP_400_BAD_REQUEST,
                    detail=f"Player {pid} does not belong to the same university as this team.",
                )

        existing_res = (
            self.client.table("team_members")
            .select("user_id, role")
            .eq("team_id", team_id)
            .eq("status", "ACTIVE")
            .execute()
        )
        existing_ids = {str(m["user_id"]) for m in (existing_res.data or [])}
        has_captain = any((m.get("role") or "").upper() == "CAPTAIN" for m in (existing_res.data or []))

        to_insert = []
        for pid in valid_uuids:
            if pid in existing_ids:
                continue
            role = "CAPTAIN" if not has_captain else "PLAYER"
            has_captain = True
            to_insert.append({
                "team_id": team_id,
                "user_id": pid,
                "role": role,
                "status": "ACTIVE",
            })

        if to_insert:
            self.client.table("team_members").insert(to_insert).execute()

        return self.get_team_roster(team_id)

    def remove_team_player(self, team_id: str, player_id: str) -> bool:
        if not (is_valid_uuid(team_id) and is_valid_uuid(player_id)):
            raise HTTPException(status_code=http_status.HTTP_400_BAD_REQUEST, detail="Invalid ID")

        self.client.table("team_members").update({
            "status": "FORMER",
            "left_at": datetime.now(timezone.utc).isoformat(),
        }).eq("team_id", team_id).eq("user_id", player_id).eq("status", "ACTIVE").execute()
        return True

    def set_team_captain(self, team_id: str, player_id: str) -> bool:
        if not (is_valid_uuid(team_id) and is_valid_uuid(player_id)):
            raise HTTPException(status_code=http_status.HTTP_400_BAD_REQUEST, detail="Invalid ID")

        # Demote current active captain first (respects uq_one_active_captain)
        self.client.table("team_members").update({"role": "PLAYER"}).eq("team_id", team_id).eq(
            "role", "CAPTAIN"
        ).eq("status", "ACTIVE").execute()

        # Promote target active member
        res = (
            self.client.table("team_members")
            .update({"role": "CAPTAIN"})
            .eq("team_id", team_id)
            .eq("user_id", player_id)
            .eq("status", "ACTIVE")
            .execute()
        )
        if not res.data:
            raise HTTPException(
                status_code=http_status.HTTP_404_NOT_FOUND,
                detail="Player is not an active member of this team",
            )
        return True

    # ------------------------------------------
    # TOURNAMENT ENROLLMENTS
    # ------------------------------------------
    def get_tournament_enrollments(self, tournament_id: str) -> Dict[str, Any]:
        row = self._get_tournament_row(tournament_id)
        enrolled = self._get_enrolled_team_slots(tournament_id)
        return {
            "tournamentId": tournament_id,
            "tournamentTitle": row["title"],
            "sport": row["sport"],
            "maxTeams": row.get("max_teams") or 8,
            "enrolledTeams": enrolled,
        }

    def enroll_team_in_tournament(self, tournament_id: str, team_id: str) -> Dict[str, Any]:
        row = self._get_tournament_row(tournament_id)
        if not is_valid_uuid(team_id):
            raise HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail="Team not found")

        existing = (
            self.client.table("tournament_teams")
            .select("id")
            .eq("tournament_id", tournament_id)
            .eq("team_id", team_id)
            .execute()
        )
        if existing.data:
            raise HTTPException(
                status_code=http_status.HTTP_409_CONFLICT,
                detail="Team is already enrolled in this tournament",
            )

        current_all = (
            self.client.table("tournament_teams")
            .select("id")
            .eq("tournament_id", tournament_id)
            .execute()
        )
        max_teams = row.get("max_teams") or 8
        if len(current_all.data or []) >= max_teams:
            raise HTTPException(
                status_code=http_status.HTTP_400_BAD_REQUEST,
                detail=f"Tournament has reached max capacity ({max_teams} teams)",
            )

        self.client.table("tournament_teams").insert({
            "tournament_id": tournament_id,
            "team_id": team_id,
            "approval_status": "APPROVED",
            "fee_due_egp": row.get("entry_fee_egp") or 0,
        }).execute()

        return self.get_tournament_enrollments(tournament_id)

    def unenroll_team_from_tournament(self, tournament_id: str, team_id: str) -> bool:
        self._get_tournament_row(tournament_id)
        if not is_valid_uuid(team_id):
            return False

        # Reject unenrollment if team already has COMPLETED matches in this tournament
        comp_res = (
            self.client.table("matches")
            .select("id")
            .eq("tournament_id", tournament_id)
            .eq("status", "COMPLETED")
            .or_(f"team_a_id.eq.{team_id},team_b_id.eq.{team_id}")
            .limit(1)
            .execute()
        )
        if comp_res.data:
            raise HTTPException(
                status_code=http_status.HTTP_409_CONFLICT,
                detail="Cannot unenroll a team that already has completed matches in this tournament.",
            )

        # Find affected groups for standings cleanup
        grp_res = (
            self.client.table("tournament_groups")
            .select("id")
            .eq("tournament_id", tournament_id)
            .execute()
        )
        all_group_ids = [str(g["id"]) for g in (grp_res.data or [])]
        affected_group_ids: List[str] = []
        if all_group_ids:
            gs_res = (
                self.client.table("group_standings")
                .select("group_id")
                .in_("group_id", all_group_ids)
                .eq("team_id", team_id)
                .execute()
            )
            affected_group_ids = list({str(r["group_id"]) for r in (gs_res.data or [])})
            if affected_group_ids:
                (
                    self.client.table("group_standings")
                    .delete()
                    .in_("group_id", affected_group_ids)
                    .eq("team_id", team_id)
                    .execute()
                )

        # Delete unplayed GROUP matches referencing this team
        (
            self.client.table("matches")
            .delete()
            .eq("tournament_id", tournament_id)
            .eq("match_type", "GROUP")
            .or_(f"team_a_id.eq.{team_id},team_b_id.eq.{team_id}")
            .execute()
        )

        # Clear unplayed KNOCKOUT bracket slots referencing this team
        (
            self.client.table("matches")
            .update({"team_a_id": None})
            .eq("tournament_id", tournament_id)
            .eq("match_type", "KNOCKOUT")
            .eq("team_a_id", team_id)
            .neq("status", "COMPLETED")
            .execute()
        )
        (
            self.client.table("matches")
            .update({"team_b_id": None})
            .eq("tournament_id", tournament_id)
            .eq("match_type", "KNOCKOUT")
            .eq("team_b_id", team_id)
            .neq("status", "COMPLETED")
            .execute()
        )

        self.client.table("tournament_teams").delete().eq("tournament_id", tournament_id).eq(
            "team_id", team_id
        ).execute()

        for gid in affected_group_ids:
            self._recalculate_group_standings(gid)
        return True

    # ------------------------------------------
    # GROUPS & AUTO-CALCULATED STANDINGS
    # ------------------------------------------
    def get_tournament_groups(self, tournament_id: str) -> Dict[str, Any]:
        row = self._get_tournament_row(tournament_id)
        uni_map = self._get_university_map()
        approved_slots = self._get_approved_enrolled_team_slots(tournament_id, uni_map=uni_map)
        slot_by_id = {s["id"]: s for s in approved_slots}

        g_res = (
            self.client.table("tournament_groups")
            .select("id, name, sort_order")
            .eq("tournament_id", tournament_id)
            .order("sort_order")
            .order("name")
            .execute()
        )
        group_rows = g_res.data or []
        group_ids = [str(g["id"]) for g in group_rows]

        gs_rows: List[Dict[str, Any]] = []
        if group_ids:
            gs_res = (
                self.client.table("group_standings")
                .select(
                    "group_id, team_id, matches_played, wins, draws, losses, "
                    "goals_for, goals_against, goal_difference, points"
                )
                .in_("group_id", group_ids)
                .execute()
            )
            gs_rows = gs_res.data or []

        # Hydrate any teams in standings that weren't in approved_slots (defensive)
        missing_team_ids = [
            str(sr["team_id"])
            for sr in gs_rows
            if str(sr["team_id"]) not in slot_by_id
        ]
        if missing_team_ids:
            slot_by_id.update(self._get_team_slots_by_ids(missing_team_ids, uni_map=uni_map))

        group_name_by_id = {str(g["id"]): g["name"] for g in group_rows}
        team_to_group: Dict[str, Tuple[str, str]] = {}
        rows_by_gid: Dict[str, List[Dict[str, Any]]] = {}
        team_ids_by_gid: Dict[str, List[str]] = {}

        for sr in gs_rows:
            gid = str(sr["group_id"])
            tid = str(sr["team_id"])
            team_to_group[tid] = (gid, group_name_by_id.get(gid, ""))
            team_ids_by_gid.setdefault(gid, []).append(tid)
            tm = slot_by_id.get(tid)
            if not tm:
                continue
            rows_by_gid.setdefault(gid, []).append({
                "teamId": tid,
                "teamName": tm["name"],
                "university": tm["university"],
                "code": tm["code"],
                "color": tm["color"],
                "played": int(sr.get("matches_played") or 0),
                "won": int(sr.get("wins") or 0),
                "drawn": int(sr.get("draws") or 0),
                "lost": int(sr.get("losses") or 0),
                "scored": int(sr.get("goals_for") or 0),
                "conceded": int(sr.get("goals_against") or 0),
                "diff": int(sr.get("goal_difference") or 0),
                "points": int(sr.get("points") or 0),
            })

        groups_payload: List[Dict[str, Any]] = []
        for g in group_rows:
            gid = str(g["id"])
            g_rows = rows_by_gid.get(gid, [])
            g_rows.sort(
                key=lambda r: (-r["points"], -r["diff"], -r["scored"], r["teamName"].lower())
            )
            ranked = [{"rank": idx + 1, **r} for idx, r in enumerate(g_rows)]
            groups_payload.append({
                "id": gid,
                "name": g["name"],
                "sortOrder": int(g.get("sort_order") or 0),
                "teamIds": team_ids_by_gid.get(gid, []),
                "standings": ranked,
            })

        annotated_approved = []
        for s in approved_slots:
            grp_info = team_to_group.get(s["id"])
            annotated_approved.append({
                **s,
                "groupId": grp_info[0] if grp_info else None,
                "groupName": grp_info[1] if grp_info else None,
            })

        return {
            "tournamentId": tournament_id,
            "tournamentTitle": row["title"],
            "pointsWin": int(row["points_win"]) if row.get("points_win") is not None else 3,
            "pointsDraw": int(row["points_draw"]) if row.get("points_draw") is not None else 1,
            "pointsLoss": int(row["points_loss"]) if row.get("points_loss") is not None else 0,
            "approvedTeams": annotated_approved,
            "groups": groups_payload,
        }

    def create_tournament_group(
        self, tournament_id: str, payload: Dict[str, Any]
    ) -> Dict[str, Any]:
        self._get_tournament_row(tournament_id)
        name = str(payload.get("name") or "").strip()
        if not name:
            raise HTTPException(
                status_code=http_status.HTTP_400_BAD_REQUEST,
                detail="Group name cannot be empty.",
            )

        existing_res = (
            self.client.table("tournament_groups")
            .select("id, name, sort_order")
            .eq("tournament_id", tournament_id)
            .execute()
        )
        existing_groups = existing_res.data or []
        if any(str(g["name"]).strip().lower() == name.lower() for g in existing_groups):
            raise HTTPException(
                status_code=http_status.HTTP_409_CONFLICT,
                detail=f"A group named '{name}' already exists in this tournament.",
            )

        raw_team_ids = payload.get("teamIds") or []
        team_ids = list(dict.fromkeys(str(t).strip() for t in raw_team_ids if str(t).strip()))

        if team_ids:
            approved_ids = self._get_approved_enrolled_team_ids(tournament_id)
            for tid in team_ids:
                if not is_valid_uuid(tid) or tid not in approved_ids:
                    raise HTTPException(
                        status_code=http_status.HTTP_400_BAD_REQUEST,
                        detail="Only approved enrolled teams can be assigned to a group.",
                    )

            other_group_ids = [str(g["id"]) for g in existing_groups]
            if other_group_ids:
                occ_res = (
                    self.client.table("group_standings")
                    .select("team_id, group_id")
                    .in_("group_id", other_group_ids)
                    .in_("team_id", team_ids)
                    .execute()
                )
                if occ_res.data:
                    raise HTTPException(
                        status_code=http_status.HTTP_409_CONFLICT,
                        detail="One or more selected teams are already assigned to another group in this tournament.",
                    )

        group_id = str(uuid.uuid4())
        sort_order = (
            int(payload["sortOrder"])
            if payload.get("sortOrder") is not None
            else len(existing_groups)
        )
        self.client.table("tournament_groups").insert({
            "id": group_id,
            "tournament_id": tournament_id,
            "name": name,
            "sort_order": sort_order,
        }).execute()

        if team_ids:
            self.client.table("group_standings").insert([
                {"group_id": group_id, "team_id": tid}
                for tid in team_ids
            ]).execute()

        return self.get_tournament_groups(tournament_id)

    def update_tournament_group(
        self, tournament_id: str, group_id: str, updates: Dict[str, Any]
    ) -> Dict[str, Any]:
        self._get_tournament_row(tournament_id)
        if not is_valid_uuid(group_id):
            raise HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail="Group not found")

        all_g_res = (
            self.client.table("tournament_groups")
            .select("id, name, sort_order")
            .eq("tournament_id", tournament_id)
            .execute()
        )
        all_groups = all_g_res.data or []
        target = next((g for g in all_groups if str(g["id"]) == str(group_id)), None)
        if not target:
            raise HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail="Group not found")

        grp_updates: Dict[str, Any] = {}
        if "name" in updates and updates["name"] is not None:
            new_name = str(updates["name"]).strip()
            if not new_name:
                raise HTTPException(
                    status_code=http_status.HTTP_400_BAD_REQUEST,
                    detail="Group name cannot be empty.",
                )
            if any(
                str(g["id"]) != str(group_id)
                and str(g["name"]).strip().lower() == new_name.lower()
                for g in all_groups
            ):
                raise HTTPException(
                    status_code=http_status.HTTP_409_CONFLICT,
                    detail=f"A group named '{new_name}' already exists in this tournament.",
                )
            grp_updates["name"] = new_name

        if "sortOrder" in updates and updates["sortOrder"] is not None:
            grp_updates["sort_order"] = max(0, int(updates["sortOrder"]))

        recalc_needed = False
        if "teamIds" in updates and updates["teamIds"] is not None:
            incoming_ids = list(
                dict.fromkeys(str(t).strip() for t in updates["teamIds"] if str(t).strip())
            )
            approved_ids = self._get_approved_enrolled_team_ids(tournament_id)
            for tid in incoming_ids:
                if not is_valid_uuid(tid) or tid not in approved_ids:
                    raise HTTPException(
                        status_code=http_status.HTTP_400_BAD_REQUEST,
                        detail="Only approved enrolled teams can be assigned to a group.",
                    )

            other_group_ids = [str(g["id"]) for g in all_groups if str(g["id"]) != str(group_id)]
            if other_group_ids and incoming_ids:
                occ_res = (
                    self.client.table("group_standings")
                    .select("team_id")
                    .in_("group_id", other_group_ids)
                    .in_("team_id", incoming_ids)
                    .execute()
                )
                if occ_res.data:
                    raise HTTPException(
                        status_code=http_status.HTTP_409_CONFLICT,
                        detail="One or more selected teams are already assigned to another group in this tournament.",
                    )

            cur_res = (
                self.client.table("group_standings")
                .select("team_id")
                .eq("group_id", group_id)
                .execute()
            )
            current_ids = {str(r["team_id"]) for r in (cur_res.data or [])}
            incoming_set = set(incoming_ids)
            removed_ids = [t for t in current_ids if t not in incoming_set]
            added_ids = [t for t in incoming_ids if t not in current_ids]

            if removed_ids:
                # Check whether any removed team has COMPLETED matches in this group
                or_terms = ",".join(
                    f"team_a_id.eq.{tid},team_b_id.eq.{tid}" for tid in removed_ids
                )
                comp_res = (
                    self.client.table("matches")
                    .select("id")
                    .eq("group_id", group_id)
                    .eq("status", "COMPLETED")
                    .or_(or_terms)
                    .limit(1)
                    .execute()
                )
                if comp_res.data:
                    raise HTTPException(
                        status_code=http_status.HTTP_409_CONFLICT,
                        detail="Cannot remove a team that already has completed matches in this group.",
                    )
                # Delete unplayed matches in this group referencing removed teams
                (
                    self.client.table("matches")
                    .delete()
                    .eq("group_id", group_id)
                    .or_(or_terms)
                    .execute()
                )
                (
                    self.client.table("group_standings")
                    .delete()
                    .eq("group_id", group_id)
                    .in_("team_id", removed_ids)
                    .execute()
                )

            if added_ids:
                self.client.table("group_standings").insert([
                    {"group_id": group_id, "team_id": tid}
                    for tid in added_ids
                ]).execute()

            recalc_needed = True

        if grp_updates:
            self.client.table("tournament_groups").update(grp_updates).eq("id", group_id).execute()

        if recalc_needed:
            self._recalculate_group_standings(group_id)

        return self.get_tournament_groups(tournament_id)

    def delete_tournament_group(self, tournament_id: str, group_id: str) -> bool:
        self._get_tournament_row(tournament_id)
        if not is_valid_uuid(group_id):
            raise HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail="Group not found")
        res = (
            self.client.table("tournament_groups")
            .select("id")
            .eq("id", group_id)
            .eq("tournament_id", tournament_id)
            .limit(1)
            .execute()
        )
        if not res.data:
            raise HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail="Group not found")
        self.client.table("tournament_groups").delete().eq("id", group_id).eq(
            "tournament_id", tournament_id
        ).execute()
        return True

    # ------------------------------------------
    # FIXTURES CONTROL & MATCHES CRUD
    # ------------------------------------------
    def list_tournament_matches(
        self,
        tournament_id: str,
        match_type: Optional[str] = None,
        group_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        row = self._get_tournament_row(tournament_id)
        groups_data = self.get_tournament_groups(tournament_id)
        group_names = {g["id"]: g["name"] for g in groups_data["groups"]}

        query = (
            self.client.table("matches")
            .select("*")
            .eq("tournament_id", tournament_id)
        )
        if match_type:
            query = query.eq("match_type", match_type.upper())
        if group_id:
            if not is_valid_uuid(group_id):
                return {
                    "tournamentId": tournament_id,
                    "tournamentTitle": row["title"],
                    "sport": row["sport"],
                    "pointsWin": groups_data["pointsWin"],
                    "pointsDraw": groups_data["pointsDraw"],
                    "pointsLoss": groups_data["pointsLoss"],
                    "approvedTeams": groups_data["approvedTeams"],
                    "groups": groups_data["groups"],
                    "matches": [],
                }
            query = query.eq("group_id", group_id)

        m_res = (
            query.order("match_type")
            .order("round_number")
            .order("match_number")
            .order("scheduled_time")
            .execute()
        )
        m_rows = m_res.data or []
        team_ids = [
            str(tid)
            for m in m_rows
            for tid in (m.get("team_a_id"), m.get("team_b_id"), m.get("winner_team_id"))
            if tid
        ]
        team_slots = self._get_team_slots_by_ids(team_ids)
        formatted = [
            self._format_fixture_match(m, team_slots, group_names=group_names)
            for m in m_rows
        ]

        return {
            "tournamentId": tournament_id,
            "tournamentTitle": row["title"],
            "sport": row["sport"],
            "pointsWin": groups_data["pointsWin"],
            "pointsDraw": groups_data["pointsDraw"],
            "pointsLoss": groups_data["pointsLoss"],
            "approvedTeams": groups_data["approvedTeams"],
            "groups": groups_data["groups"],
            "matches": formatted,
        }

    def create_tournament_match(
        self, tournament_id: str, payload: Dict[str, Any]
    ) -> Dict[str, Any]:
        row = self._get_tournament_row(tournament_id)
        venue, pitch = self._extract_venue_pitch(row)
        default_venue = f"{venue} — {pitch}" if (venue and pitch) else venue

        m_type_upper = (payload.get("matchType") or "group").upper()
        if m_type_upper not in ("GROUP", "KNOCKOUT"):
            raise HTTPException(
                status_code=http_status.HTTP_400_BAD_REQUEST,
                detail="matchType must be 'group' or 'knockout'.",
            )

        approved_ids = self._get_approved_enrolled_team_ids(tournament_id)
        team_a_id = _clean_optional_str(payload.get("teamAId"))
        team_b_id = _clean_optional_str(payload.get("teamBId"))

        if team_a_id and (not is_valid_uuid(team_a_id) or team_a_id not in approved_ids):
            raise HTTPException(
                status_code=http_status.HTTP_400_BAD_REQUEST,
                detail="Only approved enrolled teams can be assigned to a match.",
            )
        if team_b_id and (not is_valid_uuid(team_b_id) or team_b_id not in approved_ids):
            raise HTTPException(
                status_code=http_status.HTTP_400_BAD_REQUEST,
                detail="Only approved enrolled teams can be assigned to a match.",
            )
        if team_a_id and team_b_id and team_a_id == team_b_id:
            raise HTTPException(
                status_code=http_status.HTTP_400_BAD_REQUEST,
                detail="Team A and Team B must be different teams.",
            )

        start_iso = parse_iso_datetime(payload.get("date"), payload.get("startTime"))
        end_iso = parse_iso_datetime(payload.get("date"), payload.get("endTime"))
        if start_iso and end_iso and end_iso <= start_iso:
            raise HTTPException(
                status_code=http_status.HTTP_400_BAD_REQUEST,
                detail="Finish time must be after start time.",
            )

        group_id: Optional[str] = None
        group_names: Dict[str, str] = {}
        is_third_place = bool(payload.get("isThirdPlace", False))
        bracket_slot = payload.get("bracketSlot")

        if m_type_upper == "GROUP":
            if is_third_place:
                raise HTTPException(
                    status_code=http_status.HTTP_400_BAD_REQUEST,
                    detail="Group matches cannot be marked as Third Place.",
                )
            raw_gid = _clean_optional_str(payload.get("groupId"))
            if not raw_gid or not is_valid_uuid(raw_gid):
                raise HTTPException(
                    status_code=http_status.HTTP_400_BAD_REQUEST,
                    detail="Group matches require a valid groupId.",
                )
            g_res = (
                self.client.table("tournament_groups")
                .select("id, name")
                .eq("id", raw_gid)
                .eq("tournament_id", tournament_id)
                .limit(1)
                .execute()
            )
            if not g_res.data:
                raise HTTPException(
                    status_code=http_status.HTTP_404_NOT_FOUND,
                    detail="Group not found in this tournament.",
                )
            group_id = raw_gid
            group_name = g_res.data[0]["name"]
            group_names[group_id] = group_name

            if not team_a_id or not team_b_id:
                raise HTTPException(
                    status_code=http_status.HTTP_400_BAD_REQUEST,
                    detail="Group matches require two distinct approved teams from that group.",
                )
            gs_res = (
                self.client.table("group_standings")
                .select("team_id")
                .eq("group_id", group_id)
                .in_("team_id", [team_a_id, team_b_id])
                .execute()
            )
            member_ids = {str(r["team_id"]) for r in (gs_res.data or [])}
            if team_a_id not in member_ids or team_b_id not in member_ids:
                raise HTTPException(
                    status_code=http_status.HTTP_400_BAD_REQUEST,
                    detail="Both teams must be assigned to the selected group.",
                )

            ex_gm = (
                self.client.table("matches")
                .select("match_number")
                .eq("group_id", group_id)
                .execute()
            )
            next_m_num = max((int(r.get("match_number") or 0) for r in (ex_gm.data or [])), default=0) + 1
            r_num = int(payload.get("roundNumber") or 1)
            stage_val = _clean_optional_str(payload.get("stage")) or group_name
            label_val = _clean_optional_str(payload.get("label")) or f"{group_name} · M{next_m_num}"
            bracket_slot = None
        else:
            if _clean_optional_str(payload.get("groupId")):
                raise HTTPException(
                    status_code=http_status.HTTP_400_BAD_REQUEST,
                    detail="Knockout matches cannot belong to a group.",
                )
            if is_third_place:
                tp_res = (
                    self.client.table("matches")
                    .select("id")
                    .eq("tournament_id", tournament_id)
                    .eq("match_type", "KNOCKOUT")
                    .eq("is_third_place", True)
                    .limit(1)
                    .execute()
                )
                if tp_res.data:
                    raise HTTPException(
                        status_code=http_status.HTTP_409_CONFLICT,
                        detail="This tournament already has a Third Place match.",
                    )
            r_num = int(payload.get("roundNumber") or 1)
            ex_ko = (
                self.client.table("matches")
                .select("match_number")
                .eq("tournament_id", tournament_id)
                .eq("match_type", "KNOCKOUT")
                .eq("round_number", r_num)
                .execute()
            )
            used_nums = {int(r.get("match_number") or 0) for r in (ex_ko.data or [])}
            desired_num = int(bracket_slot) if bracket_slot is not None else (max(used_nums, default=0) + 1)
            if not is_third_place and desired_num in used_nums:
                desired_num = max(used_nums, default=0) + 1
            next_m_num = desired_num
            bracket_slot = int(bracket_slot) if bracket_slot is not None else next_m_num
            stage_val = _clean_optional_str(payload.get("stage")) or ("Third Place" if is_third_place else f"Knockout Round {r_num}")
            label_val = _clean_optional_str(payload.get("label")) or ("3RD PLACE" if is_third_place else f"KO {next_m_num}")

        match_id = str(uuid.uuid4())
        record = {
            "id": match_id,
            "tournament_id": tournament_id,
            "match_type": m_type_upper,
            "group_id": group_id,
            "is_third_place": is_third_place,
            "stage": stage_val,
            "label": label_val,
            "round_number": r_num,
            "match_number": next_m_num,
            "bracket_slot": bracket_slot,
            "status": "SCHEDULED",
            "status_note": _clean_optional_str(payload.get("note")),
            "team_a_id": team_a_id,
            "team_b_id": team_b_id,
            "placeholder_team_a": _clean_optional_str(payload.get("placeholderA")) or "TBD",
            "placeholder_team_b": _clean_optional_str(payload.get("placeholderB")) or "TBD",
            "scheduled_time": start_iso,
            "scheduled_end_time": end_iso,
            "venue_text": _clean_optional_str(payload.get("venue")) or default_venue,
        }
        self.client.table("matches").insert(record).execute()

        team_slots = self._get_team_slots_by_ids(
            [t for t in (team_a_id, team_b_id) if t]
        )
        return self._format_fixture_match(record, team_slots, group_names=group_names)

    def _assert_downstream_not_completed(self, match: Dict[str, Any]) -> None:
        downstream_ids = [
            str(mid)
            for mid in (match.get("next_match_id"), match.get("loser_next_match_id"))
            if mid
        ]
        if not downstream_ids:
            return
        res = (
            self.client.table("matches")
            .select("id, status, label")
            .in_("id", downstream_ids)
            .execute()
        )
        for dm in (res.data or []):
            if str(dm.get("status") or "").upper() == "COMPLETED":
                raise HTTPException(
                    status_code=http_status.HTTP_409_CONFLICT,
                    detail=(
                        f"Cannot revert or modify this match because downstream match "
                        f"'{dm.get('label') or dm['id']}' is already completed. Revert it first."
                    ),
                )

    def delete_tournament_match(self, match_id: str) -> bool:
        if not is_valid_uuid(match_id):
            raise HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail="Match not found")

        m_res = (
            self.client.table("matches")
            .select("*")
            .eq("id", match_id)
            .limit(1)
            .execute()
        )
        if not m_res.data:
            raise HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail="Match not found")

        match = m_res.data[0]
        match_type_upper = str(match.get("match_type") or "KNOCKOUT").upper()
        was_completed = str(match.get("status") or "").upper() == "COMPLETED"

        if match_type_upper == "KNOCKOUT":
            self._assert_downstream_not_completed(match)
            if match.get("next_match_id") and match.get("next_match_slot"):
                self._clear_downstream_slot(str(match["next_match_id"]), str(match["next_match_slot"]))
            if match.get("loser_next_match_id") and match.get("loser_next_match_slot"):
                self._clear_downstream_slot(
                    str(match["loser_next_match_id"]), str(match["loser_next_match_slot"])
                )

        self.client.table("matches").delete().eq("id", match_id).execute()

        if match_type_upper == "GROUP" and was_completed and match.get("group_id"):
            self._recalculate_group_standings(str(match["group_id"]))
        return True

    def get_tournament_fixtures(self, tournament_id: str) -> Dict[str, Any]:
        row = self._get_tournament_row(tournament_id)
        b_size = infer_bracket_size(row.get("max_teams") or 8, row.get("bracket_size"))

        m_res = (
            self.client.table("matches")
            .select("*")
            .eq("tournament_id", tournament_id)
            .eq("match_type", "KNOCKOUT")
            .order("round_number")
            .order("match_number")
            .execute()
        )
        m_rows = m_res.data or []
        if not m_rows:
            return {
                "tournamentId": tournament_id,
                "tournamentTitle": row["title"],
                "sport": row["sport"],
                "bracketSize": b_size,
                "champion": None,
                "thirdPlaceMatch": None,
                "rounds": [],
            }

        team_ids = [
            str(tid)
            for m in m_rows
            for tid in (m.get("team_a_id"), m.get("team_b_id"), m.get("winner_team_id"))
            if tid
        ]
        team_slots = self._get_team_slots_by_ids(team_ids)

        rounds_map: Dict[int, Dict[str, Any]] = {}
        champion = None
        third_place_match = None

        for m in m_rows:
            formatted = self._format_fixture_match(m, team_slots)
            if formatted["isThirdPlace"]:
                third_place_match = formatted
                continue

            r_num = formatted["roundNumber"]
            if r_num not in rounds_map:
                rounds_map[r_num] = {
                    "roundNumber": r_num,
                    "title": formatted["stage"],
                    "matches": [],
                }
            rounds_map[r_num]["matches"].append(formatted)

        sorted_rounds = []
        for k in sorted(rounds_map.keys()):
            rounds_map[k]["matches"].sort(
                key=lambda x: (x["bracketSlot"] or 999, x["matchNumber"] or 999, x["matchId"])
            )
            sorted_rounds.append(rounds_map[k])

        if sorted_rounds and len(sorted_rounds[-1]["matches"]) == 1:
            final_m = sorted_rounds[-1]["matches"][0]
            if final_m["status"] == "completed" and final_m["winnerTeamId"]:
                champion = team_slots.get(final_m["winnerTeamId"])

        return {
            "tournamentId": tournament_id,
            "tournamentTitle": row["title"],
            "sport": row["sport"],
            "bracketSize": b_size,
            "champion": champion,
            "thirdPlaceMatch": third_place_match,
            "rounds": sorted_rounds,
        }

    def _clear_downstream_slot(self, next_match_id: Optional[str], next_match_slot: Optional[str]) -> None:
        """Recursively clear downstream parent match slots when a prior match winner is cleared."""
        if not next_match_id or not next_match_slot:
            return
        res = (
            self.client.table("matches")
            .select(
                "id, team_a_id, team_b_id, winner_team_id, next_match_id, next_match_slot, "
                "loser_next_match_id, loser_next_match_slot"
            )
            .eq("id", next_match_id)
            .limit(1)
            .execute()
        )
        if not res.data:
            return
        parent = res.data[0]
        slot_col = "team_a_id" if next_match_slot == "TEAM_A" else "team_b_id"
        removed_team_id = parent.get(slot_col)

        upd: Dict[str, Any] = {slot_col: None}
        if removed_team_id and parent.get("winner_team_id") == removed_team_id:
            upd["winner_team_id"] = None
            upd["status"] = "SCHEDULED"
            self._clear_downstream_slot(parent.get("next_match_id"), parent.get("next_match_slot"))
            self._clear_downstream_slot(
                parent.get("loser_next_match_id"), parent.get("loser_next_match_slot")
            )

        self.client.table("matches").update(upd).eq("id", next_match_id).execute()

    def update_fixture_match(
        self, match_id: str, payload: Dict[str, Any]
    ) -> Dict[str, Any]:
        if not is_valid_uuid(match_id):
            raise HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail="Match not found")

        m_res = (
            self.client.table("matches")
            .select("*")
            .eq("id", match_id)
            .limit(1)
            .execute()
        )
        if not m_res.data:
            raise HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail="Match not found")

        match = m_res.data[0]
        tournament_id = str(match["tournament_id"])
        match_type_upper = str(match.get("match_type") or "KNOCKOUT").upper()
        was_completed = str(match.get("status") or "").upper() == "COMPLETED"
        old_winner_id = str(match["winner_team_id"]) if match.get("winner_team_id") else None
        old_team_a = str(match["team_a_id"]) if match.get("team_a_id") else None
        old_team_b = str(match["team_b_id"]) if match.get("team_b_id") else None

        status_upper = (
            payload["status"].upper()
            if payload.get("status")
            else str(match.get("status") or "SCHEDULED").upper()
        )
        if status_upper not in ("SCHEDULED", "LIVE", "HALFTIME", "COMPLETED", "POSTPONED", "CANCELLED"):
            raise HTTPException(
                status_code=http_status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid match status '{status_upper}'.",
            )

        # Optional team updates (strictly APPROVED enrolled teams only)
        eff_team_a = old_team_a
        eff_team_b = old_team_b
        teams_changed = False
        if "teamAId" in payload:
            eff_team_a = _clean_optional_str(payload.get("teamAId"))
            if eff_team_a != old_team_a:
                teams_changed = True
        if "teamBId" in payload:
            eff_team_b = _clean_optional_str(payload.get("teamBId"))
            if eff_team_b != old_team_b:
                teams_changed = True

        if teams_changed:
            if was_completed and status_upper == "COMPLETED":
                raise HTTPException(
                    status_code=http_status.HTTP_409_CONFLICT,
                    detail="Revert the completed match before changing assigned teams.",
                )
            approved_ids = self._get_approved_enrolled_team_ids(tournament_id)
            if eff_team_a and (not is_valid_uuid(eff_team_a) or eff_team_a not in approved_ids):
                raise HTTPException(
                    status_code=http_status.HTTP_400_BAD_REQUEST,
                    detail="Only approved enrolled teams can be assigned to a match.",
                )
            if eff_team_b and (not is_valid_uuid(eff_team_b) or eff_team_b not in approved_ids):
                raise HTTPException(
                    status_code=http_status.HTTP_400_BAD_REQUEST,
                    detail="Only approved enrolled teams can be assigned to a match.",
                )
            if eff_team_a and eff_team_b and eff_team_a == eff_team_b:
                raise HTTPException(
                    status_code=http_status.HTTP_400_BAD_REQUEST,
                    detail="Team A and Team B must be different teams.",
                )
            if match_type_upper == "GROUP":
                if not eff_team_a or not eff_team_b:
                    raise HTTPException(
                        status_code=http_status.HTTP_400_BAD_REQUEST,
                        detail="Group matches require two teams assigned to the group.",
                    )
                gs_res = (
                    self.client.table("group_standings")
                    .select("team_id")
                    .eq("group_id", str(match["group_id"]))
                    .in_("team_id", [eff_team_a, eff_team_b])
                    .execute()
                )
                member_ids = {str(r["team_id"]) for r in (gs_res.data or [])}
                if eff_team_a not in member_ids or eff_team_b not in member_ids:
                    raise HTTPException(
                        status_code=http_status.HTTP_400_BAD_REQUEST,
                        detail="Both teams must belong to the match's group.",
                    )

        # Score validation
        if status_upper == "COMPLETED":
            if not eff_team_a or not eff_team_b:
                raise HTTPException(
                    status_code=http_status.HTTP_400_BAD_REQUEST,
                    detail="Cannot complete a match without both teams assigned.",
                )
            if not was_completed and ("scoreA" not in payload or "scoreB" not in payload):
                raise HTTPException(
                    status_code=http_status.HTTP_400_BAD_REQUEST,
                    detail="Both scoreA and scoreB are required when marking a match as completed.",
                )
            raw_a = payload["scoreA"] if "scoreA" in payload else match.get("score_team_a")
            raw_b = payload["scoreB"] if "scoreB" in payload else match.get("score_team_b")
            if raw_a is None or raw_b is None or int(raw_a) < 0 or int(raw_b) < 0:
                raise HTTPException(
                    status_code=http_status.HTTP_400_BAD_REQUEST,
                    detail="Completed matches require non-null, non-negative integer scores.",
                )
            score_a = int(raw_a)
            score_b = int(raw_b)
        else:
            raw_a = payload.get("scoreA") if "scoreA" in payload else match.get("score_team_a")
            raw_b = payload.get("scoreB") if "scoreB" in payload else match.get("score_team_b")
            if (raw_a is not None and int(raw_a) < 0) or (raw_b is not None and int(raw_b) < 0):
                raise HTTPException(
                    status_code=http_status.HTTP_400_BAD_REQUEST,
                    detail="Match scores cannot be negative.",
                )
            score_a = int(raw_a) if raw_a is not None else 0
            score_b = int(raw_b) if raw_b is not None else 0

        # Winner & tiebreaker resolution
        winner_team_id: Optional[str] = None
        loser_team_id: Optional[str] = None
        if status_upper == "COMPLETED":
            explicit_winner: Optional[str] = None
            winner_slot = payload.get("winnerSlot")
            winner_tid_in = _clean_optional_str(payload.get("winnerTeamId"))

            if winner_slot == "teamA":
                explicit_winner = eff_team_a
            elif winner_slot == "teamB":
                explicit_winner = eff_team_b
            if winner_tid_in:
                if winner_tid_in not in (eff_team_a, eff_team_b):
                    raise HTTPException(
                        status_code=http_status.HTTP_400_BAD_REQUEST,
                        detail="winnerTeamId must match one of the teams in this match.",
                    )
                if explicit_winner and explicit_winner != winner_tid_in:
                    raise HTTPException(
                        status_code=http_status.HTTP_400_BAD_REQUEST,
                        detail="winnerSlot and winnerTeamId do not match.",
                    )
                explicit_winner = winner_tid_in

            if match_type_upper == "KNOCKOUT":
                if score_a > score_b:
                    if explicit_winner and explicit_winner != eff_team_a:
                        raise HTTPException(
                            status_code=http_status.HTTP_400_BAD_REQUEST,
                            detail="Winner must match the higher-scoring team.",
                        )
                    winner_team_id = eff_team_a
                    loser_team_id = eff_team_b
                elif score_b > score_a:
                    if explicit_winner and explicit_winner != eff_team_b:
                        raise HTTPException(
                            status_code=http_status.HTTP_400_BAD_REQUEST,
                            detail="Winner must match the higher-scoring team.",
                        )
                    winner_team_id = eff_team_b
                    loser_team_id = eff_team_a
                else:
                    if not explicit_winner:
                        raise HTTPException(
                            status_code=http_status.HTTP_400_BAD_REQUEST,
                            detail="Drawn knockout matches require selecting an advancing winner (winnerSlot or winnerTeamId).",
                        )
                    winner_team_id = explicit_winner
                    loser_team_id = eff_team_b if winner_team_id == eff_team_a else eff_team_a
            else:
                if score_a > score_b:
                    winner_team_id = eff_team_a
                elif score_b > score_a:
                    winner_team_id = eff_team_b
                else:
                    winner_team_id = None

        # Protect downstream completed knockout matches before reverting or changing winner
        if match_type_upper == "KNOCKOUT" and was_completed and (
            status_upper != "COMPLETED" or winner_team_id != old_winner_id
        ):
            self._assert_downstream_not_completed(match)

        upd: Dict[str, Any] = {
            "score_team_a": score_a,
            "score_team_b": score_b,
            "status": status_upper,
            "winner_team_id": winner_team_id,
        }
        if "note" in payload:
            upd["status_note"] = _clean_optional_str(payload.get("note"))
        if "penaltyScoreA" in payload:
            upd["penalty_score_team_a"] = payload.get("penaltyScoreA")
        elif status_upper != "COMPLETED":
            upd["penalty_score_team_a"] = None
        if "penaltyScoreB" in payload:
            upd["penalty_score_team_b"] = payload.get("penaltyScoreB")
        elif status_upper != "COMPLETED":
            upd["penalty_score_team_b"] = None
        if teams_changed:
            upd["team_a_id"] = eff_team_a
            upd["team_b_id"] = eff_team_b
        if any(k in payload for k in ("date", "startTime", "endTime")):
            cur_date, cur_start = split_iso_date_time(match.get("scheduled_time"))
            _, cur_end = split_iso_date_time(match.get("scheduled_end_time"))
            new_date = payload["date"] if "date" in payload else cur_date
            new_start = payload["startTime"] if "startTime" in payload else cur_start
            new_end = payload["endTime"] if "endTime" in payload else cur_end
            start_iso = parse_iso_datetime(new_date, new_start)
            end_iso = parse_iso_datetime(new_date, new_end)
            if start_iso and end_iso and end_iso <= start_iso:
                raise HTTPException(
                    status_code=http_status.HTTP_400_BAD_REQUEST,
                    detail="Finish time must be after start time.",
                )
            upd["scheduled_time"] = start_iso
            upd["scheduled_end_time"] = end_iso
        if "venue" in payload:
            upd["venue_text"] = (payload.get("venue") or "").strip()

        self.client.table("matches").update(upd).eq("id", match_id).execute()

        # Post-update propagation
        if match_type_upper == "KNOCKOUT":
            next_match_id = match.get("next_match_id")
            next_match_slot = match.get("next_match_slot")
            if next_match_id and next_match_slot:
                if status_upper == "COMPLETED" and winner_team_id:
                    slot_col = "team_a_id" if next_match_slot == "TEAM_A" else "team_b_id"
                    self.client.table("matches").update({slot_col: winner_team_id}).eq(
                        "id", next_match_id
                    ).execute()
                else:
                    self._clear_downstream_slot(str(next_match_id), str(next_match_slot))

            loser_next_id = match.get("loser_next_match_id")
            loser_next_slot = match.get("loser_next_match_slot")
            if loser_next_id and loser_next_slot:
                if status_upper == "COMPLETED" and loser_team_id:
                    slot_col = "team_a_id" if loser_next_slot == "TEAM_A" else "team_b_id"
                    self.client.table("matches").update({slot_col: loser_team_id}).eq(
                        "id", loser_next_id
                    ).execute()
                else:
                    self._clear_downstream_slot(str(loser_next_id), str(loser_next_slot))
        elif match_type_upper == "GROUP" and (was_completed or status_upper == "COMPLETED"):
            if match.get("group_id"):
                self._recalculate_group_standings(str(match["group_id"]))

        fixtures = self.get_tournament_fixtures(tournament_id)
        refreshed_res = (
            self.client.table("matches").select("*").eq("id", match_id).limit(1).execute()
        )
        if refreshed_res.data:
            refreshed_row = refreshed_res.data[0]
            team_slots = self._get_team_slots_by_ids([
                str(tid)
                for tid in (
                    refreshed_row.get("team_a_id"),
                    refreshed_row.get("team_b_id"),
                    refreshed_row.get("winner_team_id"),
                )
                if tid
            ])
            group_names: Dict[str, str] = {}
            if refreshed_row.get("group_id"):
                gr = (
                    self.client.table("tournament_groups")
                    .select("id, name")
                    .eq("id", str(refreshed_row["group_id"]))
                    .limit(1)
                    .execute()
                )
                if gr.data:
                    group_names[str(gr.data[0]["id"])] = gr.data[0]["name"]
            fixtures["updatedMatch"] = self._format_fixture_match(
                refreshed_row, team_slots, group_names=group_names
            )
        return fixtures

    # ------------------------------------------
    # REVIEW DESK (PLAYER ACCREDITATION & TEAM PAYMENTS)
    # ------------------------------------------
    def get_verification_desk(
        self, tournament_id: Optional[str] = None
    ) -> Dict[str, Any]:
        uni_map = self._get_university_map()
        tournament_title = "All Tournaments"
        if tournament_id and is_valid_uuid(tournament_id):
            t_row = self._get_tournament_row(tournament_id)
            tournament_title = t_row["title"]

        # 1. Team Payments
        tt_query = self.client.table("tournament_teams").select("id, tournament_id, team_id")
        if tournament_id and is_valid_uuid(tournament_id):
            tt_query = tt_query.eq("tournament_id", tournament_id)
        tt_rows = tt_query.execute().data or []

        tt_map = {str(r["id"]): r for r in tt_rows}
        t_ids = list({str(r["tournament_id"]) for r in tt_rows})
        team_ids = list({str(r["team_id"]) for r in tt_rows})

        t_titles: Dict[str, str] = {}
        if t_ids:
            tr = self.client.table("tournaments").select("id, title").in_("id", t_ids).execute()
            t_titles = {str(x["id"]): x["title"] for x in (tr.data or [])}

        teams_info: Dict[str, Dict[str, Any]] = {}
        if team_ids:
            tmr = self.client.table("teams").select("id, name, university_id").in_("id", team_ids).execute()
            teams_info = {str(x["id"]): x for x in (tmr.data or [])}

        pending_payments: List[Dict[str, Any]] = []
        if tt_map:
            pay_res = (
                self.client.table("payments")
                .select("*")
                .in_("tournament_team_id", list(tt_map.keys()))
                .order("submitted_at", desc=True)
                .execute()
            )
            for p in (pay_res.data or []):
                tt = tt_map.get(str(p["tournament_team_id"]))
                if not tt:
                    continue
                tid = str(tt["tournament_id"])
                tm_id = str(tt["team_id"])
                tm = teams_info.get(tm_id, {})
                st = (p.get("status") or "PENDING").lower()
                pending_payments.append({
                    "id": str(p["id"]),
                    "tournamentId": tid,
                    "tournamentTitle": t_titles.get(tid, tournament_title),
                    "teamId": tm_id,
                    "teamName": tm.get("name", "Team"),
                    "university": uni_map.get(str(tm.get("university_id") or ""), "University"),
                    "amountEgp": p.get("amount_egp") or 0,
                    "method": map_payment_method_from_db(p.get("method")),
                    "referenceCode": p.get("reference_code") or "",
                    "receiptImageUrl": p.get("receipt_image_url") or "",
                    "submittedAt": str(p.get("submitted_at") or ""),
                    "status": st if st in ("paid", "pending", "rejected") else "pending",
                    "rejectionReason": p.get("rejection_reason"),
                    "rosterCount": 0,
                    "rosterVerifiedCount": 0,
                })

        # 2. Player Accreditation Reviews
        # When `tournament_id` is specified, restrict strictly to athletes enrolled
        # on teams registered in that tournament (never expose global KYC PII).
        scoped_user_team: Dict[str, Dict[str, Any]] = {}
        enrolled_user_ids: Optional[List[str]] = None
        if tournament_id and is_valid_uuid(tournament_id):
            enrolled_team_ids = [str(tt["team_id"]) for tt in (tt_res.data or []) if tt.get("team_id")]
            enrolled_user_ids = []
            if enrolled_team_ids:
                tm_res = (
                    self.client.table("team_members")
                    .select("user_id, team_id, jersey_number, position")
                    .in_("team_id", enrolled_team_ids)
                    .eq("status", "ACTIVE")
                    .execute()
                )
                for row in (tm_res.data or []):
                    uid = str(row["user_id"])
                    if uid not in scoped_user_team:
                        scoped_user_team[uid] = row
                        enrolled_user_ids.append(uid)

        user_rows: List[Dict[str, Any]] = []
        if enrolled_user_ids is not None:
            if enrolled_user_ids:
                u_res = (
                    self.client.table("users")
                    .select(
                        "id, full_name, first_name, last_name, university_id, student_academic_id, "
                        "national_id_number, student_id_card_url, national_id_front_url, national_id_back_url, "
                        "verification_status, verification_submitted_at, rejection_reason, roles"
                    )
                    .in_("id", enrolled_user_ids)
                    .is_("deleted_at", "null")
                    .order("created_at", desc=True)
                    .execute()
                )
                user_rows = u_res.data or []
        else:
            u_res = (
                self.client.table("users")
                .select(
                    "id, full_name, first_name, last_name, university_id, student_academic_id, "
                    "national_id_number, student_id_card_url, national_id_front_url, national_id_back_url, "
                    "verification_status, verification_submitted_at, rejection_reason, roles"
                )
                .is_("deleted_at", "null")
                .order("created_at", desc=True)
                .limit(100)
                .execute()
            )
            user_rows = u_res.data or []

        player_reviews: List[Dict[str, Any]] = []
        for u in user_rows:
            roles = [str(r).upper() for r in (u.get("roles") or [])]
            if roles and "ATHLETE" not in roles:
                continue
            uid = str(u["id"])
            member_info = scoped_user_team.get(uid, {})
            m_team_id = str(member_info.get("team_id") or "")
            m_team = teams_info.get(m_team_id, {})
            v_st = (u.get("verification_status") or "PENDING").lower()
            norm_v = v_st if v_st in ("pending", "verified", "rejected") else "pending"
            player_reviews.append({
                "id": uid,
                "tournamentId": tournament_id or "",
                "tournamentTitle": tournament_title,
                "teamId": m_team_id,
                "teamName": m_team.get("name", "University Athlete"),
                "university": uni_map.get(str(u.get("university_id") or ""), "University"),
                "playerName": u.get("full_name") or f"{u.get('first_name', '')} {u.get('last_name', '')}".strip(),
                "jerseyNumber": int(member_info.get("jersey_number") or 0),
                "position": str(member_info.get("position") or "Athlete"),
                "avatarUrl": STANDARD_ATHLETE_AVATAR,
                "studentIdCardUrl": u.get("student_id_card_url") or "",
                "nationalIdCardFrontUrl": u.get("national_id_front_url") or "",
                "nationalIdCardBackUrl": u.get("national_id_back_url") or "",
                "studentAcademicId": u.get("student_academic_id") or "",
                "nationalIdNumber": u.get("national_id_number") or "",
                "submittedAt": str(u.get("verification_submitted_at") or ""),
                "status": norm_v,
                "rejectionReason": u.get("rejection_reason"),
            })

        return {
            "tournamentId": tournament_id or "all",
            "tournamentTitle": tournament_title,
            "pendingPayments": pending_payments,
            "playerCardReviews": player_reviews,
        }

    def review_payment(
        self,
        payment_id: str,
        status: str,
        rejection_reason: Optional[str],
        reviewer_id: Optional[str] = None,
    ) -> bool:
        if not is_valid_uuid(payment_id):
            raise HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail="Payment not found")
        upd: Dict[str, Any] = {
            "status": status.upper(),
            "rejection_reason": rejection_reason,
            "reviewed_at": datetime.now(timezone.utc).isoformat(),
        }
        if reviewer_id and is_valid_uuid(reviewer_id):
            upd["reviewed_by"] = reviewer_id
        self.client.table("payments").update(upd).eq("id", payment_id).execute()
        return True

    def review_player_card(
        self,
        review_id: str,
        status: str,
        rejection_reason: Optional[str],
        reviewer_id: Optional[str] = None,
    ) -> bool:
        if not is_valid_uuid(review_id):
            raise HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail="Player not found")
        upd: Dict[str, Any] = {
            "verification_status": status.upper(),
            "rejection_reason": rejection_reason,
            "verified_at": datetime.now(timezone.utc).isoformat() if status.lower() == "verified" else None,
        }
        if reviewer_id and is_valid_uuid(reviewer_id):
            upd["verified_by"] = reviewer_id
        self.client.table("users").update(upd).eq("id", review_id).execute()
        return True

    # ------------------------------------------
    # LEGACY MATCH DAY STUBS (BACKWARD COMPATIBILITY)
    # ------------------------------------------
    def get_live_match(self, match_id: str) -> Dict[str, Any]:
        return self._legacy_live_state or {
            "id": match_id,
            "tournamentId": "",
            "tournamentTitle": "",
            "stage": "Match",
            "pitch": "",
            "scheduledTime": "",
            "teamA": {"id": "", "name": "Team A", "university": "", "logoUrl": "", "score": 0, "roster": []},
            "teamB": {"id": "", "name": "Team B", "university": "", "logoUrl": "", "score": 0, "roster": []},
            "clockSeconds": 0,
            "clockRunning": False,
            "period": "Pre-Match Roll Call",
            "events": [],
            "isEnded": False,
        }

    def update_roll_call(self, match_id: str, player_id: str, status: str) -> bool:
        return True

    def log_match_event(self, match_id: str, event_data: Dict[str, Any]) -> Dict[str, Any]:
        return {"matchId": match_id, "scoreA": 0, "scoreB": 0, "eventLoggedId": str(uuid.uuid4())}

    def update_match_clock(self, match_id: str, clock_data: Dict[str, Any]) -> bool:
        return True

    def end_match(self, match_id: str, winner_team_id: Optional[str]) -> bool:
        return True
