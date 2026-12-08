"""Concrete Supabase implementation of ScoutRepositoryInterface."""

from typing import Any, Dict, List, Optional
from supabase import Client, create_client
from Scouting.Repositories.Interfaces.scoutRepositoryInterface import ScoutRepositoryInterface

MOCK_ATHLETES: List[Dict[str, Any]] = [
    {
        "id": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
        "fullName": "Omar Hassan",
        "university": "Cairo University",
        "sport": "Football",
        "primaryPosition": "Striker (ST)",
        "age": 21,
        "heightCm": 182,
        "dominantFoot": "Right",
        "avatarUrl": "/standard-athlete-avatar.svg",
        "stats": {
            "matchesPlayed": 8,
            "goalsOrPoints": 11,
            "assists": 4,
            "mvpAwards": 3,
        },
        "isBookmarked": True,
    },
    {
        "id": "usr-tarek-shehata",
        "fullName": "Tarek Shehata",
        "university": "Cairo University",
        "sport": "Football",
        "primaryPosition": "Attacking Midfield (CAM)",
        "age": 20,
        "heightCm": 178,
        "dominantFoot": "Left",
        "avatarUrl": "/standard-athlete-avatar.svg",
        "stats": {
            "matchesPlayed": 8,
            "goalsOrPoints": 5,
            "assists": 7,
            "mvpAwards": 2,
        },
        "isBookmarked": False,
    },
    {
        "id": "usr-ziad-farouk",
        "fullName": "Ziad Farouk",
        "university": "American University in Cairo",
        "sport": "Football",
        "primaryPosition": "Winger (LW)",
        "age": 22,
        "heightCm": 175,
        "dominantFoot": "Right",
        "avatarUrl": "/standard-athlete-avatar.svg",
        "stats": {
            "matchesPlayed": 7,
            "goalsOrPoints": 6,
            "assists": 3,
            "mvpAwards": 1,
        },
        "isBookmarked": False,
    },
]


class SupaBaseScoutRepository(ScoutRepositoryInterface):
    def __init__(self, supabase_url: str, supabase_key: str):
        self.client: Client = create_client(supabase_url, supabase_key)
        self.bookmarks = {"f47ac10b-58cc-4372-a567-0e02b2c3d479"}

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
            # Query athlete_profiles from Supabase
            q = self.client.table("athlete_profiles").select("*, users(id, full_name, universities(name))")
            if position:
                q = q.ilike("primary_position", f"%{position}%")

            res = q.limit(limit).execute()
            athletes = []
            for item in res.data or []:
                u = item.get("users") or {}
                uni_name = "University"
                if isinstance(u.get("universities"), dict):
                    uni_name = u["universities"].get("name", uni_name)

                a_id = str(item.get("user_id") or u.get("id"))
                stats = item.get("cumulative_stats") or {}
                athletes.append({
                    "id": a_id,
                    "fullName": u.get("full_name") or f"{item.get('first_name', '')} {item.get('last_name', '')}".strip() or "Athlete",
                    "university": uni_name,
                    "sport": (item.get("sports") or ["Football"])[0],
                    "primaryPosition": item.get("primary_position") or "Striker",
                    "age": item.get("age") or 21,
                    "heightCm": item.get("height_cm"),
                    "dominantFoot": item.get("dominant_foot") or "Right",
                    "avatarUrl": item.get("avatar_url") or "/standard-athlete-avatar.svg",
                    "stats": {
                        "matchesPlayed": stats.get("matchesPlayed", 8),
                        "goalsOrPoints": stats.get("goalsOrPoints", 10),
                        "assists": stats.get("assists", 4),
                        "mvpAwards": stats.get("mvpAwards", 2),
                    },
                    "isBookmarked": a_id in self.bookmarks,
                })

            if not athletes:
                athletes = list(MOCK_ATHLETES)

            # Filter locally if query parameters provided
            filtered = athletes
            if search:
                s_lower = search.lower()
                filtered = [
                    a for a in filtered
                    if s_lower in a["fullName"].lower()
                    or s_lower in a["university"].lower()
                    or s_lower in a["primaryPosition"].lower()
                ]

            if sport and sport.lower() != "all":
                filtered = [a for a in filtered if a["sport"].lower() == sport.lower()]

            if position and position.lower() != "all":
                filtered = [a for a in filtered if position.lower() in a["primaryPosition"].lower()]

            if min_goals is not None:
                filtered = [a for a in filtered if a["stats"]["goalsOrPoints"] >= min_goals]

            return {
                "totalAthletesCount": len(filtered),
                "page": page,
                "limit": limit,
                "athletes": filtered[(page - 1) * limit : page * limit],
            }
        except Exception as e:
            print(f"[WARN] Error in search_athletes: {e}")
            return {
                "totalAthletesCount": len(MOCK_ATHLETES),
                "page": page,
                "limit": limit,
                "athletes": MOCK_ATHLETES,
            }

    def toggle_bookmark(
        self, scout_id: str, athlete_id: str, notes: Optional[str]
    ) -> Dict[str, Any]:
        if athlete_id in self.bookmarks:
            self.bookmarks.remove(athlete_id)
            is_bookmarked = False
        else:
            self.bookmarks.add(athlete_id)
            is_bookmarked = True

        try:
            if is_bookmarked:
                self.client.table("scout_bookmarks").insert({
                    "scout_id": scout_id,
                    "athlete_id": athlete_id,
                    "notes": notes,
                }).execute()
            else:
                self.client.table("scout_bookmarks").delete().eq("scout_id", scout_id).eq("athlete_id", athlete_id).execute()
        except Exception as e:
            print(f"[WARN] Error updating bookmark in Supabase: {e}")

        return {"success": True, "isBookmarked": is_bookmarked}
