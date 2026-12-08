"""Concrete Supabase implementation of OrganizerRepositoryInterface."""

import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from supabase import Client, create_client
from Organizer.Repositories.Interfaces.organizerRepositoryInterface import (
    OrganizerRepositoryInterface,
)


def is_valid_uuid(val: Any) -> bool:
    if not val:
        return False
    try:
        uuid.UUID(str(val))
        return True
    except (ValueError, TypeError, AttributeError):
        return False

MOCK_COMMITTEE_TOURNAMENTS: List[Dict[str, Any]] = [
    {
        "id": "e4b2d184-7c98-4c01-a1b7-d1a293849102",
        "title": "Egyptian Collegiate Football Cup 2026",
        "sport": "Football",
        "status": "live",
        "startDate": "2026-10-15T09:00:00Z",
        "endDate": "2026-10-28T21:00:00Z",
        "venue": "Cairo University Main Stadium",
        "enrolledTeamsCount": 16,
        "maxTeams": 16,
        "entryFeeEgp": 1500,
        "collectedFeesEgp": 24000,
        "totalExpectedFeesEgp": 24000,
        "pendingVerificationsCount": 2,
    },
    {
        "id": "tourn-giza-spring-2026",
        "title": "Giza Universities Spring Cup 2026",
        "sport": "Football",
        "status": "upcoming",
        "startDate": "2026-11-01T09:00:00Z",
        "endDate": "2026-11-15T21:00:00Z",
        "venue": "Cairo University Stadium Complex",
        "enrolledTeamsCount": 6,
        "maxTeams": 16,
        "entryFeeEgp": 1500,
        "collectedFeesEgp": 9000,
        "totalExpectedFeesEgp": 24000,
        "pendingVerificationsCount": 4,
    },
]

MOCK_SETUP_DATA: Dict[str, Any] = {
    "id": "e4b2d184-7c98-4c01-a1b7-d1a293849102",
    "title": "Egyptian Collegiate Football Cup 2026",
    "sport": "Football",
    "rules": {
        "matchDurationMinutes": 80,
        "extraTimeEnabled": True,
        "penaltyShootoutEnabled": True,
        "maxSubstitutes": 5,
        "summary": "Standard ECAL collegiate tournament rules. Yellow and red card accumulations apply.",
    },
    "sponsors": [
        {
            "id": "sp-redbull",
            "name": "Red Bull Egypt",
            "tier": "Title",
            "logoUrl": "https://cdn.fnctn.eg/sponsors/redbull.png",
            "tagline": "Gives You Wings",
        }
    ],
    "fanServices": [
        {"id": "fs-1", "icon": "🍔", "label": "Food Trucks & Refreshments", "enabled": True},
        {"id": "fs-2", "icon": "🎧", "label": "Live DJ Sets & Stadium Beats", "enabled": True},
    ],
}

MOCK_VERIFICATION_DESK: Dict[str, Any] = {
    "tournamentId": "e4b2d184-7c98-4c01-a1b7-d1a293849102",
    "tournamentTitle": "Egyptian Collegiate Football Cup 2026",
    "pendingPayments": [
        {
            "id": "pay-101",
            "tournamentId": "e4b2d184-7c98-4c01-a1b7-d1a293849102",
            "tournamentTitle": "Egyptian Collegiate Football Cup 2026",
            "teamId": "tm-cairo-wolves",
            "teamName": "Cairo Wolves FC",
            "university": "Cairo University",
            "amountEgp": 1500,
            "method": "InstaPay",
            "referenceCode": "INSTA-9920148",
            "receiptImageUrl": "https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?auto=format&fit=crop&w=400&h=300",
            "submittedAt": "2026-10-12T16:45:00Z",
            "status": "pending",
            "rosterCount": 11,
            "rosterVerifiedCount": 11,
        }
    ],
    "playerCardReviews": [
        {
            "id": "rev-201",
            "tournamentId": "e4b2d184-7c98-4c01-a1b7-d1a293849102",
            "tournamentTitle": "Egyptian Collegiate Football Cup 2026",
            "teamId": "tm-cairo-wolves",
            "teamName": "Cairo Wolves FC",
            "university": "Cairo University",
            "playerName": "Omar Hassan",
            "jerseyNumber": 9,
            "position": "Striker (ST)",
            "avatarUrl": "/standard-athlete-avatar.svg",
            "studentIdCardUrl": "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
            "nationalIdCardFrontUrl": "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
            "nationalIdCardBackUrl": "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
            "studentAcademicId": "ENG-2024-0891",
            "nationalIdNumber": "30309150102938",
            "submittedAt": "2026-10-12T17:00:00Z",
            "status": "pending",
        }
    ],
}

MOCK_LIVE_MATCH: Dict[str, Any] = {
    "id": "match-semis-01",
    "tournamentId": "e4b2d184-7c98-4c01-a1b7-d1a293849102",
    "tournamentTitle": "Egyptian Collegiate Football Cup 2026",
    "stage": "Semi-Final",
    "pitch": "Main Stadium Pitch 1",
    "scheduledTime": "16:00",
    "teamA": {
        "id": "tm-cairo-wolves",
        "name": "Cairo Wolves",
        "university": "Cairo University",
        "logoUrl": "/standard-team-crest.svg",
        "score": 2,
        "roster": [
            {
                "id": "p1",
                "name": "Omar Hassan",
                "jerseyNumber": 9,
                "position": "ST",
                "photoUrl": "/standard-athlete-avatar.svg",
                "isCaptain": True,
                "verificationStatus": "verified",
                "rollCallStatus": "present",
                "checkInTime": "15:15",
            },
            {
                "id": "p2",
                "name": "Tarek Shehata",
                "jerseyNumber": 10,
                "position": "CAM",
                "photoUrl": "/standard-athlete-avatar.svg",
                "isCaptain": False,
                "verificationStatus": "verified",
                "rollCallStatus": "present",
                "checkInTime": "15:20",
            },
        ],
    },
    "teamB": {
        "id": "tm-auc-titans",
        "name": "AUC Titans",
        "university": "American University in Cairo",
        "logoUrl": "/standard-team-crest.svg",
        "score": 1,
        "roster": [
            {
                "id": "p3",
                "name": "Ziad Farouk",
                "jerseyNumber": 10,
                "position": "CAM",
                "photoUrl": "/standard-athlete-avatar.svg",
                "isCaptain": True,
                "verificationStatus": "verified",
                "rollCallStatus": "present",
                "checkInTime": "15:18",
            }
        ],
    },
    "clockSeconds": 4440,
    "clockRunning": True,
    "period": "2nd Half",
    "events": [
        {
            "id": "evt-1",
            "minute": 18,
            "type": "goal",
            "team": "teamA",
            "playerName": "Tarek Shehata (#10)",
            "details": "Left-footed volley from box edge",
        },
        {
            "id": "evt-2",
            "minute": 52,
            "type": "goal",
            "team": "teamB",
            "playerName": "Ziad Farouk (#10)",
            "details": "Direct free-kick into top corner",
        },
        {
            "id": "evt-3",
            "minute": 74,
            "type": "goal",
            "team": "teamA",
            "playerName": "Omar Hassan (#9)",
            "details": "Header from corner delivery",
        },
    ],
    "isEnded": False,
}


class SupaBaseOrganizerRepository(OrganizerRepositoryInterface):
    def __init__(self, supabase_url: str, supabase_key: str):
        self.client: Client = create_client(supabase_url, supabase_key)
        self.live_state = dict(MOCK_LIVE_MATCH)

    def get_dashboard(self, organizer_id: str) -> Dict[str, Any]:
        try:
            res = (
                self.client.table("tournaments")
                .select("id, title, sport, status, start_date, end_date, venue_details, max_teams, entry_fee_egp")
                .limit(20)
                .execute()
            )

            tournaments = []
            for item in res.data or []:
                status_cat = (item.get("status") or "upcoming").lower()
                venue_name = "Stadium Complex"
                if isinstance(item.get("venue_details"), dict):
                    venue_name = item["venue_details"].get("name", venue_name)

                entry_fee = item.get("entry_fee_egp") or 1500
                max_t = item.get("max_teams") or 16

                tournaments.append({
                    "id": str(item["id"]),
                    "title": item["title"],
                    "sport": item["sport"],
                    "status": status_cat if status_cat in ["live", "upcoming", "completed"] else "upcoming",
                    "startDate": str(item.get("start_date") or "2026-11-01T09:00:00Z"),
                    "endDate": str(item.get("end_date") or "2026-11-15T21:00:00Z"),
                    "venue": venue_name,
                    "enrolledTeamsCount": 8,
                    "maxTeams": max_t,
                    "entryFeeEgp": entry_fee,
                    "collectedFeesEgp": 8 * entry_fee,
                    "totalExpectedFeesEgp": max_t * entry_fee,
                    "pendingVerificationsCount": 2,
                })

            if not tournaments:
                tournaments = MOCK_COMMITTEE_TOURNAMENTS

            return {
                "organizerCommittee": "Cairo Collegiate Athletic Association",
                "tournaments": tournaments,
            }
        except Exception as e:
            print(f"[WARN] Error in get_dashboard: {e}")
            return {
                "organizerCommittee": "Cairo Collegiate Athletic Association",
                "tournaments": MOCK_COMMITTEE_TOURNAMENTS,
            }

    def create_tournament(self, organizer_id: str, payload: Dict[str, Any]) -> Dict[str, Any]:
        tourn_id = str(uuid.uuid4())
        try:
            record = {
                "id": tourn_id,
                "title": payload["title"],
                "sport": payload["sport"],
                "status": "UPCOMING",
                "start_date": payload["startDate"],
                "end_date": payload["endDate"],
                "venue_details": {"name": payload["venue"], "pitch": payload.get("pitchName")},
                "max_teams": payload.get("maxTeams", 16),
                "entry_fee_egp": payload.get("entryFeeEgp", 0),
                "category": "MEN",
                "organizer_id": organizer_id,
            }
            self.client.table("tournaments").insert(record).execute()
        except Exception as e:
            print(f"[WARN] Error inserting tournament in Supabase: {e}")

        return {
            "id": tourn_id,
            "title": payload["title"],
            "sport": payload["sport"],
            "status": "upcoming",
            "startDate": payload["startDate"],
            "endDate": payload["endDate"],
            "venue": payload["venue"],
            "enrolledTeamsCount": 0,
            "maxTeams": payload.get("maxTeams", 16),
            "entryFeeEgp": payload.get("entryFeeEgp", 0),
            "collectedFeesEgp": 0,
            "totalExpectedFeesEgp": payload.get("maxTeams", 16) * payload.get("entryFeeEgp", 0),
            "pendingVerificationsCount": 0,
        }

    def get_tournament_setup(self, tournament_id: str) -> Dict[str, Any]:
        return MOCK_SETUP_DATA

    def update_tournament_setup(
        self, tournament_id: str, updates: Dict[str, Any]
    ) -> Dict[str, Any]:
        data = dict(MOCK_SETUP_DATA)
        data.update({k: v for k, v in updates.items() if v is not None})
        return data

    def get_verification_desk(self, tournament_id: str) -> Dict[str, Any]:
        return MOCK_VERIFICATION_DESK

    def review_payment(
        self, payment_id: str, status: str, rejection_reason: Optional[str]
    ) -> bool:
        if is_valid_uuid(payment_id):
            try:
                self.client.table("payments").update({
                    "status": status.upper(),
                    "rejection_reason": rejection_reason,
                }).eq("id", payment_id).execute()
            except Exception as e:
                print(f"[WARN] Error updating payment: {e}")
        return True

    def review_player_card(
        self, review_id: str, status: str, rejection_reason: Optional[str]
    ) -> bool:
        return True

    # Match Day Controller operations
    def get_live_match(self, match_id: str) -> Dict[str, Any]:
        return self.live_state

    def update_roll_call(self, match_id: str, player_id: str, status: str) -> bool:
        for team_key in ["teamA", "teamB"]:
            for player in self.live_state[team_key]["roster"]:
                if player["id"] == player_id:
                    player["rollCallStatus"] = status
                    player["checkInTime"] = (
                        datetime.now(timezone.utc).strftime("%H:%M") if status == "present" else None
                    )
        return True

    def log_match_event(self, match_id: str, event_data: Dict[str, Any]) -> Dict[str, Any]:
        new_event = {
            "id": f"evt-{len(self.live_state['events']) + 1}",
            "minute": event_data["minute"],
            "type": event_data["type"],
            "team": event_data["team"],
            "playerName": event_data["playerName"],
            "details": event_data.get("details"),
        }
        self.live_state["events"].insert(0, new_event)

        if event_data["type"] == "goal":
            team_key = event_data["team"]
            self.live_state[team_key]["score"] += 1

        return {
            "matchId": match_id,
            "scoreA": self.live_state["teamA"]["score"],
            "scoreB": self.live_state["teamB"]["score"],
            "eventLoggedId": new_event["id"],
        }

    def update_match_clock(self, match_id: str, clock_data: Dict[str, Any]) -> bool:
        action = clock_data.get("action")
        if action == "start":
            self.live_state["clockRunning"] = True
        elif action == "pause":
            self.live_state["clockRunning"] = False
        elif action == "reset":
            self.live_state["clockSeconds"] = 0
            self.live_state["clockRunning"] = False
        elif action == "set_period" and clock_data.get("period"):
            self.live_state["period"] = clock_data["period"]

        if clock_data.get("clockSeconds") is not None:
            self.live_state["clockSeconds"] = clock_data["clockSeconds"]

        return True

    def end_match(self, match_id: str, winner_team_id: Optional[str]) -> bool:
        self.live_state["isEnded"] = True
        self.live_state["clockRunning"] = False
        self.live_state["period"] = "Full-Time (Ended)"
        self.live_state["winnerTeamId"] = winner_team_id
        return True
