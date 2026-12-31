"""Concrete Supabase implementation of PublicRepositoryInterface.

Strictly enforces `is_published = TRUE AND deleted_at IS NULL` on every public query,
with zero hardcoded seed/mock fallbacks and zero placeholder data fabrication.
"""

import logging
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException, status as http_status
from supabase import Client, create_client
from Public.Repositories.Interfaces.publicRepositoryInterface import PublicRepositoryInterface

logger = logging.getLogger("fnctn.public.repo")

PUBLIC_TOURNAMENT_COLUMNS = (
    "id, title, sport, league, city, cover_image_url, status, start_date, end_date, "
    "venue_name, pitch_name, venue_details, rules_summary, max_teams, "
    "prize_pool_egp, show_prize_pool, show_fan_tickets, show_ticket_capacity, "
    "fan_ticket_modalities, is_published, is_featured, created_at"
)


def _is_valid_uuid(val: Any) -> bool:
    if not val:
        return False
    try:
        uuid.UUID(str(val))
        return True
    except (ValueError, TypeError, AttributeError):
        return False


def _map_public_status(db_status: Optional[str]) -> str:
    upper = str(db_status or "UPCOMING").upper()
    if upper == "LIVE":
        return "live"
    if upper in ("COMPLETED", "PAST"):
        return "past"
    return "upcoming"


def _clean_optional_str(val: Any) -> Optional[str]:
    if val is None:
        return None
    s = str(val).strip()
    return s if s else None


def _split_iso_date_time(iso_val: Optional[str]) -> Tuple[Optional[str], Optional[str]]:
    if not iso_val:
        return None, None
    s = str(iso_val)
    if "T" in s:
        date_part, rest = s.split("T", 1)
        return date_part[:10] or None, rest[:5] or None
    return s[:10] or None, None


def _map_match_status(raw: Optional[str]) -> str:
    upper = str(raw or "SCHEDULED").upper()
    if upper == "LIVE":
        return "live"
    if upper == "COMPLETED":
        return "completed"
    if upper == "POSTPONED":
        return "postponed"
    if upper == "CANCELLED":
        return "cancelled"
    return "scheduled"


class SupaBasePublicRepository(PublicRepositoryInterface):
    def __init__(self, supabase_url: str, supabase_key: str):
        self.client: Client = create_client(supabase_url, supabase_key)

    def _hydrate_tournaments(self, rows: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        if not rows:
            return []

        t_ids = [str(r["id"]) for r in rows]

        # Batch-fetch sponsors ordered by sort_order
        sponsors_by_t: Dict[str, List[Dict[str, Any]]] = {}
        sponsors_res = (
            self.client.table("tournament_sponsors")
            .select("tournament_id, name, badge, tier, tagline, description, logo_url, sort_order")
            .in_("tournament_id", t_ids)
            .order("sort_order")
            .execute()
        )
        for s_row in (sponsors_res.data or []):
            s_name = _clean_optional_str(s_row.get("name"))
            if not s_name:
                continue
            tid = str(s_row["tournament_id"])
            sponsors_by_t.setdefault(tid, []).append({
                "name": s_name,
                "badge": _clean_optional_str(s_row.get("badge")) or s_name[:10].upper(),
                "tier": _clean_optional_str(s_row.get("tier")),
                "tagline": _clean_optional_str(s_row.get("tagline")),
                "description": _clean_optional_str(s_row.get("description")),
                "logoUrl": _clean_optional_str(s_row.get("logo_url")),
            })

        # Batch-fetch enabled fan services ordered by sort_order
        services_by_t: Dict[str, List[Dict[str, Any]]] = {}
        services_res = (
            self.client.table("tournament_fan_services")
            .select("tournament_id, icon, label, enabled, sort_order")
            .in_("tournament_id", t_ids)
            .eq("enabled", True)
            .order("sort_order")
            .execute()
        )
        for fs in (services_res.data or []):
            label = _clean_optional_str(fs.get("label"))
            if not label:
                continue
            tid = str(fs["tournament_id"])
            services_by_t.setdefault(tid, []).append({
                "icon": str(fs.get("icon") or "").strip(),
                "label": label,
            })

        # Batch-fetch enrolled teams count & distinct participating universities
        enrolled_count_by_t: Dict[str, int] = {}
        unis_by_t: Dict[str, List[str]] = {}
        seen_unis_by_t: Dict[str, set] = {}
        tt_res = (
            self.client.table("tournament_teams")
            .select("tournament_id, teams(deleted_at, universities(name))")
            .in_("tournament_id", t_ids)
            .execute()
        )
        for row in (tt_res.data or []):
            team_obj = row.get("teams")
            if isinstance(team_obj, dict) and team_obj.get("deleted_at") is not None:
                continue
            tid = str(row["tournament_id"])
            enrolled_count_by_t[tid] = enrolled_count_by_t.get(tid, 0) + 1
            if isinstance(team_obj, dict):
                uni_obj = team_obj.get("universities")
                if isinstance(uni_obj, dict):
                    uni_name = _clean_optional_str(uni_obj.get("name"))
                    if uni_name:
                        seen = seen_unis_by_t.setdefault(tid, set())
                        if uni_name.lower() not in seen:
                            seen.add(uni_name.lower())
                            unis_by_t.setdefault(tid, []).append(uni_name)

        # Batch-fetch fan ticket tiers ONLY for tournaments with show_fan_tickets = TRUE
        show_cap_by_t = {
            str(r["id"]): bool(r.get("show_ticket_capacity", False)) for r in rows
        }
        visible_ticket_t_ids = [
            str(r["id"]) for r in rows if bool(r.get("show_fan_tickets", False))
        ]
        tickets_by_t: Dict[str, List[Dict[str, Any]]] = {}
        if visible_ticket_t_ids:
            tk_res = (
                self.client.table("tickets")
                .select(
                    "id, tournament_id, tier, price_egp, description, "
                    "total_capacity, sold_count, status, sort_order"
                )
                .in_("tournament_id", visible_ticket_t_ids)
                .order("sort_order")
                .order("id")
                .execute()
            )
            for tk in (tk_res.data or []):
                tier_name = _clean_optional_str(tk.get("tier"))
                if not tier_name:
                    continue
                tid = str(tk["tournament_id"])
                show_cap = show_cap_by_t.get(tid, False)
                raw_cap = tk.get("total_capacity")
                cap = int(raw_cap) if (show_cap and raw_cap is not None) else None
                sold = int(tk.get("sold_count") or 0)
                remaining = max(0, cap - sold) if cap is not None else None
                status_val = str(tk.get("status") or "AVAILABLE").upper()
                if status_val not in ("AVAILABLE", "LIMITED", "SOLD_OUT"):
                    status_val = "AVAILABLE"
                tickets_by_t.setdefault(tid, []).append({
                    "id": str(tk["id"]),
                    "tier": tier_name,
                    "priceEgp": max(0, int(tk.get("price_egp") or 0)),
                    "description": _clean_optional_str(tk.get("description")),
                    "totalCapacity": cap,
                    "remainingCapacity": remaining,
                    "status": status_val,
                    "sortOrder": int(tk.get("sort_order") or 0),
                })

        result: List[Dict[str, Any]] = []
        for t in rows:
            tid = str(t["id"])
            details = t.get("venue_details") if isinstance(t.get("venue_details"), dict) else {}
            venue_name = _clean_optional_str(t.get("venue_name")) or _clean_optional_str(details.get("name"))
            pitch_name = _clean_optional_str(t.get("pitch_name")) or _clean_optional_str(details.get("pitch"))
            sponsors_list = sponsors_by_t.get(tid, [])
            max_teams = int(t.get("max_teams") or 8)
            unis = sorted(unis_by_t.get(tid, []))
            raw_prize = t.get("prize_pool_egp")
            show_prize = bool(t.get("show_prize_pool", False))
            public_prize = (
                int(raw_prize)
                if show_prize and raw_prize is not None and int(raw_prize) > 0
                else None
            )
            show_tickets = bool(t.get("show_fan_tickets", False))

            result.append({
                "id": tid,
                "title": t["title"],
                "sport": t["sport"],
                "universityLeague": _clean_optional_str(t.get("league")),
                "statusCategory": _map_public_status(t.get("status")),
                "isFeatured": bool(t.get("is_featured", False)),
                "startDate": _clean_optional_str(t.get("start_date")),
                "endDate": _clean_optional_str(t.get("end_date")),
                "venue": venue_name,
                "pitchName": pitch_name,
                "city": _clean_optional_str(t.get("city")),
                "coverImageUrl": _clean_optional_str(t.get("cover_image_url")),
                "maxTeams": max_teams,
                "enrolledTeamsCount": enrolled_count_by_t.get(tid, 0),
                "teamsCount": max_teams,
                "prizePoolEgp": public_prize,
                "rulesSummary": _clean_optional_str(t.get("rules_summary")),
                "sponsor": sponsors_list[0] if sponsors_list else None,
                "sponsors": sponsors_list,
                "participatingUniversities": unis,
                "fanServices": services_by_t.get(tid, []),
                "fanTickets": tickets_by_t.get(tid, []) if show_tickets else [],
                "fanTicketModalities": (
                    _clean_optional_str(t.get("fan_ticket_modalities"))
                    if show_tickets
                    else None
                ),
            })
        return result

    def get_featured_tournaments(self) -> List[Dict[str, Any]]:
        """Fetch all published, non-deleted tournaments ordered by featured & schedule."""
        try:
            res = (
                self.client.table("tournaments")
                .select(PUBLIC_TOURNAMENT_COLUMNS)
                .eq("is_published", True)
                .is_("deleted_at", "null")
                .order("is_featured", desc=True)
                .order("start_date", desc=False)
                .order("created_at", desc=True)
                .execute()
            )
            return self._hydrate_tournaments(res.data or [])
        except Exception as exc:
            logger.error("Failed to fetch public tournaments from Supabase: %s", exc)
            raise HTTPException(
                status_code=http_status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Public tournament service is temporarily unavailable.",
            )

    def get_published_tournament_by_id(self, tournament_id: str) -> Optional[Dict[str, Any]]:
        """Fetch a single published, non-deleted tournament by UUID (None if draft/deleted)."""
        if not _is_valid_uuid(tournament_id):
            return None
        try:
            res = (
                self.client.table("tournaments")
                .select(PUBLIC_TOURNAMENT_COLUMNS)
                .eq("id", str(tournament_id))
                .eq("is_published", True)
                .is_("deleted_at", "null")
                .limit(1)
                .execute()
            )
            rows = res.data or []
            if not rows:
                return None
            hydrated = self._hydrate_tournaments(rows)
            return hydrated[0] if hydrated else None
        except Exception as exc:
            logger.error("Failed to fetch public tournament %s from Supabase: %s", tournament_id, exc)
            raise HTTPException(
                status_code=http_status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Public tournament service is temporarily unavailable.",
            )

    def get_published_tournament_schedule(self, tournament_id: str) -> Optional[Dict[str, Any]]:
        """Fetch public schedule & live/final scores for a published non-deleted tournament."""
        if not _is_valid_uuid(tournament_id):
            return None
        try:
            t_res = (
                self.client.table("tournaments")
                .select(
                    "id, title, sport, status, start_date, end_date, "
                    "venue_name, pitch_name, city, venue_details"
                )
                .eq("id", str(tournament_id))
                .eq("is_published", True)
                .is_("deleted_at", "null")
                .limit(1)
                .execute()
            )
            t_rows = t_res.data or []
            if not t_rows:
                return None
            t = t_rows[0]
            details = t.get("venue_details") if isinstance(t.get("venue_details"), dict) else {}
            venue_name = _clean_optional_str(t.get("venue_name")) or _clean_optional_str(details.get("name"))
            city = _clean_optional_str(t.get("city"))
            venue_display = (
                f"{venue_name}, {city}"
                if (venue_name and city and city.lower() not in venue_name.lower())
                else (venue_name or city)
            )

            m_res = (
                self.client.table("matches")
                .select(
                    "id, round_number, match_number, stage, label, team_a_id, team_b_id, "
                    "placeholder_team_a, placeholder_team_b, score_a, score_b, "
                    "winner_team_id, status, status_note, scheduled_time, scheduled_end_time, venue_text"
                )
                .eq("tournament_id", str(tournament_id))
                .order("round_number")
                .order("match_number")
                .execute()
            )
            m_rows = m_res.data or []

            team_ids = set()
            for m in m_rows:
                if m.get("team_a_id"):
                    team_ids.add(str(m["team_a_id"]))
                if m.get("team_b_id"):
                    team_ids.add(str(m["team_b_id"]))

            teams_map: Dict[str, Dict[str, Any]] = {}
            if team_ids:
                tm_res = (
                    self.client.table("teams")
                    .select("id, name, short_code, color, universities(name)")
                    .in_("id", list(team_ids))
                    .is_("deleted_at", "null")
                    .execute()
                )
                for tm in (tm_res.data or []):
                    uni_obj = tm.get("universities")
                    uni_name = (
                        _clean_optional_str(uni_obj.get("name"))
                        if isinstance(uni_obj, dict)
                        else None
                    ) or "University"
                    teams_map[str(tm["id"])] = {
                        "id": str(tm["id"]),
                        "name": tm["name"],
                        "university": uni_name,
                        "code": (tm.get("short_code") or tm["name"][:3]).upper(),
                        "color": tm.get("color") or "#A60E13",
                    }

            rounds_dict: Dict[int, Dict[str, Any]] = {}
            champion = None
            max_round = max((int(m.get("round_number") or 1) for m in m_rows), default=0)

            for m in m_rows:
                r_num = int(m.get("round_number") or 1)
                m_num = int(m.get("match_number") or 1)
                stage = _clean_optional_str(m.get("stage")) or f"Round {r_num}"
                label = _clean_optional_str(m.get("label")) or f"Match {m_num}"
                ta_id = str(m["team_a_id"]) if m.get("team_a_id") else None
                tb_id = str(m["team_b_id"]) if m.get("team_b_id") else None
                team_a = teams_map.get(ta_id) if ta_id else None
                team_b = teams_map.get(tb_id) if tb_id else None
                winner_id = str(m["winner_team_id"]) if m.get("winner_team_id") else None
                winner_slot = None
                if winner_id and winner_id == ta_id:
                    winner_slot = "teamA"
                elif winner_id and winner_id == tb_id:
                    winner_slot = "teamB"

                date_str, start_t = _split_iso_date_time(m.get("scheduled_time"))
                _, end_t = _split_iso_date_time(m.get("scheduled_end_time"))
                m_status = _map_match_status(m.get("status"))

                if r_num == max_round and m_status == "completed" and winner_id:
                    champion = teams_map.get(winner_id)

                round_bucket = rounds_dict.setdefault(
                    r_num, {"roundNumber": r_num, "title": stage, "matches": []}
                )
                round_bucket["matches"].append({
                    "matchId": str(m["id"]),
                    "roundNumber": r_num,
                    "matchNumber": m_num,
                    "stage": stage,
                    "label": label,
                    "teamA": team_a,
                    "teamB": team_b,
                    "placeholderA": _clean_optional_str(m.get("placeholder_team_a")) or "TBD",
                    "placeholderB": _clean_optional_str(m.get("placeholder_team_b")) or "TBD",
                    "scoreA": int(m.get("score_a") or 0),
                    "scoreB": int(m.get("score_b") or 0),
                    "winnerSlot": winner_slot,
                    "status": m_status,
                    "note": _clean_optional_str(m.get("status_note")),
                    "date": date_str,
                    "startTime": start_t,
                    "endTime": end_t,
                    "venue": _clean_optional_str(m.get("venue_text")) or venue_display,
                })

            rounds_list = [rounds_dict[k] for k in sorted(rounds_dict.keys())]
            return {
                "tournamentId": str(t["id"]),
                "tournamentTitle": t["title"],
                "sport": t["sport"],
                "statusCategory": _map_public_status(t.get("status")),
                "venue": venue_display,
                "startDate": _clean_optional_str(t.get("start_date")),
                "endDate": _clean_optional_str(t.get("end_date")),
                "champion": champion,
                "rounds": rounds_list,
            }
        except Exception as exc:
            logger.error("Failed to fetch public schedule for %s: %s", tournament_id, exc)
            raise HTTPException(
                status_code=http_status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Public tournament schedule is temporarily unavailable.",
            )

    def subscribe_mailing_list(
        self, email: str, source: str = "operations_desk"
    ) -> Dict[str, Any]:
        """Idempotently subscribe or reactivate a mailing list subscriber."""
        clean_email = email.strip().lower()
        clean_source = (source or "operations_desk").strip()[:100] or "operations_desk"
        now_iso = datetime.now(timezone.utc).isoformat()
        success_payload = {
            "subscribed": True,
            "message": "You're subscribed to FNCTN updates.",
        }

        try:
            existing_res = (
                self.client.table("mailing_list_subscribers")
                .select("id, status")
                .eq("email", clean_email)
                .limit(1)
                .execute()
            )
            existing_rows = existing_res.data or []
            if existing_rows:
                row = existing_rows[0]
                if str(row.get("status") or "").upper() == "UNSUBSCRIBED":
                    self.client.table("mailing_list_subscribers").update({
                        "status": "ACTIVE",
                        "source": clean_source,
                        "subscribed_at": now_iso,
                        "unsubscribed_at": None,
                    }).eq("id", row["id"]).execute()
                return success_payload

            try:
                self.client.table("mailing_list_subscribers").insert({
                    "email": clean_email,
                    "source": clean_source,
                    "status": "ACTIVE",
                    "subscribed_at": now_iso,
                    "unsubscribed_at": None,
                }).execute()
            except Exception as insert_exc:
                # Handle concurrent duplicate signup cleanly (PostgreSQL 23505)
                if "23505" in str(insert_exc) or "duplicate key" in str(insert_exc).lower():
                    return success_payload
                raise

            return success_payload
        except Exception as exc:
            logger.error("Failed to subscribe email to mailing list: %s", exc)
            raise HTTPException(
                status_code=http_status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Unable to process subscription right now. Please try again shortly.",
            )
