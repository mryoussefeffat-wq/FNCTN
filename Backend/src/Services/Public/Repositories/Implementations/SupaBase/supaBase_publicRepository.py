"""Concrete Supabase implementation of PublicRepositoryInterface."""

from typing import Any, Dict, List
from supabase import Client, create_client
from Public.Repositories.Interfaces.publicRepositoryInterface import PublicRepositoryInterface


DEFAULT_SEED_FEATURED: List[Dict[str, Any]] = [
    {
        "id": "e4b2d184-7c98-4c01-a1b7-d1a293849102",
        "title": "Egyptian Collegiate Football Cup 2026",
        "sport": "Football",
        "statusCategory": "live",
        "startDate": "2026-10-15T09:00:00Z",
        "endDate": "2026-10-28T21:00:00Z",
        "venue": "Cairo University Stadium",
        "city": "Giza",
        "coverImageUrl": "https://images.unsplash.com/photo-1508098682722-e99c43a406b2",
        "teamsCount": 16,
        "sponsor": {
            "name": "Red Bull Egypt",
            "badge": "REDBULL",
            "logoUrl": "https://cdn.fnctn.eg/sponsors/redbull.png",
        },
        "fanServices": [
            {"icon": "🍔", "label": "Food Trucks"},
            {"icon": "🎧", "label": "Live DJ Sets"},
            {"icon": "🎁", "label": "Energy Giveaways"},
        ],
    },
    {
        "id": "c1f7a049-9231-4821-b1e9-918237461920",
        "title": "National Universities Padel Masters 2026",
        "sport": "Padel",
        "statusCategory": "upcoming",
        "startDate": "2026-11-05T10:00:00Z",
        "endDate": "2026-11-08T22:00:00Z",
        "venue": "New Cairo Athletic Club",
        "city": "New Cairo",
        "coverImageUrl": "https://images.unsplash.com/photo-1554068865-24cecd4e34b8",
        "teamsCount": 32,
        "sponsor": {
            "name": "Vodafone Egypt",
            "badge": "VODAFONE",
            "logoUrl": "https://cdn.fnctn.eg/sponsors/vodafone.png",
        },
        "fanServices": [
            {"icon": "🎾", "label": "Padel Clinic Demos"},
            {"icon": "🥤", "label": "Hydration Lounges"},
        ],
    },
    {
        "id": "a9e8b7c6-5d4e-3f2a-1b0c-9876543210fe",
        "title": "All-Egypt Collegiate Basketball Classic 2025",
        "sport": "Basketball",
        "statusCategory": "past",
        "startDate": "2025-12-10T14:00:00Z",
        "endDate": "2025-12-22T20:00:00Z",
        "venue": "AUC Sports Center Arena",
        "city": "New Cairo",
        "coverImageUrl": "https://images.unsplash.com/photo-1546519638-68e109498ffc",
        "teamsCount": 12,
        "sponsor": {
            "name": "Nike Sports",
            "badge": "NIKE",
            "logoUrl": "https://cdn.fnctn.eg/sponsors/nike.png",
        },
        "fanServices": [
            {"icon": "🏀", "label": "All-Star Dunk Contest"},
            {"icon": "🏆", "label": "Championship Trophy Area"},
        ],
    },
]


class SupaBasePublicRepository(PublicRepositoryInterface):
    def __init__(self, supabase_url: str, supabase_key: str):
        self.client: Client = create_client(supabase_url, supabase_key)

    def get_featured_tournaments(self) -> List[Dict[str, Any]]:
        """Fetch featured tournaments from Supabase, falling back to initial showcase if empty."""
        try:
            res = (
                self.client.table("tournaments")
                .select("id, title, sport, city, cover_image_url, status, start_date, end_date, venue_details, max_teams")
                .limit(6)
                .execute()
            )

            tournaments = res.data or []
            if not tournaments:
                return DEFAULT_SEED_FEATURED

            result: List[Dict[str, Any]] = []
            for t in tournaments:
                t_id = t["id"]

                # Fetch Sponsors
                sponsors_res = (
                    self.client.table("tournament_sponsors")
                    .select("name, badge, logo_url")
                    .eq("tournament_id", t_id)
                    .limit(1)
                    .execute()
                )
                sponsor_data = sponsors_res.data[0] if (sponsors_res.data and len(sponsors_res.data) > 0) else None
                sponsor = {
                    "name": sponsor_data.get("name", "FNCTN Partner") if sponsor_data else "FNCTN Official",
                    "badge": sponsor_data.get("badge", "FNCTN") if sponsor_data else "FNCTN",
                    "logoUrl": sponsor_data.get("logo_url") if sponsor_data else None,
                }

                # Fetch Fan Services
                services_res = (
                    self.client.table("tournament_fan_services")
                    .select("icon, label")
                    .eq("tournament_id", t_id)
                    .eq("enabled", True)
                    .execute()
                )
                fan_services = services_res.data or []

                venue_name = "University Sports Complex"
                if isinstance(t.get("venue_details"), dict):
                    venue_name = t["venue_details"].get("name", venue_name)

                status_category = (t.get("status") or "upcoming").lower()

                result.append({
                    "id": str(t["id"]),
                    "title": t["title"],
                    "sport": t["sport"],
                    "statusCategory": status_category,
                    "startDate": str(t["start_date"] or "2026-10-15T09:00:00Z"),
                    "endDate": str(t["end_date"] or "2026-10-28T21:00:00Z"),
                    "venue": venue_name,
                    "city": t.get("city") or "Cairo",
                    "coverImageUrl": t.get("cover_image_url") or "https://images.unsplash.com/photo-1508098682722-e99c43a406b2",
                    "teamsCount": t.get("max_teams") or 16,
                    "sponsor": sponsor,
                    "fanServices": fan_services if fan_services else [{"icon": "🏆", "label": "Championship Trophy Area"}],
                })

            return result
        except Exception as e:
            print(f"[WARN] Failed to fetch featured tournaments from Supabase: {e}")
            return DEFAULT_SEED_FEATURED
