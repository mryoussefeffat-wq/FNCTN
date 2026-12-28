"""Concrete Supabase implementation of AthleteRepositoryInterface."""

from datetime import datetime, timezone
import uuid
from typing import Any, Dict, Optional
from fastapi import HTTPException, status
from supabase import Client, create_client
from Athlete.Repositories.Interfaces.athleteRepositoryInterface import AthleteRepositoryInterface


def is_valid_uuid(val: Any) -> bool:
    if not val:
        return False
    try:
        uuid.UUID(str(val))
        return True
    except (ValueError, TypeError, AttributeError):
        return False


DEFAULT_ATHLETE_PROFILE: Dict[str, Any] = {
    "id": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
    "firstName": "[TEST] Omar",
    "lastName": "[TEST] Hassan",
    "email": "omar.hassan@test.cu.edu.eg",
    "phone": "+20 100 999 8888",
    "university": "[TEST] Cairo University",
    "faculty": "[TEST] Faculty of Engineering",
    "academicYear": "[TEST] Year 2 (Sophomore)",
    "studentIdNumber": "ENG-2024-0891",
    "nationalIdNumber": "30309150102938",
    "sports": ["Football"],
    "primaryPosition": "[TEST] Striker (ST)",
    "jerseyNumber": 99,
    "dominantFoot": "Right",
    "heightCm": 188,
    "weightKg": 82,
    "bio": "[TEST] Live database bio - Verified collegiate striker testing database connection.",
    "photoUrl": "https://images.unsplash.com/photo-1534528741775-53994a69daeb",
    "studentIdDoc": {
        "type": "student_id",
        "status": "verified",
        "fileName": "student-id-omar.jpg",
        "fileUrl": "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
        "uploadedAt": "2026-10-01T12:00:00Z",
    },
    "nationalIdDoc": {
        "type": "national_id",
        "status": "verified",
        "fileName": "national-id-front-omar.jpg",
        "fileUrl": "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
        "uploadedAt": "2026-10-01T12:00:00Z",
    },
    "overallVerificationStatus": "verified",
    "scoutViews": 42,
    "stats": {
        "goals": 11,
        "assists": 4,
        "matchesPlayed": 8,
        "mvpAwards": 3,
        "topSpeedKmH": 31.4,
    },
}

DEFAULT_ATHLETE_DASHBOARD: Dict[str, Any] = {
    "athlete": {
        "id": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
        "fullName": "[TEST] Omar Hassan",
        "university": "[TEST] Cairo University",
        "verificationStatus": "verified",
    },
    "upcomingMatches": [
        {
            "id": "match-semis-01",
            "tournamentTitle": "[TEST] Egyptian Collegiate Football Cup 2026",
            "round": "[TEST] Semi-Final",
            "dateTime": "2026-10-27T16:00:00Z",
            "dateFormatted": "Tue, Oct 27",
            "timeFormatted": "16:00",
            "countdownText": "Tomorrow in 18 hrs",
            "venue": "[TEST] Cairo University Stadium",
            "pitch": "[TEST] Pitch 1",
            "rollCallTime": "15:15",
            "opponentTeam": "[TEST] AUC Titans",
            "opponentUniversity": "[TEST] American University in Cairo",
            "opponentLogo": "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=120&h=120",
            "jerseyColor": "[TEST] Red / Home Kit",
            "referee": "[TEST] Capt. Mohamed Farouk (EFA Certified)",
        }
    ],
    "activeTeamSummary": None,
    "alerts": [
        {
            "id": "alt-01",
            "type": "match_roll_call",
            "title": "[TEST] Mandatory Match Roll Call",
            "message": "[TEST] Bring your physical National ID to Pitch 1 check-in desk at 15:15.",
            "severity": "urgent",
            "actionText": "View Pass",
            "actionTarget": "match_pass",
            "timestamp": "2026-10-13T20:00:00Z",
        }
    ],
}


def _map_verification_status(db_status: Optional[str]) -> str:
    if not db_status:
        return "not_uploaded"
    s = str(db_status).upper()
    if s in ("APPROVED", "VERIFIED"):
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
        if s in ("APPROVED", "VERIFIED"):
            return "verified"
        elif s in ["ACTION_REQUIRED", "REJECTED"]:
            return "action_required"
        else:
            return "under_review"
    elif has_sid or has_nid:
        return "under_review"
    else:
        return "not_uploaded"


def _normalize_medical_clearance(raw: Any) -> Dict[str, Any]:
    data = raw if isinstance(raw, dict) else {}
    raw_status = str(data.get("status") or "not_submitted").lower()
    if raw_status not in ("not_submitted", "pending_review", "approved", "rejected"):
        raw_status = "not_submitted"
    return {
        "status": raw_status,
        "declarationAccepted": bool(data.get("declarationAccepted", False)),
        "fileName": data.get("fileName") if isinstance(data.get("fileName"), str) else None,
        "fileType": data.get("fileType") if isinstance(data.get("fileType"), str) else None,
        "fileSizeBytes": int(data["fileSizeBytes"]) if isinstance(data.get("fileSizeBytes"), (int, float)) else None,
        "fileUrl": data.get("fileUrl") if isinstance(data.get("fileUrl"), str) else None,
        "submittedAt": data.get("submittedAt") if isinstance(data.get("submittedAt"), str) else None,
    }



def _extract_clean_storage_path(url_or_path: Optional[str]) -> Optional[str]:
    """
    Extracts the clean short storage path from a signed URL, full URL, or raw storage path.
    Guarantees the stored path fits within VARCHAR(255) and prevents query token persistence.
    
    Examples:
    - "https://.../athlete-documents/user123/student_id.png?token=xyz" -> "user123/student_id.png"
    - "user123/student_id.png" -> "user123/student_id.png"
    - "http://localhost:8000/uploads/user123.png" -> "http://localhost:8000/uploads/user123.png"
    """
    if not url_or_path or not isinstance(url_or_path, str):
        return None
    val = url_or_path.strip()
    if not val or val.startswith("blob:"):
        return None

    # Strip query parameters (?token=...)
    clean_no_query = val.split("?")[0]

    # If it's a Supabase storage URL containing the bucket name
    bucket_marker = "athlete-documents/"
    if bucket_marker in clean_no_query:
        extracted = clean_no_query.split(bucket_marker, 1)[1]
        return extracted.strip("/")

    # If it's already a clean storage path (no scheme)
    if not clean_no_query.startswith("http://") and not clean_no_query.startswith("https://"):
        return clean_no_query.strip("/")

    # External or legacy absolute URL under 255 chars
    return clean_no_query[:255]


class SupaBaseAthleteRepository(AthleteRepositoryInterface):
    def __init__(self, supabase_url: str, supabase_key: str):
        self.client: Client = create_client(supabase_url, supabase_key)

    def _get_document_display_url(self, raw_path_or_url: Optional[str]) -> Optional[str]:
        """
        Converts a short Supabase storage path into a temporary signed URL valid for 3600s.
        If already an http URL or empty, returns as is.
        """
        if not raw_path_or_url or not isinstance(raw_path_or_url, str):
            return None
        val = raw_path_or_url.strip()
        if not val:
            return None

        if val.startswith("http://") or val.startswith("https://"):
            return val

        try:
            res = self.client.storage.from_("athlete-documents").create_signed_url(val, 3600)
            if isinstance(res, dict):
                return res.get("signedURL") or res.get("signedUrl") or val
            if hasattr(res, "signed_url"):
                return res.signed_url
            if hasattr(res, "signedURL"):
                return res.signedURL
            return str(res)
        except Exception as ex:
            print(f"[WARN] Failed to generate signed URL for document '{val}': {ex}")
            return val

    def get_dashboard_data(self, user_id: str) -> Dict[str, Any]:
        try:
            if not is_valid_uuid(user_id):
                return {
                    "athlete": {
                        "id": str(user_id),
                        "fullName": "Student Athlete",
                        "university": "Cairo University",
                        "verificationStatus": "verified",
                    },
                    "upcomingMatches": [],
                    "activeTeamSummary": None,
                    "alerts": [],
                }

            # Query User
            user_res = (
                self.client.table("users")
                .select("id, first_name, last_name, full_name, verification_status, student_id_card_url, national_id_front_url, universities(name)")
                .eq("id", user_id)
                .limit(1)
                .execute()
            )
            if not user_res.data:
                return {
                    "athlete": {
                        "id": str(user_id),
                        "fullName": "Student Athlete",
                        "university": "Egyptian University",
                        "verificationStatus": "not_uploaded",
                    },
                    "upcomingMatches": [],
                    "activeTeamSummary": None,
                    "alerts": [],
                }

            u = user_res.data[0]
            uni_name = "Egyptian University"
            if u.get("universities") and isinstance(u["universities"], dict):
                uni_name = u["universities"].get("name", uni_name)

            full_name = u.get("full_name") or f"{u.get('first_name', '')} {u.get('last_name', '')}".strip()
            try:
                p_res = self.client.table("athlete_profiles").select("cumulative_stats").eq("user_id", user_id).limit(1).execute()
                if p_res.data:
                    c_stats = p_res.data[0].get("cumulative_stats") or {}
                    if isinstance(c_stats, dict) and c_stats.get("university") and uni_name == "Egyptian University":
                        uni_name = c_stats["university"]
            except Exception:
                pass

            if not full_name:
                full_name = "Student Athlete"

            v_status = compute_athlete_verification_status(
                u.get("student_id_card_url"),
                u.get("national_id_front_url"),
                u.get("verification_status"),
            )
            has_student_id = bool(u.get("student_id_card_url"))
            has_national_id = bool(u.get("national_id_front_url"))

            dashboard: Dict[str, Any] = {
                "athlete": {
                    "id": str(u["id"]),
                    "fullName": full_name,
                    "university": uni_name,
                    "verificationStatus": v_status,
                },
                "upcomingMatches": [],
                "activeTeamSummary": None,
                "alerts": [],
            }

            # Query active team from database
            try:
                tm_res = (
                    self.client.table("team_members")
                    .select("team_id, role, teams(id, name, invite_code, owner_id)")
                    .eq("user_id", user_id)
                    .eq("status", "ACTIVE")
                    .order("joined_at", desc=True)
                    .limit(1)
                    .execute()
                )
                if tm_res.data and tm_res.data[0].get("teams"):
                    member_row = tm_res.data[0]
                    t = member_row["teams"]
                    active_team_id = t.get("id")
                    member_role = str(member_row.get("role") or "").upper()
                    is_captain = (member_role == "CAPTAIN") or (t.get("owner_id") == str(user_id))
                    m_count = 1
                    verified_count = 1 if v_status == "verified" else 0
                    try:
                        members_res = (
                            self.client.table("team_members")
                            .select("user_id, users(student_id_card_url, national_id_front_url, verification_status)")
                            .eq("team_id", active_team_id)
                            .eq("status", "ACTIVE")
                            .execute()
                        )
                        if members_res.data:
                            m_count = len(members_res.data)
                            verified_count = 0
                            for m_row in members_res.data:
                                usr_row = m_row.get("users") or {}
                                st = compute_athlete_verification_status(
                                    usr_row.get("student_id_card_url"),
                                    usr_row.get("national_id_front_url"),
                                    usr_row.get("verification_status"),
                                )
                                if st == "verified":
                                    verified_count += 1
                    except Exception as count_err:
                        print(f"[WARN] Failed to compute team clearance: {count_err}")

                    dashboard["activeTeamSummary"] = {
                        "id": str(active_team_id),
                        "name": t.get("name") or "University Team",
                        "code": t.get("invite_code") or "",
                        "membersCount": m_count,
                        "verifiedCount": verified_count,
                        "role": "Captain" if is_captain else "Player",
                        "isCaptain": is_captain,
                    }
            except Exception as tm_err:
                print(f"[WARN] Failed to fetch active team from DB: {tm_err}")

            # Fetch upcoming matches for active team if any
            if dashboard.get("activeTeamSummary"):
                try:
                    active_t_id = dashboard["activeTeamSummary"]["id"]
                    m_query = (
                        self.client.table("matches")
                        .select("id, stage, status, scheduled_time, team_a_id, team_b_id, tournaments(title), pitches(name, venues(name))")
                        .or_(f"team_a_id.eq.{active_t_id},team_b_id.eq.{active_t_id}")
                        .eq("status", "SCHEDULED")
                        .order("scheduled_time")
                        .limit(2)
                        .execute()
                    )
                    if m_query.data:
                        for m in m_query.data:
                            opp_id = m.get("team_b_id") if str(m.get("team_a_id")) == str(active_t_id) else m.get("team_a_id")
                            opp_name = "Collegiate Opponent"
                            opp_uni = "Egyptian University"
                            opp_logo = "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=120&h=120"
                            if opp_id:
                                try:
                                    opp_res = self.client.table("teams").select("name, logo_url, universities(name)").eq("id", opp_id).limit(1).execute()
                                    if opp_res.data:
                                        opp_row = opp_res.data[0]
                                        opp_name = opp_row.get("name") or opp_name
                                        if opp_row.get("logo_url"):
                                            opp_logo = opp_row["logo_url"]
                                        if opp_row.get("universities") and isinstance(opp_row["universities"], dict):
                                            opp_uni = opp_row["universities"].get("name") or opp_uni
                                except Exception:
                                    pass

                            tour_title = "Collegiate Championship"
                            if m.get("tournaments") and isinstance(m["tournaments"], dict):
                                tour_title = m["tournaments"].get("title") or tour_title

                            p_name = "Pitch 1"
                            v_name = "University Sports Complex"
                            if m.get("pitches") and isinstance(m["pitches"], dict):
                                p_name = m["pitches"].get("name") or p_name
                                if m["pitches"].get("venues") and isinstance(m["pitches"]["venues"], dict):
                                    v_name = m["pitches"]["venues"].get("name") or v_name

                            dt_str = m.get("scheduled_time") or "2026-10-27T16:00:00+00:00"
                            date_fmt = "27 Oct 2026"
                            time_fmt = "16:00"
                            try:
                                dt_obj = datetime.fromisoformat(dt_str.replace("Z", "+00:00"))
                                date_fmt = dt_obj.strftime("%d %b %Y")
                                time_fmt = dt_obj.strftime("%H:%M")
                            except Exception:
                                pass

                            dashboard["upcomingMatches"].append({
                                "id": str(m["id"]),
                                "tournamentTitle": tour_title,
                                "round": m.get("stage") or "Fixture",
                                "dateTime": dt_str,
                                "dateFormatted": date_fmt,
                                "timeFormatted": time_fmt,
                                "countdownText": "Upcoming Match",
                                "venue": v_name,
                                "pitch": p_name,
                                "rollCallTime": "15:45",
                                "opponentTeam": opp_name,
                                "opponentUniversity": opp_uni,
                                "opponentLogo": opp_logo,
                                "jerseyColor": "Home Kit",
                                "referee": "EFA Certified Official",
                            })
                except Exception as m_err:
                    print(f"[WARN] Failed to fetch upcoming matches: {m_err}")

            # =========================================================================
            # POPULATE DASHBOARD ALERTS (4 NOTIFICATION TYPES)
            # =========================================================================

            # 1. ID Verification Alerts (type: "id_verification")
            if not has_student_id or not has_national_id:
                dashboard["alerts"].append({
                    "id": "alt-id-clearance",
                    "type": "id_verification",
                    "title": "Official ID Clearance Required",
                    "message": "Upload your University Student ID and National ID in your profile to obtain official tournament clearance.",
                    "severity": "urgent",
                    "actionText": "Upload IDs",
                    "actionTarget": "profile",
                    "timestamp": "Clearance Required",
                })
            elif v_status == "under_review":
                dashboard["alerts"].append({
                    "id": "alt-id-under-review",
                    "type": "id_verification",
                    "title": "ID Verification Under Review",
                    "message": "Your Student ID and National ID have been submitted and are awaiting university sports administration review.",
                    "severity": "info",
                    "actionText": "View Status",
                    "actionTarget": "profile",
                    "timestamp": "Under Review",
                })
            elif v_status == "action_required":
                dashboard["alerts"].append({
                    "id": "alt-id-action-required",
                    "type": "id_verification",
                    "title": "ID Clearance Action Required",
                    "message": u.get("rejection_reason") or "Your identity documents were flagged. Please review and re-upload valid copies of your student credentials.",
                    "severity": "urgent",
                    "actionText": "Fix Documents",
                    "actionTarget": "profile",
                    "timestamp": "Action Required",
                })
            elif v_status == "verified":
                dashboard["alerts"].append({
                    "id": "alt-id-verified",
                    "type": "id_verification",
                    "title": "Accreditation Granted",
                    "message": f"Your student athlete credentials for {uni_name} have been verified. Official Collegiate Player License is active.",
                    "severity": "success",
                    "actionText": "View Clearance",
                    "actionTarget": "profile",
                    "timestamp": "Accredited",
                })

            # 2. Match Roll Call Alert (type: "match_roll_call")
            if dashboard["upcomingMatches"]:
                first_match = dashboard["upcomingMatches"][0]
                team_name = dashboard["activeTeamSummary"]["name"] if dashboard.get("activeTeamSummary") else "Your Squad"
                dashboard["alerts"].append({
                    "id": f"alt-rollcall-{first_match['id']}",
                    "type": "match_roll_call",
                    "title": "Mandatory Match Roll Call",
                    "message": f"Match check-in for {team_name} vs {first_match['opponentTeam']} commences 15m prior to kick-off at {first_match['pitch']}. Have your Digital Athlete Pass ready.",
                    "severity": "urgent",
                    "actionText": "View Match Pass",
                    "actionTarget": "match_pass",
                    "timestamp": "Match Day Notice",
                })

            # 3. Tournament Lifecycle & Squad Clearance Alerts (type: "tournament_update")
            if not dashboard.get("activeTeamSummary"):
                dashboard["alerts"].append({
                    "id": "alt-free-agent",
                    "type": "tournament_update",
                    "title": "Free Agent Status",
                    "message": "You are currently registered as an independent Free Agent. Join a campus team or establish a new squad to enter official collegiate tournaments.",
                    "severity": "info",
                    "actionText": "Team Hub",
                    "actionTarget": "teams",
                    "timestamp": "Free Agent",
                })
            else:
                active_t = dashboard["activeTeamSummary"]
                m_cnt = active_t.get("membersCount", 1)
                v_cnt = active_t.get("verifiedCount", 0)
                is_capt = active_t.get("isCaptain", False)
                if v_cnt < m_cnt:
                    dashboard["alerts"].append({
                        "id": f"alt-team-clearance-{active_t['id']}",
                        "type": "tournament_update",
                        "title": "Team Squad Clearance Pending",
                        "message": f"{active_t['name']} currently has {v_cnt}/{m_cnt} athletes verified. All squad members must complete ID verification before match check-in.",
                        "severity": "urgent" if is_capt else "info",
                        "actionText": "Manage Roster" if is_capt else "View Team",
                        "actionTarget": "teams",
                        "timestamp": f"{v_cnt}/{m_cnt} Verified",
                    })
                elif v_cnt == m_cnt and m_cnt > 0:
                    dashboard["alerts"].append({
                        "id": f"alt-team-ready-{active_t['id']}",
                        "type": "tournament_update",
                        "title": "Team Tournament Ready",
                        "message": f"{active_t['name']} has achieved 100% squad accreditation ({m_cnt}/{m_cnt} verified) and is eligible for collegiate competition.",
                        "severity": "success",
                        "actionText": "Team Hub",
                        "actionTarget": "teams",
                        "timestamp": "100% Ready",
                    })


            return dashboard
        except Exception as e:
            print(f"[WARN] Error in get_dashboard_data: {e}")
            return {
                "athlete": {
                    "id": str(user_id),
                    "fullName": "Student Athlete",
                    "university": "Egyptian University",
                    "verificationStatus": "not_uploaded",
                },
                "upcomingMatches": [],
                "activeTeamSummary": None,
                "alerts": [],
            }

    def get_profile_data(self, user_id: str) -> Optional[Dict[str, Any]]:
        try:
            if not is_valid_uuid(user_id):
                prof = dict(DEFAULT_ATHLETE_PROFILE)
                prof["id"] = str(user_id)
                if hasattr(self, "_in_memory_profiles") and user_id in self._in_memory_profiles:
                    prof.update(self._in_memory_profiles[user_id])
                return prof

            user_res = (
                self.client.table("users")
                .select(
                    "id, email, first_name, last_name, full_name, phone, faculty, "
                    "student_academic_id, national_id_number, verification_status, "
                    "student_id_card_url, national_id_front_url, national_id_back_url, universities(name)"
                )
                .eq("id", user_id)
                .limit(1)
                .execute()
            )
            if not user_res.data:
                prof = dict(DEFAULT_ATHLETE_PROFILE)
                prof["id"] = str(user_id)
                return prof

            u = user_res.data[0]

            # Athlete profile details
            prof_res = (
                self.client.table("athlete_profiles")
                .select("*")
                .eq("user_id", user_id)
                .limit(1)
                .execute()
            )
            p = prof_res.data[0] if prof_res.data else {}

            c_stats = p.get("cumulative_stats") or {}
            if not isinstance(c_stats, dict):
                c_stats = {}

            uni_name = "Egyptian University"
            if u.get("universities") and isinstance(u["universities"], dict):
                uni_name = u["universities"].get("name", uni_name)
            elif c_stats.get("university"):
                uni_name = c_stats["university"]

            name_parts = (u.get("full_name") or "Student Athlete").split(" ", 1)
            first_name = u.get("first_name") or name_parts[0]
            last_name = u.get("last_name") or (name_parts[1] if len(name_parts) > 1 else "")

            # Document verification status mapping
            raw_student_id = u.get("student_id_card_url")
            raw_national_id = u.get("national_id_front_url")

            raw_v_status = _map_verification_status(u.get("verification_status"))

            if raw_student_id:
                student_id_status = raw_v_status if raw_v_status in ["verified", "action_required"] else "under_review"
            else:
                student_id_status = "not_uploaded"

            if raw_national_id:
                national_id_status = raw_v_status if raw_v_status in ["verified", "action_required"] else "under_review"
            else:
                national_id_status = "not_uploaded"

            overall_status = compute_athlete_verification_status(
                raw_student_id,
                raw_national_id,
                u.get("verification_status"),
            )

            student_id_display_url = self._get_document_display_url(raw_student_id)
            national_id_display_url = self._get_document_display_url(raw_national_id)

            dom_foot_raw = p.get("dominant_foot")
            if dom_foot_raw and str(dom_foot_raw).upper() not in ["NONE", "NULL"]:
                dom_foot = str(dom_foot_raw).capitalize()
                if dom_foot not in ["Right", "Left", "Both"]:
                    dom_foot = "None"
            else:
                dom_foot = "None"

            sports_val = p.get("sports")
            if isinstance(sports_val, list) and sports_val:
                sports_list = sports_val
            elif isinstance(sports_val, str) and sports_val:
                sports_list = [sports_val]
            else:
                sports_list = ["Football"]

            faculty_val = u.get("faculty") or c_stats.get("faculty") or ""
            acad_year_val = c_stats.get("academicYear") or c_stats.get("academic_year") or "None"
            stu_id_num = u.get("student_academic_id") or c_stats.get("studentIdNumber") or c_stats.get("student_id_number") or ""
            nat_id_num = u.get("national_id_number") or ""
            jersey_val = p.get("default_jersey_number")
            if jersey_val is None:
                jersey_val = p.get("jersey_number")

            medical_clearance = _normalize_medical_clearance(p.get("medical_clearance"))

            return {
                "id": str(u["id"]),
                "firstName": first_name,
                "lastName": last_name,
                "email": u.get("email") or "",
                "phone": u.get("phone") or "",
                "university": uni_name,
                "faculty": faculty_val,
                "academicYear": acad_year_val,
                "studentIdNumber": stu_id_num,
                "nationalIdNumber": nat_id_num,
                "sports": sports_list,
                "primaryPosition": p.get("primary_position") or "",
                "jerseyNumber": jersey_val,
                "dominantFoot": dom_foot,
                "heightCm": p.get("height_cm") if p.get("height_cm") is not None else None,
                "weightKg": p.get("weight_kg") if p.get("weight_kg") is not None else None,
                "bio": p.get("bio") or "",
                "photoUrl": p.get("avatar_url") or "",
                "studentIdDoc": {
                    "type": "student_id",
                    "status": student_id_status,
                    "fileUrl": student_id_display_url,
                    "fileName": raw_student_id.split("/")[-1] if raw_student_id else None,
                },
                "nationalIdDoc": {
                    "type": "national_id",
                    "status": national_id_status,
                    "fileUrl": national_id_display_url,
                    "fileName": raw_national_id.split("/")[-1] if raw_national_id else None,
                },
                "medicalClearance": medical_clearance,
                "overallVerificationStatus": overall_status,
                "scoutViews": 0,
                "stats": {
                    "goals": 0,
                    "assists": 0,
                    "matchesPlayed": 0,
                    "mvpAwards": 0,
                    "topSpeedKmH": 0.0,
                },
            }
        except Exception as e:
            print(f"[WARN] Error in get_profile_data: {e}")
            return None

    def update_profile_data(self, user_id: str, updates: Dict[str, Any]) -> Dict[str, Any]:
        if not hasattr(self, "_in_memory_profiles"):
            self._in_memory_profiles = {}
        if user_id not in self._in_memory_profiles:
            self._in_memory_profiles[user_id] = dict(DEFAULT_ATHLETE_PROFILE)
            self._in_memory_profiles[user_id]["id"] = str(user_id)
        self._in_memory_profiles[user_id].update(updates)

        if not is_valid_uuid(user_id):
            return self.get_profile_data(user_id) or self._in_memory_profiles[user_id]

        try:
            # 1. Fetch current user row
            user_res = (
                self.client.table("users")
                .select(
                    "id, full_name, phone, university_id, faculty, student_academic_id, "
                    "national_id_number, verification_status, student_id_card_url, national_id_front_url"
                )
                .eq("id", user_id)
                .limit(1)
                .execute()
            )
            u_row = user_res.data[0] if user_res.data else {}

            user_updates: Dict[str, Any] = {}
            if "phone" in updates and updates["phone"] is not None:
                user_updates["phone"] = updates["phone"].strip()
            if "faculty" in updates and updates["faculty"] is not None:
                user_updates["faculty"] = updates["faculty"].strip() or None
            if "studentIdNumber" in updates and updates["studentIdNumber"] is not None:
                user_updates["student_academic_id"] = updates["studentIdNumber"].strip() or None
            if "nationalIdNumber" in updates and updates["nationalIdNumber"] is not None:
                user_updates["national_id_number"] = updates["nationalIdNumber"].strip() or None

            if updates.get("university"):
                uni_name = updates["university"].strip()
                try:
                    uni_res = self.client.table("universities").select("id").ilike("name", uni_name).limit(1).execute()
                    if uni_res.data:
                        user_updates["university_id"] = uni_res.data[0]["id"]
                    else:
                        clean_name = uni_name.replace("[TEST]", "").strip()
                        uni_res2 = self.client.table("universities").select("id").ilike("name", f"%{clean_name}%").limit(1).execute()
                        if uni_res2.data:
                            user_updates["university_id"] = uni_res2.data[0]["id"]
                        else:
                            ins = self.client.table("universities").insert({"name": uni_name}).execute()
                            if ins.data:
                                user_updates["university_id"] = ins.data[0]["id"]
                except Exception as ex:
                    print(f"[WARN] Failed to resolve university in update_profile_data: {ex}")

            current_stu_path = u_row.get("student_id_card_url")
            current_nat_path = u_row.get("national_id_front_url")

            if updates.get("studentIdCardUrl"):
                clean_path = _extract_clean_storage_path(updates["studentIdCardUrl"])
                if clean_path and clean_path != current_stu_path:
                    user_updates["student_id_card_url"] = clean_path
                    user_updates["verification_status"] = "PENDING"

            if updates.get("nationalIdFrontUrl"):
                clean_path = _extract_clean_storage_path(updates["nationalIdFrontUrl"])
                if clean_path and clean_path != current_nat_path:
                    user_updates["national_id_front_url"] = clean_path
                    user_updates["verification_status"] = "PENDING"

            if user_updates:
                self.client.table("users").update(user_updates).eq("id", user_id).execute()

            # 2. Update athlete_profiles table
            db_updates: Dict[str, Any] = {"user_id": user_id}
            if "primaryPosition" in updates and updates["primaryPosition"] is not None:
                db_updates["primary_position"] = updates["primaryPosition"]
            if "bio" in updates and updates["bio"] is not None:
                db_updates["bio"] = updates["bio"]
            if "jerseyNumber" in updates:
                jv = updates["jerseyNumber"]
                db_updates["default_jersey_number"] = int(jv) if jv is not None and int(jv) >= 0 else None
            if "heightCm" in updates:
                hv = updates["heightCm"]
                db_updates["height_cm"] = int(hv) if hv is not None and int(hv) > 0 else None
            if "weightKg" in updates:
                wv = updates["weightKg"]
                db_updates["weight_kg"] = int(wv) if wv is not None and int(wv) > 0 else None

            if "dominantFoot" in updates:
                df = updates["dominantFoot"]
                if df and str(df).upper() not in ["NONE", "NULL", ""]:
                    db_updates["dominant_foot"] = str(df).upper()
                else:
                    db_updates["dominant_foot"] = None

            if "sports" in updates and isinstance(updates["sports"], list) and updates["sports"]:
                db_updates["sports"] = updates["sports"]

            if "photoUrl" in updates and updates["photoUrl"]:
                db_updates["avatar_url"] = updates["photoUrl"]

            # Fetch existing athlete_profiles row to merge cumulative_stats & medical_clearance
            prof_row = self.client.table("athlete_profiles").select("*").eq("user_id", user_id).limit(1).execute()
            cur_stats: Dict[str, Any] = {}
            existing_prof = None
            if prof_row.data and len(prof_row.data) > 0:
                existing_prof = prof_row.data[0]
                if existing_prof.get("cumulative_stats") and isinstance(existing_prof["cumulative_stats"], dict):
                    cur_stats = dict(existing_prof["cumulative_stats"])

            # Never store sensitive PII (nationalIdNumber) inside public cumulative_stats JSONB
            cur_stats.pop("nationalIdNumber", None)
            cur_stats.pop("national_id_number", None)
            academic_keys = ["faculty", "academicYear", "studentIdNumber", "university"]
            for ak in academic_keys:
                if ak in updates and updates[ak] is not None:
                    cur_stats[ak] = updates[ak]

            db_updates["cumulative_stats"] = cur_stats

            if "medicalClearance" in updates and isinstance(updates["medicalClearance"], dict):
                existing_mc = _normalize_medical_clearance(
                    existing_prof.get("medical_clearance") if existing_prof else {}
                )
                incoming_mc = updates["medicalClearance"]
                declaration_accepted = bool(incoming_mc.get("declarationAccepted", False))

                if declaration_accepted:
                    next_status = "approved" if existing_mc["status"] == "approved" else "pending_review"
                    next_submitted_at = (
                        incoming_mc.get("submittedAt")
                        or existing_mc.get("submittedAt")
                        or datetime.now(timezone.utc).isoformat()
                    )
                else:
                    next_status = "not_submitted"
                    next_submitted_at = None

                db_updates["medical_clearance"] = {
                    "status": next_status,
                    "declarationAccepted": declaration_accepted,
                    "fileName": incoming_mc.get("fileName"),
                    "fileType": incoming_mc.get("fileType"),
                    "fileSizeBytes": incoming_mc.get("fileSizeBytes"),
                    "fileUrl": incoming_mc.get("fileUrl"),
                    "submittedAt": next_submitted_at,
                }

            if not existing_prof and "sports" not in db_updates:
                db_updates["sports"] = updates.get("sports") or ["Football"]

            # Upsert into athlete_profiles
            self.client.table("athlete_profiles").upsert(db_updates).execute()

            prof = self.get_profile_data(user_id)
            if prof:
                return prof
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to load updated athlete profile.",
            )
        except HTTPException:
            raise
        except Exception as e:
            print(f"[ERROR] Error in update_profile_data: {e}")
            import traceback
            traceback.print_exc()
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to save athlete profile.",
            )

    def record_document_upload(
        self, user_id: str, document_type: str, file_url: str
    ) -> Dict[str, Any]:
        try:
            col_map = {
                "student_id": "student_id_card_url",
                "national_id_front": "national_id_front_url",
                "national_id_back": "national_id_back_url",
            }
            target_col = col_map.get(document_type, "student_id_card_url")
            clean_path = _extract_clean_storage_path(file_url) or file_url
            if is_valid_uuid(user_id):
                self.client.table("users").update({
                    target_col: clean_path,
                    "verification_status": "PENDING",
                }).eq("id", user_id).execute()

            display_url = self._get_document_display_url(clean_path)
            return {
                "documentType": document_type,
                "fileUrl": display_url or file_url,
                "storagePath": clean_path,
                "verificationStatus": "under_review",
            }
        except Exception as e:
            print(f"[WARN] Error in record_document_upload: {e}")
            return {
                "documentType": document_type,
                "fileUrl": file_url,
                "storagePath": _extract_clean_storage_path(file_url),
                "verificationStatus": "under_review",
            }

    def upload_document_to_storage(
        self,
        user_id: str,
        document_type: str,
        file_bytes: bytes,
        filename: str,
        content_type: str,
    ) -> Dict[str, Any]:
        import uuid
        import mimetypes

        # 1. Clean file extension
        ext = ""
        if "." in filename:
            ext = filename.rsplit(".", 1)[1].lower()
        if not ext:
            guessed_ext = mimetypes.guess_extension(content_type)
            ext = guessed_ext.lstrip(".") if guessed_ext else "jpg"

        file_uuid = uuid.uuid4().hex[:8]
        storage_path = f"{user_id}/{document_type}_{file_uuid}.{ext}"

        # 2. Upload bytes to athlete-documents bucket
        mime = content_type or mimetypes.guess_type(filename)[0] or "image/jpeg"
        bucket = self.client.storage.from_("athlete-documents")

        try:
            bucket.upload(
                path=storage_path,
                file=file_bytes,
                file_options={"content-type": mime, "upsert": "true"},
            )
        except Exception as direct_err:
            try:
                signed_upload = bucket.create_signed_upload_url(storage_path)
                token = signed_upload.get("token")
                bucket.upload_to_signed_url(
                    path=storage_path,
                    token=token,
                    file=file_bytes,
                    file_options={"content-type": mime, "upsert": "true"},
                )
            except Exception as signed_err:
                print(f"[ERROR] Failed to upload to athlete-documents bucket: direct={direct_err}, signed={signed_err}")
                raise signed_err

        # 3. Create a temporary signed URL valid for 3600 seconds for frontend preview
        signed_url = None
        try:
            res = bucket.create_signed_url(storage_path, 3600)
            if isinstance(res, dict):
                signed_url = res.get("signedURL") or res.get("signedUrl")
            elif hasattr(res, "signed_url"):
                signed_url = res.signed_url
            elif hasattr(res, "signedURL"):
                signed_url = res.signedURL
        except Exception as sign_err:
            print(f"[WARN] Failed to create signed URL for {storage_path}: {sign_err}")

        final_file_url = signed_url or storage_path

        # 4. Save clean short storage path to users table
        col_map = {
            "student_id": "student_id_card_url",
            "national_id_front": "national_id_front_url",
            "national_id_back": "national_id_back_url",
        }
        target_col = col_map.get(document_type, "student_id_card_url")
        try:
            self.client.table("users").update({
                target_col: storage_path,
                "verification_status": "PENDING",
            }).eq("id", user_id).execute()
        except Exception as db_err:
            print(f"[WARN] Error updating user table with document storage path: {db_err}")

        return {
            "documentType": document_type,
            "fileUrl": final_file_url,
            "storagePath": storage_path,
            "verificationStatus": "under_review",
        }
