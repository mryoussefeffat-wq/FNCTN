"""Concrete Supabase implementation of ScoutRepositoryInterface.

Persists bookmarks strictly in PostgreSQL `scout_bookmarks` scoped to `scout_id`
and returns safe public athlete DTOs with zero KYC/contact PII.
"""

from datetime import date
import logging
from typing import Any, Dict, List, Optional, Set

from fastapi import HTTPException, status
from supabase import Client, create_client
from Scouting.Repositories.Interfaces.scoutRepositoryInterface import ScoutRepositoryInterface

logger = logging.getLogger("fnctn.scout.repo")


def _compute_age(dob_str: Optional[str]) -> Optional[int]:
    if not dob_str:
        return None
    try:
        dob = date.fromisoformat(str(dob_str)[:10])
        today = date.today()
        return today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))
    except ValueError:
        return None


class SupaBaseScoutRepository(ScoutRepositoryInterface):
    def __init__(self, supabase_url: str, supabase_key: str):
        self.client: Client = create_client(supabase_url, supabase_key)

    def _get_scout_bookmark_ids(self, scout_id: str) -> Set[str]:
        res = (
            self.client.table("scout_bookmarks")
            .select("athlete_id")
            .eq("scout_id", str(scout_id))
            .execute()
        )
        return {str(row["athlete_id"]) for row in (res.data or []) if row.get("athlete_id")}

    def search_athletes(
        self,
        scout_id: str,
        sport: Optional[str] = None,
        university: Optional[str] = None,
        position: Optional[str] = None,
        min_goals: Optional[int] = None,
        search: Optional[str] = None,
        page: int = 1,
        limit: int = 20,
    ) -> Dict[str, Any]:
        try:
            bookmarked_ids = self._get_scout_bookmark_ids(scout_id)

            # Strictly select non-PII public fields only (never select email, phone, national_id, or ID card URLs)
            q = self.client.table("athlete_profiles").select(
                "user_id, sports, primary_position, date_of_birth, height_cm, dominant_foot, "
                "avatar_url, cumulative_stats, users!inner(id, full_name, deleted_at, is_active, universities(name))"
            )
            if position and position.lower() != "all":
                q = q.ilike("primary_position", f"%{position}%")

            res = q.execute()
            athletes: List[Dict[str, Any]] = []

            for item in res.data or []:
                u = item.get("users") or {}
                if u.get("deleted_at") is not None or not bool(u.get("is_active", True)):
                    continue

                uni_name = "University"
                if isinstance(u.get("universities"), dict) and u["universities"].get("name"):
                    uni_name = str(u["universities"]["name"])

                a_id = str(item.get("user_id") or u.get("id"))
                stats = item.get("cumulative_stats") or {}
                if not isinstance(stats, dict):
                    stats = {}

                primary_sport = (item.get("sports") or ["Football"])[0]
                age = _compute_age(item.get("date_of_birth")) or 20
                df = str(item.get("dominant_foot") or "Right").title()

                athletes.append({
                    "id": a_id,
                    "fullName": str(u.get("full_name") or "Athlete"),
                    "university": uni_name,
                    "sport": str(primary_sport),
                    "primaryPosition": str(item.get("primary_position") or "Player"),
                    "age": age,
                    "heightCm": item.get("height_cm"),
                    "dominantFoot": df,
                    "avatarUrl": item.get("avatar_url") or "/standard-athlete-avatar.jpg",
                    "stats": {
                        "matchesPlayed": int(stats.get("matchesPlayed", 0) or 0),
                        "goalsOrPoints": int(stats.get("goalsOrPoints", stats.get("goals", 0)) or 0),
                        "assists": int(stats.get("assists", 0) or 0),
                        "mvpAwards": int(stats.get("mvpAwards", 0) or 0),
                    },
                    "isBookmarked": a_id in bookmarked_ids,
                })

            filtered = athletes
            if search:
                s_lower = search.strip().lower()
                filtered = [
                    a
                    for a in filtered
                    if s_lower in a["fullName"].lower()
                    or s_lower in a["university"].lower()
                    or s_lower in a["primaryPosition"].lower()
                ]
            if sport and sport.lower() != "all":
                filtered = [a for a in filtered if a["sport"].lower() == sport.lower()]
            if university and university.lower() != "all":
                filtered = [a for a in filtered if university.lower() in a["university"].lower()]
            if min_goals is not None:
                filtered = [a for a in filtered if a["stats"]["goalsOrPoints"] >= min_goals]

            start = (page - 1) * limit
            return {
                "totalAthletesCount": len(filtered),
                "page": page,
                "limit": limit,
                "athletes": filtered[start : start + limit],
            }
        except Exception as exc:
            logger.error("Failed to search scouting directory: %s", exc)
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Scouting directory is temporarily unavailable.",
            )

    def toggle_bookmark(
        self, scout_id: str, athlete_id: str, notes: Optional[str]
    ) -> Dict[str, Any]:
        try:
            existing = (
                self.client.table("scout_bookmarks")
                .select("id")
                .eq("scout_id", str(scout_id))
                .eq("athlete_id", str(athlete_id))
                .limit(1)
                .execute()
            )
            if existing.data:
                self.client.table("scout_bookmarks").delete().eq(
                    "scout_id", str(scout_id)
                ).eq("athlete_id", str(athlete_id)).execute()
                return {"success": True, "isBookmarked": False}

            self.client.table("scout_bookmarks").insert({
                "scout_id": str(scout_id),
                "athlete_id": str(athlete_id),
                "notes": notes,
            }).execute()
            return {"success": True, "isBookmarked": True}
        except Exception as exc:
            logger.error("Failed to toggle scout bookmark: %s", exc)
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Unable to update scouting bookmark.",
            )
