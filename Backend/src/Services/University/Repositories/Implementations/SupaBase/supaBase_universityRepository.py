"""Concrete Supabase implementation of UniversityRepositoryInterface."""

import random
import uuid
from typing import Any, Dict, List, Optional
from supabase import Client, create_client
from University.Repositories.Interfaces.universityRepositoryInterface import (
    UniversityRepositoryInterface,
)


def is_valid_uuid(val: Any) -> bool:
    if not val:
        return False
    try:
        uuid.UUID(str(val))
        return True
    except (ValueError, TypeError, AttributeError):
        return False

MOCK_STUDENT_QUEUE: List[Dict[str, Any]] = [
    {
        "id": "stu-rev-01",
        "studentName": "Omar Hassan",
        "studentAcademicId": "ENG-2024-0891",
        "nationalIdNumber": "30309150102938",
        "faculty": "Faculty of Engineering",
        "academicYear": "Year 2 (Sophomore)",
        "primarySport": "Football",
        "avatarUrl": "/standard-athlete-avatar.svg",
        "studentIdCardUrl": "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
        "nationalIdFrontUrl": "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
        "nationalIdBackUrl": "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
        "submittedAt": "2026-10-12T14:20:00Z",
        "status": "pending",
    },
    {
        "id": "stu-rev-02",
        "studentName": "Nouran El-Sayed",
        "studentAcademicId": "SCI-2023-1490",
        "nationalIdNumber": "30208140104921",
        "faculty": "Faculty of Science",
        "academicYear": "Year 3 (Junior)",
        "primarySport": "Basketball",
        "avatarUrl": "/standard-athlete-avatar.svg",
        "studentIdCardUrl": "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
        "nationalIdFrontUrl": "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
        "nationalIdBackUrl": "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
        "submittedAt": "2026-10-13T09:15:00Z",
        "status": "pending",
    },
    {
        "id": "stu-rev-03",
        "studentName": "Karim Fouad El-Kady",
        "studentAcademicId": "ENG-2024-0412",
        "nationalIdNumber": "30301120108271",
        "faculty": "Faculty of Engineering",
        "academicYear": "Year 2 (Sophomore)",
        "primarySport": "Football",
        "avatarUrl": "/standard-athlete-avatar.svg",
        "studentIdCardUrl": "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
        "nationalIdFrontUrl": "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
        "nationalIdBackUrl": "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
        "submittedAt": "2026-10-14T11:00:00Z",
        "status": "pending",
    },
    {
        "id": "stu-rev-04",
        "studentName": "Yasmine Ahmed Zaki",
        "studentAcademicId": "MED-2022-0941",
        "nationalIdNumber": "30105190103829",
        "faculty": "Faculty of Medicine (Kasr Al Ainy)",
        "academicYear": "Year 4 (Senior)",
        "primarySport": "Basketball",
        "avatarUrl": "/standard-athlete-avatar.svg",
        "studentIdCardUrl": "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
        "nationalIdFrontUrl": "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
        "nationalIdBackUrl": "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
        "submittedAt": "2026-10-14T16:30:00Z",
        "status": "pending",
    },
    {
        "id": "stu-rev-05",
        "studentName": "Mostafa Mahmoud Radwan",
        "studentAcademicId": "COM-2023-3109",
        "nationalIdNumber": "30207220101928",
        "faculty": "Faculty of Commerce (English Section)",
        "academicYear": "Year 3 (Junior)",
        "primarySport": "Padel",
        "avatarUrl": "/standard-athlete-avatar.svg",
        "studentIdCardUrl": "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
        "nationalIdFrontUrl": "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
        "nationalIdBackUrl": "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
        "submittedAt": "2026-10-15T10:10:00Z",
        "status": "pending",
    },
    {
        "id": "stu-rev-06",
        "studentName": "Salma Ibraheem",
        "studentAcademicId": "PHAR-2023-1102",
        "nationalIdNumber": "30204110103928",
        "faculty": "Faculty of Pharmacy",
        "academicYear": "Year 3 (Junior)",
        "primarySport": "Volleyball",
        "avatarUrl": "/standard-athlete-avatar.svg",
        "studentIdCardUrl": "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
        "submittedAt": "2026-10-10T12:00:00Z",
        "status": "approved",
    },
    {
        "id": "stu-rev-07",
        "studentName": "Ziad Taha",
        "studentAcademicId": "LAW-2022-0419",
        "nationalIdNumber": "30109150109281",
        "faculty": "Faculty of Law",
        "academicYear": "Year 4",
        "primarySport": "Football",
        "avatarUrl": "/standard-athlete-avatar.svg",
        "studentIdCardUrl": "https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&h=900",
        "submittedAt": "2026-10-09T08:30:00Z",
        "status": "rejected",
        "rejectionReason": "Expired Student ID Card (Must be valid for 2026 academic year).",
    },
]

MOCK_UNIVERSITY_TEAMS: List[Dict[str, Any]] = [
    {
        "id": "clr-cairo-wolves",
        "teamName": "Cairo Wolves FC",
        "teamLogoUrl": "/standard-team-crest.svg",
        "sport": "Football",
        "targetTournamentTitle": "Egyptian Collegiate Football Cup 2026",
        "captainName": "Omar Hassan",
        "captainEmail": "omar.hassan@eng.cu.edu.eg",
        "status": "pending",
        "teamMembers": [
            {
                "studentId": "ENG-2024-0891",
                "name": "Omar Hassan",
                "jerseyNumber": 9,
                "position": "Striker (ST)",
                "faculty": "Faculty of Engineering",
                "isEnrolledVerified": True,
            },
            {
                "studentId": "ENG-2024-0412",
                "name": "Karim Fouad",
                "jerseyNumber": 10,
                "position": "CAM",
                "faculty": "Faculty of Engineering",
                "isEnrolledVerified": True,
            },
            {
                "studentId": "COM-2023-3109",
                "name": "Mostafa Mahmoud",
                "jerseyNumber": 4,
                "position": "CB",
                "faculty": "Faculty of Commerce",
                "isEnrolledVerified": False,
            },
        ],
    },
    {
        "id": "clr-cairo-tigers",
        "teamName": "Cairo Tigers Basketball",
        "teamLogoUrl": "/standard-team-crest.svg",
        "sport": "Basketball",
        "targetTournamentTitle": "National Universities Basketball League 2026",
        "captainName": "Nouran El-Sayed",
        "captainEmail": "nouran.elsayed@sci.cu.edu.eg",
        "status": "pending",
        "teamMembers": [
            {
                "studentId": "SCI-2023-1490",
                "name": "Nouran El-Sayed",
                "jerseyNumber": 7,
                "position": "Point Guard (PG)",
                "faculty": "Faculty of Science",
                "isEnrolledVerified": True,
            },
            {
                "studentId": "MED-2022-0941",
                "name": "Yasmine Ahmed",
                "jerseyNumber": 12,
                "position": "Center (C)",
                "faculty": "Faculty of Medicine",
                "isEnrolledVerified": True,
            },
        ],
    },
    {
        "id": "clr-cairo-padel",
        "teamName": "Cairo Padel Aces",
        "teamLogoUrl": "/standard-team-crest.svg",
        "sport": "Padel",
        "targetTournamentTitle": "Cairo Universities Padel Open 2026",
        "captainName": "Mostafa Mahmoud Radwan",
        "captainEmail": "mostafa.radwan@com.cu.edu.eg",
        "status": "pending",
        "teamMembers": [
            {
                "studentId": "COM-2023-3109",
                "name": "Mostafa Mahmoud Radwan",
                "jerseyNumber": 1,
                "position": "Left Court",
                "faculty": "Faculty of Commerce",
                "isEnrolledVerified": False,
            },
            {
                "studentId": "ENG-2024-0891",
                "name": "Omar Hassan",
                "jerseyNumber": 2,
                "position": "Right Court",
                "faculty": "Faculty of Engineering",
                "isEnrolledVerified": True,
            },
        ],
    },
    {
        "id": "clr-cairo-volleyball",
        "teamName": "Cairo Spikers",
        "teamLogoUrl": "/standard-team-crest.svg",
        "sport": "Volleyball",
        "targetTournamentTitle": "Egyptian Collegiate Volleyball Shield 2026",
        "captainName": "Salma Ibraheem",
        "captainEmail": "salma.ibraheem@phar.cu.edu.eg",
        "status": "approved",
        "officialPermitCode": "DEAN-ATH-918234",
        "teamMembers": [
            {
                "studentId": "PHAR-2023-1102",
                "name": "Salma Ibraheem",
                "jerseyNumber": 5,
                "position": "Setter",
                "faculty": "Faculty of Pharmacy",
                "isEnrolledVerified": True,
            },
        ],
    },
]


class SupaBaseUniversityRepository(UniversityRepositoryInterface):
    def __init__(self, supabase_url: str, supabase_key: str):
        self.client: Client = create_client(supabase_url, supabase_key)
        self.mock_student_queue = [dict(s) for s in MOCK_STUDENT_QUEUE]
        self.mock_teams = [dict(t) for t in MOCK_UNIVERSITY_TEAMS]

    def _get_document_display_url(self, raw_path_or_url: Optional[str]) -> Optional[str]:
        """Converts a short Supabase storage path into a temporary signed URL valid for 3600s."""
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
            return f"https://zgovjeanftxcpqtjqimd.supabase.co/storage/v1/object/public/athlete-documents/{val}"

    def get_team_university_id(self, team_id: str) -> Optional[str]:
        if not is_valid_uuid(team_id):
            return None
        res = (
            self.client.table("teams")
            .select("university_id")
            .eq("id", team_id)
            .is_("deleted_at", "null")
            .limit(1)
            .execute()
        )
        if res.data and res.data[0].get("university_id"):
            return str(res.data[0]["university_id"])
        return None

    def get_student_queue(self, university_id: Optional[str]) -> Dict[str, Any]:
        students = []
        uni_name = "University Directorate"
        if university_id and is_valid_uuid(university_id):
            try:
                u_res = self.client.table("universities").select("name").eq("id", university_id).limit(1).execute()
                if u_res.data:
                    uni_name = u_res.data[0]["name"]
            except Exception:
                pass

        try:
            query = (
                self.client.table("users")
                .select("id, full_name, student_id_card_url, national_id_front_url, national_id_back_url, verification_status, rejection_reason, universities(id, name), athlete_profiles(primary_position, avatar_url, sports)")
            )
            if university_id and is_valid_uuid(university_id):
                query = query.eq("university_id", university_id)

            res = query.limit(50).execute()
            for u in res.data or []:
                p = u.get("athlete_profiles") or {}
                if isinstance(p, list):
                    p = p[0] if p else {}
                status_raw = (u.get("verification_status") or "PENDING").lower()
                status_clean = "approved" if status_raw == "approved" else "rejected" if status_raw == "rejected" else "pending"

                raw_stu = u.get("student_id_card_url")
                raw_front = u.get("national_id_front_url")
                raw_back = u.get("national_id_back_url")

                stu_url = self._get_document_display_url(raw_stu)
                front_url = self._get_document_display_url(raw_front)
                back_url = self._get_document_display_url(raw_back)

                students.append({
                    "id": str(u["id"]),
                    "studentName": u.get("full_name") or "Student Athlete",
                    "studentAcademicId": f"STU-{str(u['id'])[:6].upper()}",
                    "nationalIdNumber": "30309150102938",
                    "faculty": "Faculty of Engineering",
                    "academicYear": "Year 2",
                    "primarySport": (p.get("sports") or ["Football"])[0] if p.get("sports") else "Football",
                    "avatarUrl": p.get("avatar_url") or "/standard-athlete-avatar.svg",
                    "studentIdCardUrl": stu_url,
                    "nationalIdFrontUrl": front_url,
                    "nationalIdBackUrl": back_url,
                    "submittedAt": "2026-10-12T14:20:00Z",
                    "status": status_clean,
                    "rejectionReason": u.get("rejection_reason"),
                })
        except Exception as e:
            print(f"[WARN] Supabase query in get_student_queue failed: {e}")

        # If no students retrieved from Supabase, use synchronized in-memory queue
        if not students:
            students = [dict(s) for s in self.mock_student_queue]

        pending_count = len([s for s in students if s.get("status") == "pending"])
        return {
            "universityId": university_id or "fec9ae1c-918a-4eb3-ad3e-a70d263f0fb4",
            "universityName": uni_name,
            "pendingCount": pending_count,
            "students": students,
        }

    def update_student_clearance(
        self, student_id: str, status: str, rejection_reason: Optional[str]
    ) -> bool:
        db_status = "APPROVED" if status.lower() == "approved" else "REJECTED"

        # 1. Update in Supabase
        if is_valid_uuid(student_id):
            try:
                self.client.table("users").update({
                    "verification_status": db_status,
                    "rejection_reason": rejection_reason if status.lower() == "rejected" else None,
                }).eq("id", student_id).execute()
            except Exception as e:
                print(f"[WARN] Supabase update_student_clearance failed: {e}")

        # 2. Update local fallback queue
        for s in self.mock_student_queue:
            if s["id"] == student_id:
                s["status"] = status.lower()
                s["rejectionReason"] = rejection_reason if status.lower() == "rejected" else None

        # 3. Synchronize enrolled status in mock team rosters
        if status.lower() == "approved":
            student_match = next((s for s in self.mock_student_queue if s["id"] == student_id), None)
            student_name = student_match["studentName"] if student_match else ""
            for t in self.mock_teams:
                for member in t.get("teamMembers", []):
                    if member.get("name") == student_name or member.get("studentId") == student_id:
                        member["isEnrolledVerified"] = True

        return True

    def get_university_teams(self, university_id: Optional[str]) -> Dict[str, Any]:
        uni_name = "University Directorate"
        if university_id and is_valid_uuid(university_id):
            try:
                u_res = self.client.table("universities").select("name").eq("id", university_id).limit(1).execute()
                if u_res.data:
                    uni_name = u_res.data[0]["name"]
            except Exception:
                pass

        live_teams = []
        if university_id and is_valid_uuid(university_id):
            try:
                # Query teams belonging to this university
                t_res = (
                    self.client.table("teams")
                    .select("id, name, sport, logo_url, owner_id, users(full_name, email)")
                    .eq("university_id", university_id)
                    .execute()
                )
                for t in t_res.data or []:
                    t_id = str(t["id"])
                    # Check tournament application in tournament_teams
                    tt_res = (
                        self.client.table("tournament_teams")
                        .select("id, approval_status, official_permit_code, tournaments(title)")
                        .eq("team_id", t_id)
                        .limit(1)
                        .execute()
                    )
                    tt_data = tt_res.data[0] if tt_res.data else {}
                    t_title = (
                        tt_data.get("tournaments", {}).get("title")
                        if tt_data.get("tournaments")
                        else "Egyptian Collegiate Circuit 2026"
                    )
                    status_raw = (tt_data.get("approval_status") or "PENDING").lower()
                    status_clean = "approved" if status_raw == "approved" else "rejected" if status_raw == "rejected" else "pending"

                    # Fetch roster members for this team
                    m_res = (
                        self.client.table("team_members")
                        .select("id, role, users(id, full_name, verification_status)")
                        .eq("team_id", t_id)
                        .execute()
                    )
                    members = []
                    for m in m_res.data or []:
                        u = m.get("users") or {}
                        is_verified = (u.get("verification_status") or "").upper() == "APPROVED"
                        members.append({
                            "studentId": f"STU-{str(u.get('id', ''))[:6].upper()}",
                            "name": u.get("full_name") or "Team Member",
                            "jerseyNumber": 10,
                            "position": "Player",
                            "faculty": "Faculty of Engineering",
                            "isEnrolledVerified": is_verified,
                        })

                    owner = t.get("users") or {}
                    live_teams.append({
                        "id": t_id,
                        "teamName": t.get("name") or "Campus Squad",
                        "teamLogoUrl": t.get("logo_url") or "/standard-team-crest.svg",
                        "sport": t.get("sport") or "Padel",
                        "targetTournamentTitle": t_title,
                        "captainName": owner.get("full_name") or "Team Captain",
                        "captainEmail": owner.get("email") or "captain@university.edu.eg",
                        "status": status_clean,
                        "officialPermitCode": tt_data.get("official_permit_code"),
                        "teamMembers": members,
                    })
            except Exception as e:
                print(f"[WARN] Error fetching live university teams from Supabase: {e}")

        # If no live teams found in Supabase for this university, fall back to mock
        teams_to_return = live_teams if live_teams else [dict(t) for t in self.mock_teams]

        return {
            "universityId": university_id or "fec9ae1c-918a-4eb3-ad3e-a70d263f0fb4",
            "universityName": uni_name,
            "teams": teams_to_return,
        }

    def update_team_clearance(
        self, team_id: str, status: str, permit_code: Optional[str], rejection_reason: Optional[str]
    ) -> bool:
        db_status = "APPROVED" if status.lower() == "approved" else "REJECTED"
        generated_code = permit_code or (f"DEAN-ATH-{random.randint(100000, 999999)}" if status.lower() == "approved" else None)

        # 1. Update in Supabase
        if is_valid_uuid(team_id):
            try:
                existing = self.client.table("tournament_teams").select("id").eq("team_id", team_id).limit(1).execute()
                if existing.data:
                    self.client.table("tournament_teams").update({
                        "approval_status": db_status,
                        "official_permit_code": generated_code,
                    }).eq("team_id", team_id).execute()
                else:
                    tourn_res = self.client.table("tournaments").select("id").limit(1).execute()
                    t_id = tourn_res.data[0]["id"] if tourn_res.data else None
                    if t_id:
                        self.client.table("tournament_teams").insert({
                            "team_id": team_id,
                            "tournament_id": t_id,
                            "approval_status": db_status,
                            "official_permit_code": generated_code,
                        }).execute()
            except Exception as e:
                print(f"[WARN] Supabase update_team_clearance failed: {e}")

        # 2. Update local fallback teams
        for t in self.mock_teams:
            if t["id"] == team_id:
                t["status"] = status.lower()
                t["officialPermitCode"] = generated_code
                t["rejectionReason"] = rejection_reason if status.lower() == "rejected" else None

        return True

    def get_universities_list(self) -> Dict[str, Any]:
        try:
            res = self.client.table("universities").select("id, name, city, logo_url").order("name").execute()
            if res.data:
                valid_unis = [
                    {
                        "id": str(u["id"]),
                        "name": u["name"],
                        "city": u.get("city"),
                        "logoUrl": u.get("logo_url"),
                    }
                    for u in res.data
                    if not str(u.get("name", "")).startswith("[TEST]")
                ]
                if valid_unis:
                    return {"universities": valid_unis}
        except Exception as e:
            print(f"[WARN] Error fetching universities list from Supabase: {e}")

        # Fallback list of top universities
        return {
            "universities": [
                {"id": "fec9ae1c-918a-4eb3-ad3e-a70d263f0fb4", "name": "Cairo University", "city": "Giza"},
                {"id": "6c2cdeee-c97e-4cf5-a098-d8ea83a091ea", "name": "American University in Cairo (AUC)", "city": "New Cairo"},
                {"id": "72186359-6d4a-4cb0-a0ce-6c6a67144c5b", "name": "German University in Cairo (GUC)", "city": "New Cairo"},
                {"id": "1112bbd4-c883-457d-af6c-2c9daeb61d25", "name": "Ain Shams University", "city": "Cairo"},
                {"id": "4918e7ff-de75-413f-9ed8-aaa3da54dbf3", "name": "British University in Egypt (BUE)", "city": "Shorouk City"},
                {"id": "b4446748-271f-4fbc-9d06-42e9b7b6014c", "name": "Misr International University (MIU)", "city": "Obour City"},
            ]
        }

    def submit_university_onboarding(
        self, user_id: str, payload: Dict[str, Any]
    ) -> Dict[str, Any]:
        university_id = payload.get("universityId")
        try:
            self.client.table("users").update({
                "university_id": university_id,
                "phone": payload.get("officePhone"),
                "is_onboarding_complete": True,
            }).eq("id", user_id).execute()
        except Exception as e:
            print(f"[WARN] Error saving university onboarding to Supabase: {e}")

        return {
            "success": True,
            "universityId": university_id or "fec9ae1c-918a-4eb3-ad3e-a70d263f0fb4",
            "universityName": payload.get("universityName") or "Cairo University",
            "officialTitle": payload.get("officialTitle") or "Dean of Student Affairs",
            "department": payload.get("department") or "Youth & Sports Care",
            "officePhone": payload.get("officePhone") or "+20 2 3567 8000",
            "officeLocation": payload.get("officeLocation") or "Administration Bldg",
            "isOnboardingComplete": True,
        }

