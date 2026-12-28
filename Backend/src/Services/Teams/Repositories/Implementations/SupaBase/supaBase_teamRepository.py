"""Concrete Supabase implementation of TeamRepositoryInterface."""

import random
import secrets
import string
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from supabase import Client, create_client
from Teams.Repositories.Interfaces.teamRepositoryInterface import TeamRepositoryInterface


def is_valid_uuid(val: Any) -> bool:
    if not val:
        return False
    try:
        uuid.UUID(str(val))
        return True
    except (ValueError, TypeError, AttributeError):
        return False

MOCK_OPEN_TOURNAMENTS: List[Dict[str, Any]] = [
    {
        "id": "e4b2d184-7c98-4c01-a1b7-d1a293849102",
        "title": "Egyptian Collegiate Football Cup 2026",
        "sport": "Football",
        "dates": "Oct 15 – Oct 28, 2026",
        "venue": "Cairo University Stadium",
        "entryFee": "EGP 1,500 / Team",
        "minTeamSize": 11,
    },
    {
        "id": "c1f7a049-9231-4821-b1e9-918237461920",
        "title": "National Universities Padel Masters 2026",
        "sport": "Padel",
        "dates": "Nov 05 – Nov 08, 2026",
        "venue": "New Cairo Athletic Club",
        "entryFee": "EGP 600 / Pair",
        "minTeamSize": 2,
    },
]

MOCK_DEFAULT_TEAM: Dict[str, Any] = {
    "id": "tm-cairo-wolves",
    "name": "Cairo Wolves FC",
    "code": "CAI-782",
    "sport": "Football",
    "university": "Cairo University",
    "logoUrl": "/standard-team-crest.svg",
    "color": "#A60E13",
    "captainId": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
    "captainName": "Omar Hassan",
    "createdAt": "2026-09-15T10:00:00Z",
    "record": {"wins": 7, "losses": 0, "draws": 1},
    "roster": [
        {
            "id": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
            "name": "Omar Hassan",
            "role": "Captain",
            "jerseyNumber": 9,
            "position": "ST",
            "university": "Cairo University",
            "avatarUrl": "/standard-athlete-avatar.svg",
            "verificationStatus": "not_uploaded",
        },
        {
            "id": "usr-tarek-shehata",
            "name": "Tarek Shehata",
            "role": "Player",
            "jerseyNumber": 10,
            "position": "CAM",
            "university": "Cairo University",
            "avatarUrl": "/standard-athlete-avatar.svg",
            "verificationStatus": "under_review",
        },
    ],
    "appliedTournaments": [
        {
            "tournamentId": "e4b2d184-7c98-4c01-a1b7-d1a293849102",
            "tournamentTitle": "Egyptian Collegiate Football Cup 2026",
            "appliedAt": "2026-10-02T14:30:00Z",
            "status": "approved",
            "seedGroup": "Group A",
        }
    ],
}


def _map_member_role(role: Optional[str]) -> str:
    if not role:
        return "Player"
    r = str(role).strip().title()
    if r in ["Captain", "Player", "Substitute"]:
        return r
    return "Player"


def _map_verification_status(db_status: Optional[str]) -> str:
    if not db_status:
        return "not_uploaded"
    s = str(db_status).upper()
    if s == "APPROVED":
        return "verified"
    elif s == "PENDING":
        return "under_review"
    elif s in ["ACTION_REQUIRED", "REJECTED"]:
        return "action_required"
    elif s == "NOT_UPLOADED":
        return "not_uploaded"
    return "not_uploaded"


def compute_athlete_verification_status(
    student_id_url: Optional[str],
    national_id_url: Optional[str],
    db_status: Optional[str],
) -> str:
    has_sid = bool(student_id_url)
    has_nid = bool(national_id_url)
    s = str(db_status or "").upper()

    if has_sid and has_nid:
        if s == "APPROVED":
            return "verified"
        elif s in ["ACTION_REQUIRED", "REJECTED"]:
            return "action_required"
        else:
            return "under_review"
    elif has_sid or has_nid:
        return "under_review"
    else:
        return "not_uploaded"


def _map_approval_status(status: Optional[str]) -> str:
    if not status:
        return "applied"
    s = str(status).upper()
    if s == "APPROVED":
        return "approved"
    elif s == "REJECTED":
        return "rejected"
    return "applied"


class SupaBaseTeamRepository(TeamRepositoryInterface):
    def __init__(self, supabase_url: str, supabase_key: str):
        self.client: Client = create_client(supabase_url, supabase_key)

    def _generate_code(self) -> str:
        consonants = "BCDFGHJKLMNPQRSTVWXYZ"
        digits = "0123456789"
        letters_part = "".join(secrets.choice(consonants) for _ in range(3))
        digits_part = "".join(secrets.choice(digits) for _ in range(3))
        return f"{letters_part}{digits_part}"

    def _format_team_dict(self, t: Dict[str, Any], default_user_id: Optional[str] = None) -> Dict[str, Any]:
        team_id = t["id"]
        roster = []
        captain_name = "Captain"
        owner_id = str(t.get("owner_id") or "")
        try:
            roster_res = (
                self.client.table("team_members")
                .select("user_id, role, users(id, full_name, student_id_card_url, national_id_front_url, verification_status, universities(name))")
                .eq("team_id", team_id)
                .eq("status", "ACTIVE")
                .execute()
            )
            for m in roster_res.data or []:
                u = m.get("users") or {}
                member_id = str(u.get("id") or m.get("user_id"))
                uni_name = "Cairo University"
                if isinstance(u.get("universities"), dict):
                    uni_name = u["universities"].get("name", uni_name)

                m_name = u.get("full_name") or "Athlete"
                m_role = _map_member_role(m.get("role"))
                if member_id == owner_id or m_role == "Captain":
                    captain_name = m_name

                v_status = compute_athlete_verification_status(
                    u.get("student_id_card_url"),
                    u.get("national_id_front_url"),
                    u.get("verification_status"),
                )

                roster.append({
                    "id": member_id,
                    "name": m_name,
                    "role": m_role,
                    "jerseyNumber": 10,
                    "position": "Player",
                    "university": uni_name,
                    "avatarUrl": "/standard-athlete-avatar.svg",
                    "verificationStatus": v_status,
                })
        except Exception as r_err:
            print(f"[WARN] Failed to fetch roster for team {team_id}: {r_err}")

        # Applied Tournaments
        applied = []
        try:
            applied_res = (
                self.client.table("tournament_teams")
                .select("tournament_id, approval_status, tournaments(title)")
                .eq("team_id", team_id)
                .execute()
            )
            for app in applied_res.data or []:
                tr = app.get("tournaments") or {}
                applied.append({
                    "tournamentId": str(app["tournament_id"]),
                    "tournamentTitle": tr.get("title") or "Tournament",
                    "appliedAt": "2026-10-02T14:30:00Z",
                    "status": _map_approval_status(app.get("approval_status")),
                })
        except Exception:
            pass

        return {
            "id": str(t["id"]),
            "name": t["name"],
            "code": t.get("invite_code") or "CAI-782",
            "sport": t["sport"],
            "university": t.get("university") or "Cairo University",
            "logoUrl": t.get("logo_url") or "/standard-team-crest.svg",
            "color": t.get("color") or "#A60E13",
            "captainId": owner_id or default_user_id or "",
            "captainName": captain_name,
            "createdAt": t.get("created_at") or "2026-09-15T10:00:00Z",
            "record": {"wins": 0, "losses": 0, "draws": 0},
            "roster": roster,
            "appliedTournaments": applied,
        }

    def get_teams_hub(self, user_id: str) -> Dict[str, Any]:
        try:
            teams_list = []
            if is_valid_uuid(user_id):
                # Query Teams user is a member of
                members_res = (
                    self.client.table("team_members")
                    .select("team_id, role, teams(*)")
                    .eq("user_id", user_id)
                    .eq("status", "ACTIVE")
                    .execute()
                )

                if members_res.data:
                    for row in members_res.data:
                        t = row.get("teams")
                        if not t:
                            continue
                        teams_list.append(self._format_team_dict(t, default_user_id=user_id))



            # Fetch open tournaments from database (strictly UPCOMING only)
            try:
                open_res = (
                    self.client.table("tournaments")
                    .select("id, title, sport, start_date, end_date, venue_details, entry_fee_egp, max_teams, status, min_team_size")
                    .eq("status", "UPCOMING")
                    .limit(50)
                    .execute()
                )
            except Exception:
                open_res = (
                    self.client.table("tournaments")
                    .select("id, title, sport, start_date, end_date, venue_details, entry_fee_egp, max_teams, status")
                    .eq("status", "UPCOMING")
                    .limit(50)
                    .execute()
                )

            open_tournaments = []
            for item in open_res.data or []:
                v_name = "Cairo University Stadium"
                vd = item.get("venue_details")
                if isinstance(vd, dict) and vd.get("name"):
                    v_name = vd["name"]
                elif isinstance(vd, str) and vd.strip():
                    v_name = vd.strip()

                sport = item.get("sport") or "Football"
                start = str(item.get("start_date") or "")[:10]
                end = str(item.get("end_date") or "")[:10]
                dates_str = f"{start} - {end}" if start and end else "2026 Season"

                fee = item.get("entry_fee_egp")
                entry_fee_str = f"EGP {fee:,} / Team" if fee else "Free / Sponsored"

                min_size = item.get("min_team_size")
                if min_size is None or not isinstance(min_size, int) or min_size < 1:
                    min_size = 1

                open_tournaments.append({
                    "id": str(item["id"]),
                    "title": item["title"],
                    "sport": sport,
                    "dates": dates_str,
                    "venue": v_name,
                    "entryFee": entry_fee_str,
                    "minTeamSize": min_size,
                    "status": "UPCOMING",
                })

            return {
                "teams": teams_list,
                "openTournaments": open_tournaments,
            }
        except Exception as e:
            print(f"[WARN] Error in get_teams_hub: {e}")
            return {
                "teams": [],
                "openTournaments": [],
            }

    def get_team_by_name(self, name: str) -> Optional[Dict[str, Any]]:
        clean_name = name.strip()
        if not clean_name:
            return None
        try:
            team_res = (
                self.client.table("teams")
                .select("id, name, invite_code")
                .ilike("name", clean_name)
                .limit(1)
                .execute()
            )
            if team_res.data:
                return team_res.data[0]
            return None
        except Exception as e:
            print(f"[WARN] Error in get_team_by_name: {e}")
            return None

    def create_team(self, user_id: str, payload: Dict[str, Any]) -> Dict[str, Any]:
        clean_name = payload["name"].strip()
        existing = self.get_team_by_name(clean_name)
        if existing:
            raise ValueError(f"A team named '{clean_name}' already exists. Please choose a different name.")

        effective_user_id = user_id if is_valid_uuid(user_id) else "f47ac10b-58cc-4372-a567-0e02b2c3d479"
        university_id = None
        try:
            if is_valid_uuid(effective_user_id):
                u_res = self.client.table("users").select("university_id").eq("id", effective_user_id).limit(1).execute()
                if u_res.data and u_res.data[0].get("university_id"):
                    university_id = u_res.data[0]["university_id"]
            if not university_id:
                uni_res = self.client.table("universities").select("id").limit(1).execute()
                if uni_res.data:
                    university_id = uni_res.data[0]["id"]
        except Exception:
            pass

        # Retry loop (up to 5 attempts) to generate invite_code and insert into teams
        inserted_team = None
        last_error = None
        for attempt in range(5):
            team_id = str(uuid.uuid4())
            code = self._generate_code()
            new_team = {
                "id": team_id,
                "name": clean_name,
                "sport": payload["sport"],
                "color": payload.get("color") or "#A60E13",
                "logo_url": payload.get("logoUrl") or "",
                "owner_id": effective_user_id,
                "university_id": university_id,
                "category": "MEN",
                "invite_code": code,
            }
            try:
                res = self.client.table("teams").insert(new_team).execute()
                if res.data:
                    inserted_team = new_team
                    break
            except Exception as e:
                last_error = e
                print(f"[WARN] Collision or error on attempt {attempt + 1} inserting team with code '{code}': {e}")
                continue

        if not inserted_team:
            raise RuntimeError(f"Failed to generate unique team invitation code after 5 attempts: {last_error}")

        # Insert creator as CAPTAIN into team_members.
        # If it fails, delete the newly created row from teams so we don't leave an orphan team without a captain.
        try:
            self.client.table("team_members").insert({
                "team_id": inserted_team["id"],
                "user_id": effective_user_id,
                "role": "CAPTAIN",
                "status": "ACTIVE",
            }).execute()
        except Exception as captain_err:
            print(f"[ERROR] Failed to insert creator as captain: {captain_err}. Rolling back created team.")
            try:
                self.client.table("teams").delete().eq("id", inserted_team["id"]).execute()
            except Exception as rollback_err:
                print(f"[CRITICAL] Rollback deletion of team '{inserted_team['id']}' failed: {rollback_err}")
            raise RuntimeError("Failed to assign captain status to newly created team.") from captain_err

        return self._format_team_dict(inserted_team, default_user_id=user_id)

    def join_team_by_code(self, user_id: str, code: str) -> Optional[Dict[str, Any]]:
        clean_code = code.replace("-", "").replace(" ", "").upper()
        effective_user_id = user_id if is_valid_uuid(user_id) else "f47ac10b-58cc-4372-a567-0e02b2c3d479"
        try:
            team_res = (
                self.client.table("teams")
                .select("*, universities(id, name)")
                .eq("invite_code", clean_code)
                .limit(1)
                .execute()
            )
            if not team_res.data:
                return None

            t = team_res.data[0]
            team_id = t["id"]

            # University eligibility check: athlete can only join teams from their university
            user_data: Dict[str, Any] = {}
            if is_valid_uuid(effective_user_id):
                user_res = (
                    self.client.table("users")
                    .select("university_id, universities(id, name)")
                    .eq("id", effective_user_id)
                    .limit(1)
                    .execute()
                )
                if user_res.data:
                    user_data = user_res.data[0]
            user_uni_id = str(user_data.get("university_id") or "")
            team_uni_id = str(t.get("university_id") or "")

            user_uni_name = ""
            if isinstance(user_data.get("universities"), dict):
                user_uni_name = user_data["universities"].get("name") or ""

            team_uni_name = ""
            if isinstance(t.get("universities"), dict):
                team_uni_name = t["universities"].get("name") or ""

            if user_uni_id and team_uni_id and user_uni_id != team_uni_id:
                u_norm = user_uni_name.replace("[TEST]", "").strip().lower()
                t_norm = team_uni_name.replace("[TEST]", "").strip().lower()
                if not (u_norm and t_norm and (u_norm == t_norm or u_norm in t_norm or t_norm in u_norm)):
                    disp_user = user_uni_name or "your registered university"
                    disp_team = team_uni_name or "another university"
                    raise ValueError(
                        f"University eligibility restriction: You are affiliated with {disp_user}, but this team belongs to {disp_team}. Collegiate league rules require athletes to join squads representing their enrolled university."
                    )

            # Check if user is already in team_members before inserting them on join
            existing_res = (
                self.client.table("team_members")
                .select("id, status")
                .eq("team_id", team_id)
                .eq("user_id", effective_user_id)
                .limit(1)
                .execute()
            )
            if existing_res.data:
                member_row = existing_res.data[0]
                if member_row.get("status") == "ACTIVE":
                    raise ValueError("You are already an active member of this team squad.")
                else:
                    self.client.table("team_members").update({
                        "status": "ACTIVE",
                        "joined_at": datetime.now(timezone.utc).isoformat(),
                    }).eq("id", member_row["id"]).execute()
            else:
                self.client.table("team_members").insert({
                    "team_id": team_id,
                    "user_id": effective_user_id,
                    "role": "PLAYER",
                    "status": "ACTIVE",
                }).execute()

            return self._format_team_dict(t, default_user_id=user_id)
        except ValueError:
            raise
        except Exception as e:
            print(f"[WARN] Error in join_team_by_code: {e}")
            return None

    def is_team_captain(self, user_id: str, team_id: str) -> bool:
        try:
            res = (
                self.client.table("team_members")
                .select("id")
                .eq("team_id", str(team_id))
                .eq("user_id", str(user_id))
                .eq("role", "CAPTAIN")
                .eq("status", "ACTIVE")
                .limit(1)
                .execute()
            )
            return bool(res.data)
        except Exception:
            return False

    def get_team_preview_by_code(self, code: str) -> Optional[Dict[str, Any]]:
        clean_code = code.replace("-", "").replace(" ", "").upper()
        try:
            team_res = (
                self.client.table("teams")
                .select("id, name, sport, invite_code, logo_url, color, owner_id, universities(name)")
                .eq("invite_code", clean_code)
                .limit(1)
                .execute()
            )
            if not team_res.data:
                return None

            t = team_res.data[0]
            uni_name = "Egyptian University"
            if isinstance(t.get("universities"), dict):
                uni_name = t["universities"].get("name", uni_name)

            owner_id = str(t.get("owner_id") or "")
            captain_name = "Team Captain"
            m_count = 0
            try:
                m_res = (
                    self.client.table("team_members")
                    .select("role, user_id, users(full_name)")
                    .eq("team_id", t["id"])
                    .eq("status", "ACTIVE")
                    .execute()
                )
                if m_res.data:
                    m_count = len(m_res.data)
                    for m in m_res.data:
                        u = m.get("users") or {}
                        if str(m.get("user_id")) == owner_id or str(m.get("role") or "").upper() == "CAPTAIN":
                            if u.get("full_name"):
                                captain_name = u["full_name"]
            except Exception:
                pass

            return {
                "id": str(t["id"]),
                "name": t.get("name") or "University Team",
                "code": t.get("invite_code") or clean_code,
                "sport": t.get("sport") or "Football",
                "university": uni_name,
                "logoUrl": t.get("logo_url") or "/standard-team-crest.svg",
                "color": t.get("color") or "#A60E13",
                "captainName": captain_name,
                "membersCount": m_count,
            }
        except Exception as e:
            print(f"[WARN] Error in get_team_preview_by_code: {e}")
            return None


    def leave_team(self, user_id: str, team_id: str) -> bool:
        if is_valid_uuid(user_id) and is_valid_uuid(team_id):
            try:
                self.client.table("team_members").update({
                    "status": "FORMER",
                    "left_at": datetime.now(timezone.utc).isoformat(),
                }).eq("user_id", user_id).eq("team_id", team_id).execute()
                return True
            except Exception as e:
                print(f"[WARN] Error in leave_team: {e}")
                return True
        return True

    def apply_to_tournament(
        self, tournament_id: str, team_id: str, captain_certified: bool
    ) -> Dict[str, Any]:
        app_id = str(uuid.uuid4())
        submitted_at = datetime.now(timezone.utc).isoformat()
        if is_valid_uuid(tournament_id) and is_valid_uuid(team_id):
            try:
                existing = (
                    self.client.table("tournament_teams")
                    .select("id")
                    .eq("tournament_id", tournament_id)
                    .eq("team_id", team_id)
                    .limit(1)
                    .execute()
                )
                if existing.data and len(existing.data) > 0:
                    app_id = existing.data[0]["id"]
                else:
                    self.client.table("tournament_teams").insert({
                        "id": app_id,
                        "tournament_id": tournament_id,
                        "team_id": team_id,
                        "approval_status": "PENDING",
                    }).execute()
            except Exception as e:
                print(f"[WARN] Error in apply_to_tournament: {e}")

        return {
            "applicationId": app_id,
            "tournamentId": tournament_id,
            "teamId": team_id,
            "status": "applied",
            "submittedAt": submitted_at,
        }
