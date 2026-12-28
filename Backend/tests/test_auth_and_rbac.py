"""Comprehensive Phase 2 automated test suite for FNCTN Authentication, Session Lifecycle,
CSRF Protection, Invite Onboarding, Role/Scope Enforcement, and PII Non-Leakage.
"""

from datetime import datetime, timedelta, timezone
import os
import sys
from typing import Any, Dict, List, Optional, Tuple
import uuid

import pytest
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
from Authentication.Security.passwords import hash_password
from Authentication.Security.rate_limit import rate_limiter
from Authentication.Security.tokens import hash_opaque_token
from Authentication.dependencies import get_auth_repo
from Admin.dependencies import get_admin_repo
from Athlete.dependencies import get_athlete_repo
from Organizer.dependencies import get_organizer_repo
from Scouting.dependencies import get_scout_repo
from Teams.dependencies import get_team_repo
from University.dependencies import get_university_repo

UNI_CAIRO = "11111111-1111-1111-1111-111111111111"
UNI_AUC = "22222222-2222-2222-2222-222222222222"
TOURNAMENT_1 = "33333333-3333-3333-3333-333333333333"
TEAM_CAIRO = "44444444-4444-4444-4444-444444444444"
TEAM_AUC = "55555555-5555-5555-5555-555555555555"


# ============================================================================
# Stateful In-Memory Fake Repositories (Mirroring Exact Phase 1 SQL RPC Semantics)
# ============================================================================

class InMemoryAuthRepo:
    def __init__(self) -> None:
        self.users: Dict[str, Dict[str, Any]] = {}
        self.athlete_profiles: Dict[str, Dict[str, Any]] = {}
        self.sessions: Dict[str, Dict[str, Any]] = {}  # keyed by session id
        self.action_tokens: Dict[str, Dict[str, Any]] = {}  # keyed by token_hash
        self.invitations: Dict[str, Dict[str, Any]] = {}  # keyed by token_hash
        self.audit_logs: List[Dict[str, Any]] = []

    def seed_user(
        self,
        email: str,
        password: Optional[str],
        roles: List[str],
        first_name: str = "Test",
        last_name: str = "User",
        university_id: Optional[str] = None,
        is_active: bool = True,
        deleted_at: Optional[str] = None,
        national_id_number: Optional[str] = "30209140102934",
        student_id_card_url: Optional[str] = "https://private.storage/student.jpg",
    ) -> Dict[str, Any]:
        uid = str(uuid.uuid4())
        clean_email = email.strip().lower()
        row = {
            "id": uid,
            "email": clean_email,
            "password_hash": hash_password(password) if password else "",
            "first_name": first_name,
            "last_name": last_name,
            "full_name": f"{first_name} {last_name}".strip(),
            "roles": list(roles),
            "university_id": university_id,
            "is_active": is_active,
            "token_version": 1,
            "email_verified_at": datetime.now(timezone.utc).isoformat(),
            "is_onboarding_complete": True,
            "verification_status": "VERIFIED",
            "deleted_at": deleted_at,
            # Sensitive KYC columns present on users row to prove DTOs strip them
            "national_id_number": national_id_number,
            "national_id_front_url": "https://private.storage/nid-front.jpg",
            "national_id_back_url": "https://private.storage/nid-back.jpg",
            "student_id_card_url": student_id_card_url,
        }
        self.users[uid] = row
        return row

    def _safe_copy(self, row: Dict[str, Any], include_password: bool = False) -> Dict[str, Any]:
        allowed = {
            "id", "email", "first_name", "last_name", "full_name", "roles",
            "university_id", "is_active", "token_version", "email_verified_at",
            "is_onboarding_complete", "verification_status", "deleted_at",
        }
        if include_password:
            allowed.add("password_hash")
        return {k: v for k, v in row.items() if k in allowed}

    def get_user_by_email(self, email: str, include_password: bool = False) -> Optional[Dict[str, Any]]:
        clean = email.strip().lower()
        for row in self.users.values():
            if row["email"].lower() == clean and row["deleted_at"] is None:
                return self._safe_copy(row, include_password=include_password)
        return None

    def get_user_by_id(self, user_id: str, include_password: bool = False) -> Optional[Dict[str, Any]]:
        row = self.users.get(str(user_id))
        if not row or row["deleted_at"] is not None:
            return None
        return self._safe_copy(row, include_password=include_password)

    def rpc_register_athlete(
        self,
        email: str,
        password_hash: str,
        first_name: str,
        last_name: str,
        verify_token_hash: str,
        verify_expires_at: datetime,
    ) -> Dict[str, Any]:
        clean = email.strip().lower()
        for row in self.users.values():
            if row["email"].lower() == clean and row["deleted_at"] is None:
                return {"status": "email_exists"}
        uid = str(uuid.uuid4())
        fn = first_name.strip() or clean.split("@")[0]
        ln = last_name.strip()
        row = {
            "id": uid,
            "email": clean,
            "password_hash": password_hash,
            "first_name": fn,
            "last_name": ln,
            "full_name": f"{fn} {ln}".strip(),
            "roles": ["ATHLETE"],
            "university_id": None,
            "is_active": True,
            "token_version": 1,
            "email_verified_at": None,
            "is_onboarding_complete": False,
            "verification_status": "PENDING",
            "deleted_at": None,
        }
        self.users[uid] = row
        self.athlete_profiles[uid] = {"user_id": uid, "sports": [], "cumulative_stats": {}}
        self.action_tokens[verify_token_hash] = {
            "id": str(uuid.uuid4()),
            "user_id": uid,
            "purpose": "EMAIL_VERIFY",
            "token_hash": verify_token_hash,
            "expires_at": verify_expires_at,
            "consumed_at": None,
        }
        return {"status": "created", "user": self._safe_copy(row)}

    def complete_athlete_onboarding(self, user_id: str, profile_data: Dict[str, Any]) -> Dict[str, Any]:
        row = self.users[user_id]
        row["first_name"] = profile_data["firstName"].strip()
        row["last_name"] = profile_data["lastName"].strip()
        row["full_name"] = f"{row['first_name']} {row['last_name']}".strip()
        row["is_onboarding_complete"] = True
        self.athlete_profiles[user_id] = {
            "user_id": user_id,
            "gender": profile_data["gender"],
            "sports": profile_data["sports"],
            "bio": profile_data.get("bio", ""),
        }
        return self._safe_copy(row)

    def create_session(
        self,
        user_id: str,
        token_hash: str,
        expires_at: datetime,
        user_agent: Optional[str] = None,
        ip_address: Optional[str] = None,
        active_portal: str = "athlete",
    ) -> Dict[str, Any]:
        sid = str(uuid.uuid4())
        sess = {
            "id": sid,
            "user_id": user_id,
            "token_hash": token_hash,
            "token_family_id": str(uuid.uuid4()),
            "active_portal": str(active_portal or "athlete").lower(),
            "replaced_by_id": None,
            "user_agent": user_agent,
            "ip_address": ip_address,
            "expires_at": expires_at,
            "revoked_at": None,
            "last_used_at": datetime.now(timezone.utc),
        }
        self.sessions[sid] = sess
        return sess

    def rpc_rotate_refresh_session(
        self,
        token_hash: str,
        new_token_hash: str,
        new_expires_at: datetime,
        user_agent: Optional[str] = None,
        ip_address: Optional[str] = None,
    ) -> Dict[str, Any]:
        sess = next((s for s in self.sessions.values() if s["token_hash"] == token_hash), None)
        if not sess:
            return {"status": "INVALID"}

        # Reuse detection — commits family revocation + audit log without raising
        if sess["revoked_at"] is not None or sess["replaced_by_id"] is not None:
            now = datetime.now(timezone.utc)
            for s in self.sessions.values():
                if s["token_family_id"] == sess["token_family_id"] and s["revoked_at"] is None:
                    s["revoked_at"] = now
            user = self.users.get(sess["user_id"], {})
            self.record_audit_log(
                event_type="AUTH_TOKEN_REUSE_REVOKED",
                description="Refresh token reuse detected; family revoked.",
                actor_user_id=sess["user_id"],
                actor_email=user.get("email", "unknown@fnctn.eg"),
                entity_type="user_session",
                entity_id=sess["id"],
                metadata={"token_family_id": sess["token_family_id"]},
            )
            return {
                "status": "REUSE_DETECTED",
                "user_id": sess["user_id"],
                "token_family_id": sess["token_family_id"],
            }

        if sess["expires_at"] <= datetime.now(timezone.utc):
            sess["revoked_at"] = datetime.now(timezone.utc)
            return {"status": "EXPIRED", "user_id": sess["user_id"]}

        user = self.users.get(sess["user_id"])
        if not user or user["deleted_at"] is not None or not user["is_active"]:
            for s in self.sessions.values():
                if s["token_family_id"] == sess["token_family_id"] and s["revoked_at"] is None:
                    s["revoked_at"] = datetime.now(timezone.utc)
            return {"status": "USER_INACTIVE", "user_id": sess["user_id"]}

        new_sid = str(uuid.uuid4())
        new_sess = {
            "id": new_sid,
            "user_id": sess["user_id"],
            "token_hash": new_token_hash,
            "token_family_id": sess["token_family_id"],
            "active_portal": sess.get("active_portal", "athlete"),
            "replaced_by_id": None,
            "user_agent": user_agent,
            "ip_address": ip_address,
            "expires_at": new_expires_at,
            "revoked_at": None,
            "last_used_at": datetime.now(timezone.utc),
        }
        self.sessions[new_sid] = new_sess
        sess["revoked_at"] = datetime.now(timezone.utc)
        sess["replaced_by_id"] = new_sid
        return {
            "status": "OK",
            "session_id": new_sid,
            "token_family_id": sess["token_family_id"],
            "active_portal": sess.get("active_portal", "athlete"),
            "user": self._safe_copy(user),
        }

    def revoke_session_by_token_hash(self, token_hash: str) -> bool:
        for s in self.sessions.values():
            if s["token_hash"] == token_hash and s["revoked_at"] is None:
                s["revoked_at"] = datetime.now(timezone.utc)
                return True
        return False

    def revoke_all_sessions_and_bump_token_version(self, user_id: str) -> int:
        user = self.users.get(user_id)
        if not user:
            return 0
        user["token_version"] += 1
        now = datetime.now(timezone.utc)
        for s in self.sessions.values():
            if s["user_id"] == user_id and s["revoked_at"] is None:
                s["revoked_at"] = now
        return user["token_version"]

    def invalidate_unused_action_tokens(self, user_id: str, purpose: str) -> int:
        now = datetime.now(timezone.utc)
        count = 0
        for tok in self.action_tokens.values():
            if tok["user_id"] == user_id and tok["purpose"] == purpose and tok["consumed_at"] is None:
                tok["consumed_at"] = now
                count += 1
        return count

    def create_action_token(
        self, user_id: str, purpose: str, token_hash: str, expires_at: datetime
    ) -> Dict[str, Any]:
        row = {
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "purpose": purpose,
            "token_hash": token_hash,
            "expires_at": expires_at,
            "consumed_at": None,
        }
        self.action_tokens[token_hash] = row
        return row

    def rpc_consume_action_token(
        self, token_hash: str, purpose: str, new_password_hash: Optional[str] = None
    ) -> Dict[str, Any]:
        tok = self.action_tokens.get(token_hash)
        if not tok or tok["purpose"] != purpose:
            return {"status": "INVALID"}
        if tok["consumed_at"] is not None:
            return {"status": "ALREADY_USED"}
        if tok["expires_at"] <= datetime.now(timezone.utc):
            return {"status": "EXPIRED"}
        user = self.users.get(tok["user_id"])
        if not user or user["deleted_at"] is not None or not user["is_active"]:
            return {"status": "USER_INACTIVE"}

        now = datetime.now(timezone.utc)
        if purpose == "PASSWORD_RESET":
            if not new_password_hash:
                return {"status": "PASSWORD_REQUIRED"}
            user["password_hash"] = new_password_hash
            user["token_version"] += 1
            user["email_verified_at"] = user["email_verified_at"] or now.isoformat()
            for s in self.sessions.values():
                if s["user_id"] == user["id"] and s["revoked_at"] is None:
                    s["revoked_at"] = now
            for t in self.action_tokens.values():
                if t["user_id"] == user["id"] and t["purpose"] == "PASSWORD_RESET" and t["consumed_at"] is None:
                    t["consumed_at"] = now
            self.record_audit_log(
                event_type="PASSWORD_RESET_COMPLETED",
                description="Password reset completed; token_version bumped and sessions revoked.",
                actor_user_id=user["id"],
                actor_email=user["email"],
                entity_type="user",
                entity_id=user["id"],
            )
        else:
            user["email_verified_at"] = user["email_verified_at"] or now.isoformat()
            tok["consumed_at"] = now
        return {"status": "OK", "user_id": user["id"], "email": user["email"]}

    def create_invitation(
        self,
        email: str,
        role: str,
        university_id: Optional[str],
        token_hash: str,
        invited_by: str,
        expires_at: datetime,
    ) -> Dict[str, Any]:
        clean = email.strip().lower()
        now = datetime.now(timezone.utc)
        for inv in self.invitations.values():
            if inv["email"] == clean and inv["role"] == role and inv["accepted_at"] is None and inv["revoked_at"] is None:
                inv["revoked_at"] = now.isoformat()
        row = {
            "id": str(uuid.uuid4()),
            "email": clean,
            "role": role,
            "university_id": university_id,
            "token_hash": token_hash,
            "invited_by": invited_by,
            "expires_at": expires_at.isoformat(),
            "accepted_at": None,
            "revoked_at": None,
        }
        self.invitations[token_hash] = row
        return row

    def get_invitation_by_token_hash(self, token_hash: str) -> Optional[Dict[str, Any]]:
        return self.invitations.get(token_hash)

    def rpc_accept_invitation(
        self,
        token_hash: str,
        password_hash: Optional[str] = None,
        first_name: Optional[str] = None,
        last_name: Optional[str] = None,
    ) -> Dict[str, Any]:
        inv = self.invitations.get(token_hash)
        if not inv:
            return {"status": "invalid"}
        if inv["revoked_at"] is not None:
            return {"status": "revoked"}
        if inv["accepted_at"] is not None:
            return {"status": "already_accepted"}
        if datetime.fromisoformat(inv["expires_at"]) <= datetime.now(timezone.utc):
            return {"status": "expired"}

        existing = next(
            (u for u in self.users.values() if u["email"] == inv["email"] and u["deleted_at"] is None),
            None,
        )
        if existing:
            if not existing["is_active"]:
                return {"status": "user_suspended"}
            if inv["role"] not in existing["roles"]:
                existing["roles"] = [*existing["roles"], inv["role"]]
            # COALESCE(v_invite.university_id, existing.university_id)
            if inv["university_id"] is not None:
                existing["university_id"] = inv["university_id"]
            existing["email_verified_at"] = existing["email_verified_at"] or datetime.now(timezone.utc).isoformat()
            existing["token_version"] += 1
            user = existing
            mode = "role_appended"
        else:
            if not password_hash:
                return {"status": "password_required"}
            uid = str(uuid.uuid4())
            fn = (first_name or "").strip() or inv["email"].split("@")[0]
            ln = (last_name or "").strip()
            user = {
                "id": uid,
                "email": inv["email"],
                "password_hash": password_hash,
                "first_name": fn,
                "last_name": ln,
                "full_name": f"{fn} {ln}".strip(),
                "roles": [inv["role"]],
                "university_id": inv["university_id"],
                "is_active": True,
                "token_version": 1,
                "email_verified_at": datetime.now(timezone.utc).isoformat(),
                "is_onboarding_complete": True,
                "verification_status": "VERIFIED",
                "deleted_at": None,
            }
            self.users[uid] = user
            mode = "user_created"

        inv["accepted_at"] = datetime.now(timezone.utc).isoformat()
        self.record_audit_log(
            event_type="INVITATION_ACCEPTED",
            description=f"Invitation accepted ({mode})",
            actor_user_id=user["id"],
            actor_email=user["email"],
            entity_type="user_invitation",
            entity_id=inv["id"],
            metadata={"role": inv["role"], "mode": mode},
        )
        return {
            "status": "accepted",
            "mode": mode,
            "password_unchanged": mode == "role_appended",
            "user": self._safe_copy(user),
        }

    def record_audit_log(
        self,
        event_type: str,
        description: str,
        actor_user_id: Optional[str],
        actor_email: str,
        entity_type: Optional[str] = None,
        entity_id: Optional[str] = None,
        metadata: Optional[Dict[str, Any]] = None,
    ) -> None:
        self.audit_logs.append({
            "event_type": event_type,
            "description": description,
            "actor_user_id": actor_user_id,
            "actor_email": actor_email,
            "entity_type": entity_type,
            "entity_id": entity_id,
            "metadata": metadata or {},
        })


class FakeAdminRepo:
    def __init__(self, auth_repo: InMemoryAuthRepo) -> None:
        self.auth_repo = auth_repo

    def get_platform_metrics(self):
        return {
            "totalUsersCount": len(self.auth_repo.users),
            "totalAthletesCount": 1,
            "totalOrganizersCount": 1,
            "totalUniversitiesCount": 2,
            "activeTournamentsCount": 1,
            "liveMatchesNowCount": 0,
            "totalFeesProcessedEgp": 0,
        }

    def get_system_health(self):
        return {"databaseStatus": "healthy", "storageStatus": "healthy", "apiLatencyMs": 10}

    def get_recent_audit_logs(self, limit: int = 10):
        return []

    def get_users(self, **kwargs):
        return {"totalUsersCount": 0, "page": 1, "limit": 25, "users": []}

    def update_user_role(self, user_id: str, role: str, actor_email: str) -> bool:
        u = self.auth_repo.users.get(user_id)
        if not u:
            return False
        role_map = {"participant": "ATHLETE", "organizer": "ORGANIZER", "university": "UNI_ADMIN", "scout": "SCOUT", "admin": "ADMIN"}
        u["roles"] = [role_map.get(role.lower(), "ATHLETE")]
        u["token_version"] += 1
        self.auth_repo.record_audit_log("USER_ROLE_CHANGED", f"Updated to {role}", None, actor_email, "user", user_id)
        return True

    def update_user_status(self, user_id: str, status: str, reason: Optional[str], actor_email: str) -> bool:
        u = self.auth_repo.users.get(user_id)
        if not u:
            return False
        suspended = status.lower() == "suspended"
        u["is_active"] = not suspended
        u["token_version"] += 1
        if suspended:
            self.auth_repo.revoke_all_sessions_and_bump_token_version(user_id)
        self.auth_repo.record_audit_log("USER_SUSPENDED" if suspended else "USER_REACTIVATED", f"Status={status}", None, actor_email, "user", user_id)
        return True


class FakeOrganizerRepo:
    def get_dashboard(self, organizer_id: str):
        return {
            "organizerCommittee": "FNCTN Committee",
            "distinctUniversitiesCount": 2,
            "pendingIdCount": 0,
            "pendingFeeCount": 0,
            "tournaments": [],
        }

    def delete_tournament(self, tournament_id: str):
        return True

    def delete_organizer_team(self, team_id: str):
        return True

    def get_verification_desk(self, tournament_id: Optional[str] = None):
        return {
            "tournamentId": tournament_id or "all",
            "tournamentTitle": "Test Cup",
            "pendingPayments": [],
            "playerCardReviews": [],
        }


class FakeUniversityRepo:
    def get_team_university_id(self, team_id: str) -> Optional[str]:
        return UNI_CAIRO if team_id == TEAM_CAIRO else UNI_AUC if team_id == TEAM_AUC else None

    def get_student_queue(self, university_id: Optional[str]):
        return {
            "universityId": university_id or UNI_CAIRO,
            "universityName": "Cairo University",
            "pendingCount": 0,
            "students": [],
        }

    def update_student_clearance(self, student_id: str, status: str, rejection_reason: Optional[str]):
        return True

    def get_university_teams(self, university_id: Optional[str]):
        return {
            "universityId": university_id or UNI_CAIRO,
            "universityName": "Cairo University",
            "pendingCount": 0,
            "teams": [],
        }

    def update_team_clearance(self, team_id: str, status: str, permit_code: Optional[str], reason: Optional[str]):
        return True


class FakeScoutRepo:
    def __init__(self) -> None:
        self.bookmarks: Dict[str, set] = {}

    def search_athletes(self, scout_id: str, **kwargs):
        bset = self.bookmarks.get(scout_id, set())
        return {
            "totalAthletesCount": 1,
            "page": 1,
            "limit": 20,
            "athletes": [
                {
                    "id": "ath-1",
                    "fullName": "Omar Hassan",
                    "university": "Cairo University",
                    "sport": "Football",
                    "primaryPosition": "Striker",
                    "age": 21,
                    "heightCm": 182,
                    "dominantFoot": "Right",
                    "avatarUrl": "/standard-athlete-avatar.jpg",
                    "stats": {"matchesPlayed": 8, "goalsOrPoints": 11, "assists": 4, "mvpAwards": 3},
                    "isBookmarked": "ath-1" in bset,
                }
            ],
        }

    def toggle_bookmark(self, scout_id: str, athlete_id: str, notes: Optional[str]):
        bset = self.bookmarks.setdefault(scout_id, set())
        if athlete_id in bset:
            bset.remove(athlete_id)
            return {"success": True, "isBookmarked": False}
        bset.add(athlete_id)
        return {"success": True, "isBookmarked": True}


class FakeTeamRepo:
    def __init__(self, captain_map: Dict[str, str]) -> None:
        self.captain_map = captain_map  # team_id -> captain user_id

    def get_teams_hub(self, user_id: str):
        return {"teams": [], "openTournaments": []}

    def is_team_captain(self, user_id: str, team_id: str) -> bool:
        return self.captain_map.get(team_id) == user_id

    def apply_to_tournament(self, tournament_id: str, team_id: str, captain_certified: bool):
        return {
            "applicationId": str(uuid.uuid4()),
            "tournamentId": tournament_id,
            "teamId": team_id,
            "status": "applied",
            "submittedAt": datetime.now(timezone.utc).isoformat(),
            "feeDueEgp": 500,
            "paymentInstructions": "Pay via InstaPay",
        }


class FakeAthleteRepo:
    def __init__(self, auth_repo: InMemoryAuthRepo) -> None:
        self.auth_repo = auth_repo

    def get_dashboard_data(self, user_id: str):
        u = self.auth_repo.users.get(user_id) or {}
        return {
            "athlete": {
                "id": user_id,
                "fullName": u.get("full_name", "Test Athlete"),
                "university": "Cairo University",
                "verificationStatus": "verified",
            },
            "upcomingMatches": [],
            "activeTeamSummary": None,
            "alerts": [],
        }

    def get_profile_data(self, user_id: str):
        u = self.auth_repo.users.get(user_id) or {}
        return {
            "id": user_id,
            "firstName": u.get("first_name", "Test"),
            "lastName": u.get("last_name", "Athlete"),
            "email": u.get("email", "athlete@cu.edu.eg"),
            "phone": "+201001234567",
            "university": "Cairo University",
            "faculty": "Engineering",
            "academicYear": "Year 3",
            "studentIdNumber": "CU-123",
            "nationalIdNumber": "30209140102934",
            "sports": ["Football"],
            "primaryPosition": "Striker",
            "jerseyNumber": 9,
            "dominantFoot": "Right",
            "heightCm": 180,
            "weightKg": 75,
            "bio": "",
            "photoUrl": "",
            "studentIdDoc": {"type": "student_id", "status": "verified"},
            "nationalIdDoc": {"type": "national_id", "status": "verified"},
            "overallVerificationStatus": "verified",
            "scoutViews": 0,
            "stats": {"goals": 0, "assists": 0, "matchesPlayed": 0, "mvpAwards": 0, "topSpeedKmH": 0.0},
        }


# ============================================================================
# Pytest Fixtures & Helpers
# ============================================================================

@pytest.fixture
def env():
    rate_limiter.reset()
    auth_repo = InMemoryAuthRepo()
    athlete = auth_repo.seed_user("athlete@cu.edu.eg", "AthletePass123!", ["ATHLETE"], "Omar", "Hassan", UNI_CAIRO)
    athlete_other = auth_repo.seed_user("teammate@cu.edu.eg", "TeammatePass123!", ["ATHLETE"], "Ali", "Tarek", UNI_CAIRO)
    athlete_auc = auth_repo.seed_user("student@aucegypt.edu", "AucPass123!", ["ATHLETE"], "Nour", "Adel", UNI_AUC)
    organizer = auth_repo.seed_user("org@fnctn.eg", "OrgPass123!", ["ORGANIZER"], "Amr", "Fahmy")
    admin = auth_repo.seed_user("admin@fnctn.eg", "AdminPass123!", ["ADMIN"], "System", "Admin")
    uni_cairo_admin = auth_repo.seed_user("dean@cu.edu.eg", "DeanPass123!", ["UNI_ADMIN"], "Dr.", "Hesham", UNI_CAIRO)
    scout_1 = auth_repo.seed_user("scout1@club.eg", "ScoutPass123!", ["SCOUT"], "Scout", "One")
    scout_2 = auth_repo.seed_user("scout2@club.eg", "ScoutPass123!", ["SCOUT"], "Scout", "Two")
    suspended = auth_repo.seed_user("suspended@cu.edu.eg", "SuspPass123!", ["ATHLETE"], "Banned", "User", UNI_CAIRO, is_active=False)
    empty_hash = auth_repo.seed_user("emptyhash@cu.edu.eg", None, ["ATHLETE"], "Empty", "Hash", UNI_CAIRO)

    admin_repo = FakeAdminRepo(auth_repo)
    athlete_repo = FakeAthleteRepo(auth_repo)
    org_repo = FakeOrganizerRepo()
    uni_repo = FakeUniversityRepo()
    scout_repo = FakeScoutRepo()
    team_repo = FakeTeamRepo(captain_map={TEAM_CAIRO: athlete["id"]})

    app.dependency_overrides[get_auth_repo] = lambda: auth_repo
    app.dependency_overrides[get_admin_repo] = lambda: admin_repo
    app.dependency_overrides[get_athlete_repo] = lambda: athlete_repo
    app.dependency_overrides[get_organizer_repo] = lambda: org_repo
    app.dependency_overrides[get_university_repo] = lambda: uni_repo
    app.dependency_overrides[get_scout_repo] = lambda: scout_repo
    app.dependency_overrides[get_team_repo] = lambda: team_repo

    yield {
        "auth_repo": auth_repo,
        "scout_repo": scout_repo,
        "users": {
            "athlete": athlete,
            "athlete_other": athlete_other,
            "athlete_auc": athlete_auc,
            "organizer": organizer,
            "admin": admin,
            "uni_cairo_admin": uni_cairo_admin,
            "scout_1": scout_1,
            "scout_2": scout_2,
            "suspended": suspended,
            "empty_hash": empty_hash,
        },
    }
    app.dependency_overrides.clear()


def _login_client(email: str, password: str, portal: str) -> Tuple[TestClient, str]:
    client = TestClient(app)
    res = client.post("/api/auth/login", json={"email": email, "password": password, "portal": portal})
    assert res.status_code == 200, res.text
    csrf = res.json()["csrfToken"]
    return client, csrf


# ============================================================================
# Tests
# ============================================================================

def test_athlete_self_registration_and_no_role_escalation(env):
    client = TestClient(app)

    # Attempting to pass `role: ADMIN` must be rejected by extra="forbid"
    esc = client.post(
        "/api/auth/register",
        json={"email": "hacker@cu.edu.eg", "password": "Password123!", "role": "ADMIN"},
    )
    assert esc.status_code == 422

    # Valid athlete signup sets HttpOnly cookies and returns Tier-1 AuthIdentityDTO
    res = client.post(
        "/api/auth/register",
        json={"email": "New.Athlete@cu.edu.eg", "password": "Password123!", "firstName": "Youssef", "lastName": "Samir"},
    )
    assert res.status_code == 201
    body = res.json()
    assert body["user"]["email"] == "new.athlete@cu.edu.eg"
    assert body["user"]["roles"] == ["ATHLETE"]
    assert body["user"]["emailVerified"] is False
    assert "fnctn_access" in client.cookies
    assert "fnctn_refresh" in client.cookies
    assert "fnctn_csrf" in client.cookies
    assert "accessToken" not in body
    assert "refreshToken" not in body

    # Duplicate email returns 409
    dup = client.post(
        "/api/auth/register",
        json={"email": "new.athlete@cu.edu.eg", "password": "Password123!"},
    )
    assert dup.status_code == 409


def test_portal_aware_login_and_bypass_elimination(env):
    client = TestClient(app)

    # Empty password_hash account must NEVER authenticate with any password
    empty_res = client.post(
        "/api/auth/login",
        json={"email": "emptyhash@cu.edu.eg", "password": "any-password", "portal": "athlete"},
    )
    assert empty_res.status_code == 401

    # Suspended user rejected
    susp_res = client.post(
        "/api/auth/login",
        json={"email": "suspended@cu.edu.eg", "password": "SuspPass123!", "portal": "athlete"},
    )
    assert susp_res.status_code == 403

    # Staff trying public athlete portal gets generic 401 (no staff account leakage)
    staff_on_athlete = client.post(
        "/api/auth/login",
        json={"email": "admin@fnctn.eg", "password": "AdminPass123!", "portal": "athlete"},
    )
    assert staff_on_athlete.status_code == 401
    assert staff_on_athlete.json()["detail"] == "Invalid email or password"

    # Athlete trying staff portal gets 403
    athlete_on_staff = client.post(
        "/api/auth/login",
        json={"email": "athlete@cu.edu.eg", "password": "AthletePass123!", "portal": "staff"},
    )
    assert athlete_on_staff.status_code == 403

    # Valid staff login succeeds
    staff_ok = client.post(
        "/api/auth/login",
        json={"email": "org@fnctn.eg", "password": "OrgPass123!", "portal": "staff"},
    )
    assert staff_ok.status_code == 200
    assert staff_ok.json()["user"]["roles"] == ["ORGANIZER"]


def test_x_user_id_header_spoofing_completely_blocked(env):
    admin_id = env["users"]["admin"]["id"]
    client = TestClient(app)
    spoof_headers = {"X-User-Id": admin_id, "Authorization": "Bearer fake.jwt.token"}

    for path in (
        "/api/auth/me",
        "/api/admin/dashboard",
        "/api/organizer/dashboard",
        "/api/university/students",
        "/api/scout/athletes",
        "/api/teams",
    ):
        res = client.get(path, headers=spoof_headers)
        assert res.status_code == 401, f"Expected 401 on {path}, got {res.status_code}"


def test_refresh_rotation_and_reuse_family_revocation(env):
    client, csrf = _login_client("athlete@cu.edu.eg", "AthletePass123!", "athlete")
    refresh_t1 = client.cookies.get("fnctn_refresh")
    assert refresh_t1

    # Rotate T1 -> T2
    r1 = client.post("/api/auth/refresh", headers={"X-CSRF-Token": csrf})
    assert r1.status_code == 200
    refresh_t2 = client.cookies.get("fnctn_refresh")
    assert refresh_t2 and refresh_t2 != refresh_t1

    # Replay stolen old token T1 -> triggers REUSE_DETECTED and revokes ENTIRE family (including T2)
    attacker = TestClient(app)
    attacker.cookies.set("fnctn_refresh", refresh_t1)
    attacker.cookies.set("fnctn_csrf", csrf)
    replay = attacker.post("/api/auth/refresh", headers={"X-CSRF-Token": csrf})
    assert replay.status_code == 401
    assert any(log["event_type"] == "AUTH_TOKEN_REUSE_REVOKED" for log in env["auth_repo"].audit_logs)

    # Legitimate client's T2 must now also fail because the whole family was revoked
    r2 = client.post("/api/auth/refresh", headers={"X-CSRF-Token": csrf})
    assert r2.status_code == 401


def test_instant_jwt_revocation_on_logout_all_and_admin_suspension(env):
    # 1. logout-all bumps token_version -> previously issued access cookie immediately fails
    ath_client, ath_csrf = _login_client("athlete@cu.edu.eg", "AthletePass123!", "athlete")
    saved_access = ath_client.cookies.get("fnctn_access")
    assert ath_client.get("/api/auth/me").status_code == 200

    res = ath_client.post("/api/auth/logout-all", headers={"X-CSRF-Token": ath_csrf})
    assert res.status_code == 200

    replay = TestClient(app)
    replay.cookies.set("fnctn_access", saved_access)
    assert replay.get("/api/auth/me").status_code == 401

    # 2. Admin suspending an active user instantly invalidates their existing access cookie
    ath_client2, _ = _login_client("athlete@cu.edu.eg", "AthletePass123!", "athlete")
    assert ath_client2.get("/api/auth/me").status_code == 200

    admin_client, admin_csrf = _login_client("admin@fnctn.eg", "AdminPass123!", "staff")
    susp = admin_client.put(
        f"/api/admin/users/{env['users']['athlete']['id']}/status",
        json={"status": "suspended", "reason": "Policy violation"},
        headers={"X-CSRF-Token": admin_csrf},
    )
    assert susp.status_code == 200
    assert ath_client2.get("/api/auth/me").status_code == 401


def test_race_safe_verify_email_and_password_reset(env):
    client = TestClient(app)
    reg = client.post(
        "/api/auth/register",
        json={"email": "verifyme@cu.edu.eg", "password": "OldPassword123!"},
    )
    assert reg.status_code == 201
    old_access = client.cookies.get("fnctn_access")

    # Simulate retrieving the raw verify token by creating a known action token in repo
    uid = reg.json()["user"]["id"]
    raw_verify = "verify-token-secret-value-1234567890"
    env["auth_repo"].create_action_token(
        uid, "EMAIL_VERIFY", hash_opaque_token(raw_verify), datetime.now(timezone.utc) + timedelta(hours=1)
    )

    v1 = client.post("/api/auth/verify-email", json={"token": raw_verify})
    assert v1.status_code == 200
    assert client.get("/api/auth/me").json()["user"]["emailVerified"] is True
    # Consuming a second time fails
    v2 = client.post("/api/auth/verify-email", json={"token": raw_verify})
    assert v2.status_code == 400

    # Password reset bumps token_version, revokes sessions, and rejects token reuse
    raw_reset = "reset-token-secret-value-1234567890"
    env["auth_repo"].create_action_token(
        uid, "PASSWORD_RESET", hash_opaque_token(raw_reset), datetime.now(timezone.utc) + timedelta(hours=1)
    )
    rp1 = client.post("/api/auth/reset-password", json={"token": raw_reset, "newPassword": "NewPassword456!"})
    assert rp1.status_code == 200
    # Reusing reset token fails
    rp2 = client.post("/api/auth/reset-password", json={"token": raw_reset, "newPassword": "AnotherPass789!"})
    assert rp2.status_code == 400
    # Old access token invalidated
    stale = TestClient(app)
    stale.cookies.set("fnctn_access", old_access)
    assert stale.get("/api/auth/me").status_code == 401
    # New password works
    new_login = TestClient(app).post(
        "/api/auth/login",
        json={"email": "verifyme@cu.edu.eg", "password": "NewPassword456!", "portal": "athlete"},
    )
    assert new_login.status_code == 200


def test_invite_only_provisioning_new_and_existing_athlete_upgrade(env):
    admin_client, admin_csrf = _login_client("admin@fnctn.eg", "AdminPass123!", "staff")
    org_client, org_csrf = _login_client("org@fnctn.eg", "OrgPass123!", "staff")

    # Non-admin cannot create invitations
    denied = org_client.post(
        "/api/auth/invitations",
        json={"email": "newstaff@fnctn.eg", "role": "ORGANIZER"},
        headers={"X-CSRF-Token": org_csrf},
    )
    assert denied.status_code == 403

    # UNI_ADMIN invitation without universityId rejected
    bad_uni = admin_client.post(
        "/api/auth/invitations",
        json={"email": "newdean@cu.edu.eg", "role": "UNI_ADMIN"},
        headers={"X-CSRF-Token": admin_csrf},
    )
    assert bad_uni.status_code == 422

    # 1. Existing active ATHLETE invited to ORGANIZER -> preserves university_id (COALESCE) & requires currentPassword
    raw_tok_existing = "invite-token-existing-athlete-123456"
    env["auth_repo"].create_invitation(
        email="athlete@cu.edu.eg",
        role="ORGANIZER",
        university_id=None,
        token_hash=hash_opaque_token(raw_tok_existing),
        invited_by=env["users"]["admin"]["id"],
        expires_at=datetime.now(timezone.utc) + timedelta(hours=24),
    )

    pub = TestClient(app)
    prev = pub.get(f"/api/auth/invitations/preview?token={raw_tok_existing}")
    assert prev.status_code == 200
    assert prev.json()["existingAccount"] is True

    # Missing currentPassword fails (never silently discards password!)
    no_pw = pub.post("/api/auth/invitations/accept", json={"token": raw_tok_existing, "password": "IgnoredPassword1!"})
    assert no_pw.status_code == 400

    # Wrong currentPassword fails
    wrong_pw = pub.post("/api/auth/invitations/accept", json={"token": raw_tok_existing, "currentPassword": "Wrong!"})
    assert wrong_pw.status_code == 401

    # Valid currentPassword appends ORGANIZER while preserving Cairo university_id and existing password
    ok_upgrade = pub.post(
        "/api/auth/invitations/accept",
        json={"token": raw_tok_existing, "currentPassword": "AthletePass123!"},
    )
    assert ok_upgrade.status_code == 200
    data = ok_upgrade.json()
    assert data["mode"] == "role_appended"
    assert data["passwordUnchanged"] is True
    assert set(data["user"]["roles"]) == {"ATHLETE", "ORGANIZER"}
    assert data["user"]["universityId"] == UNI_CAIRO

    # 2. Brand-new staff invite creates user
    raw_tok_new = "invite-token-brand-new-staff-123456"
    env["auth_repo"].create_invitation(
        email="brandnew.staff@fnctn.eg",
        role="ORGANIZER",
        university_id=None,
        token_hash=hash_opaque_token(raw_tok_new),
        invited_by=env["users"]["admin"]["id"],
        expires_at=datetime.now(timezone.utc) + timedelta(hours=24),
    )
    pub2 = TestClient(app)
    ok_new = pub2.post(
        "/api/auth/invitations/accept",
        json={"token": raw_tok_new, "password": "StrongStaffPassword1!", "firstName": "Karim", "lastName": "Nabil"},
    )
    assert ok_new.status_code == 200
    assert ok_new.json()["mode"] == "user_created"
    assert ok_new.json()["user"]["roles"] == ["ORGANIZER"]


def test_csrf_protection_on_cookie_authenticated_mutations(env):
    admin_client, admin_csrf = _login_client("admin@fnctn.eg", "AdminPass123!", "staff")

    # Missing X-CSRF-Token -> 403
    no_csrf = admin_client.delete(f"/api/organizer/tournaments/{TOURNAMENT_1}")
    assert no_csrf.status_code == 403

    # Mismatched X-CSRF-Token -> 403
    bad_csrf = admin_client.delete(
        f"/api/organizer/tournaments/{TOURNAMENT_1}",
        headers={"X-CSRF-Token": "wrong-csrf-token"},
    )
    assert bad_csrf.status_code == 403

    # Untrusted Origin -> 403
    bad_origin = admin_client.delete(
        f"/api/organizer/tournaments/{TOURNAMENT_1}",
        headers={"X-CSRF-Token": admin_csrf, "Origin": "https://evil.attacker.com"},
    )
    assert bad_origin.status_code == 403

    # Valid CSRF + allowed Origin -> 200
    ok = admin_client.delete(
        f"/api/organizer/tournaments/{TOURNAMENT_1}",
        headers={"X-CSRF-Token": admin_csrf, "Origin": "http://localhost:8443"},
    )
    assert ok.status_code == 200


def test_role_and_scope_enforcement_across_all_portals_and_pii_non_leakage(env):
    athlete_client, athlete_csrf = _login_client("athlete@cu.edu.eg", "AthletePass123!", "athlete")
    teammate_client, teammate_csrf = _login_client("teammate@cu.edu.eg", "TeammatePass123!", "athlete")
    org_client, org_csrf = _login_client("org@fnctn.eg", "OrgPass123!", "staff")
    admin_client, admin_csrf = _login_client("admin@fnctn.eg", "AdminPass123!", "staff")
    uni_client, uni_csrf = _login_client("dean@cu.edu.eg", "DeanPass123!", "university")
    scout1_client, scout1_csrf = _login_client("scout1@club.eg", "ScoutPass123!", "scout")
    scout2_client, _ = _login_client("scout2@club.eg", "ScoutPass123!", "scout")

    # 1. /api/admin/* -> ADMIN only
    assert admin_client.get("/api/admin/dashboard").status_code == 200
    assert org_client.get("/api/admin/dashboard").status_code == 403
    assert athlete_client.get("/api/admin/dashboard").status_code == 403

    # 2. Organizer operations vs ADMIN-only destructive deletions
    assert org_client.get("/api/organizer/dashboard").status_code == 200
    assert athlete_client.get("/api/organizer/dashboard").status_code == 403
    assert org_client.delete(f"/api/organizer/tournaments/{TOURNAMENT_1}", headers={"X-CSRF-Token": org_csrf}).status_code == 403
    assert org_client.delete(f"/api/organizer/teams/{TEAM_CAIRO}", headers={"X-CSRF-Token": org_csrf}).status_code == 403
    assert admin_client.delete(f"/api/organizer/teams/{TEAM_CAIRO}", headers={"X-CSRF-Token": admin_csrf}).status_code == 200

    # Staff KYC review logs KYC_PII_ACCESSED
    rev = org_client.get(f"/api/organizer/tournaments/{TOURNAMENT_1}/review")
    assert rev.status_code == 200
    assert any(log["event_type"] == "KYC_PII_ACCESSED" for log in env["auth_repo"].audit_logs)

    # 3. University tenant scoping (UNI_ADMIN locked to own university_id)
    assert athlete_client.get("/api/university/students").status_code == 403
    assert uni_client.get("/api/university/students").status_code == 200
    assert uni_client.get(f"/api/university/students?university_id={UNI_AUC}").status_code == 403
    # Cross-university student clearance blocked (403); own university allowed (200)
    auc_student_id = env["users"]["athlete_auc"]["id"]
    cu_student_id = env["users"]["athlete"]["id"]
    assert uni_client.put(
        f"/api/university/students/{auc_student_id}/clearance",
        json={"status": "approved"},
        headers={"X-CSRF-Token": uni_csrf},
    ).status_code == 403
    assert uni_client.put(
        f"/api/university/students/{cu_student_id}/clearance",
        json={"status": "approved"},
        headers={"X-CSRF-Token": uni_csrf},
    ).status_code == 200
    # Cross-university team clearance blocked (403)
    assert uni_client.put(
        f"/api/university/teams/{TEAM_AUC}/clearance",
        json={"status": "approved", "officialPermitCode": "PERMIT-1"},
        headers={"X-CSRF-Token": uni_csrf},
    ).status_code == 403

    # 4. Scouting role restriction + per-scout bookmark isolation
    assert athlete_client.get("/api/scout/athletes").status_code == 403
    s1_bm = scout1_client.post(
        "/api/scout/bookmarks",
        json={"athleteId": "ath-1", "notes": "Top striker"},
        headers={"X-CSRF-Token": scout1_csrf},
    )
    assert s1_bm.status_code == 200 and s1_bm.json()["isBookmarked"] is True
    assert scout1_client.get("/api/scout/athletes").json()["athletes"][0]["isBookmarked"] is True
    # Scout 2 must NOT see Scout 1's bookmark
    assert scout2_client.get("/api/scout/athletes").json()["athletes"][0]["isBookmarked"] is False

    # 5. Tournament application enforces team CAPTAIN
    non_cap = teammate_client.post(
        f"/api/tournaments/{TOURNAMENT_1}/apply",
        json={"teamId": TEAM_CAIRO, "captainCertified": True},
        headers={"X-CSRF-Token": teammate_csrf},
    )
    assert non_cap.status_code == 403
    cap_ok = athlete_client.post(
        f"/api/tournaments/{TOURNAMENT_1}/apply",
        json={"teamId": TEAM_CAIRO, "captainCertified": True},
        headers={"X-CSRF-Token": athlete_csrf},
    )
    assert cap_ok.status_code == 201

    # 6. Strict PII non-leakage on /api/auth/me and /api/scout/athletes
    forbidden_pii_keys = {
        "password_hash",
        "passwordHash",
        "national_id_number",
        "nationalIdNumber",
        "national_id_front_url",
        "national_id_back_url",
        "student_id_card_url",
    }
    me_body = athlete_client.get("/api/auth/me").json()
    assert forbidden_pii_keys.isdisjoint(set(me_body["user"].keys()))
    scout_athlete_keys = set(scout1_client.get("/api/scout/athletes").json()["athletes"][0].keys())
    assert forbidden_pii_keys.isdisjoint(scout_athlete_keys)
    assert "email" not in scout_athlete_keys
    assert "phone" not in scout_athlete_keys


def test_login_rate_limiting_returns_429(env):
    client = TestClient(app)
    for _ in range(10):
        res = client.post(
            "/api/auth/login",
            json={"email": "ratelimit@cu.edu.eg", "password": "WrongPassword1!", "portal": "athlete"},
        )
        assert res.status_code == 401

    blocked = client.post(
        "/api/auth/login",
        json={"email": "ratelimit@cu.edu.eg", "password": "WrongPassword1!", "portal": "athlete"},
    )
    assert blocked.status_code == 429
    assert "retry-after" in {k.lower() for k in blocked.headers.keys()}


def test_portal_scoped_sessions_dual_role_isolation_and_prior_session_revocation(env):
    auth_repo = env["auth_repo"]
    auth_repo.seed_user(
        "dual@cu.edu.eg",
        "DualRolePass123!",
        ["ATHLETE", "ORGANIZER"],
        "Dual",
        "User",
        UNI_CAIRO,
    )
    auth_repo.seed_user(
        "dual.uni@cu.edu.eg",
        "DualUniPass123!",
        ["ATHLETE", "UNI_ADMIN"],
        "Dual",
        "Registrar",
        UNI_CAIRO,
    )

    # 1. Dual ATHLETE + ORGANIZER logs into `staff` portal
    client, csrf_staff = _login_client("dual@cu.edu.eg", "DualRolePass123!", "staff")
    staff_refresh_token = client.cookies.get("fnctn_refresh")
    assert staff_refresh_token

    me_staff = client.get("/api/auth/me")
    assert me_staff.status_code == 200
    assert me_staff.json()["user"]["activePortal"] == "staff"
    assert me_staff.json()["portal"] == "staff"

    # Allowed on staff endpoints
    assert client.get("/api/organizer/dashboard").status_code == 200

    # Blocked with structured 403 PORTAL_MISMATCH on athlete & teams endpoints
    for athlete_path in ("/api/athlete/profile", "/api/athlete/dashboard", "/api/teams"):
        blocked = client.get(athlete_path)
        assert blocked.status_code == 403, f"Expected 403 on {athlete_path}"
        body = blocked.json()
        assert body["code"] == "PORTAL_MISMATCH"
        assert body["activePortal"] == "staff"
        assert body["requiredPortal"] == "athlete"

    # Refreshing preserves active_portal == "staff" and never crosses portals
    ref = client.post("/api/auth/refresh", headers={"X-CSRF-Token": csrf_staff})
    assert ref.status_code == 200
    assert ref.json()["user"]["activePortal"] == "staff"
    rotated_staff_refresh = client.cookies.get("fnctn_refresh")
    assert rotated_staff_refresh and rotated_staff_refresh != staff_refresh_token
    still_blocked = client.get("/api/athlete/profile")
    assert still_blocked.status_code == 403
    assert still_blocked.json()["code"] == "PORTAL_MISMATCH"

    # 2. Same user logs into `athlete` portal on the same client (replaces & revokes prior staff refresh session)
    switch_res = client.post(
        "/api/auth/login",
        json={"email": "dual@cu.edu.eg", "password": "DualRolePass123!", "portal": "athlete"},
    )
    assert switch_res.status_code == 200
    assert switch_res.json()["user"]["activePortal"] == "athlete"
    assert switch_res.json()["portal"] == "athlete"

    # Previous staff refresh session must be revoked (replaying it returns 401)
    replay_old_staff = TestClient(app)
    replay_old_staff.cookies.set("fnctn_refresh", rotated_staff_refresh)
    replay_old_staff.cookies.set("fnctn_csrf", csrf_staff)
    assert replay_old_staff.post("/api/auth/refresh", headers={"X-CSRF-Token": csrf_staff}).status_code == 401

    # Now allowed on athlete endpoints and blocked with 403 PORTAL_MISMATCH on staff endpoints
    assert client.get("/api/athlete/profile").status_code == 200
    assert client.get("/api/athlete/dashboard").status_code == 200
    assert client.get("/api/teams").status_code == 200

    staff_blocked = client.get("/api/organizer/dashboard")
    assert staff_blocked.status_code == 403
    staff_body = staff_blocked.json()
    assert staff_body["code"] == "PORTAL_MISMATCH"
    assert staff_body["activePortal"] == "athlete"
    assert staff_body["requiredPortal"] == "staff"

    # 3. Dual ATHLETE + UNI_ADMIN isolation + staff ADMIN cross-portal governance
    uni_client, _ = _login_client("dual.uni@cu.edu.eg", "DualUniPass123!", "athlete")
    uni_mismatch = uni_client.get("/api/university/students")
    assert uni_mismatch.status_code == 403
    assert uni_mismatch.json()["code"] == "PORTAL_MISMATCH"
    assert uni_mismatch.json()["activePortal"] == "athlete"
    assert uni_mismatch.json()["requiredPortal"] == "university"

    # Switching to university portal grants university access and blocks athlete endpoints
    uni_switch = uni_client.post(
        "/api/auth/login",
        json={"email": "dual.uni@cu.edu.eg", "password": "DualUniPass123!", "portal": "university"},
    )
    assert uni_switch.status_code == 200
    assert uni_switch.json()["user"]["activePortal"] == "university"
    assert uni_client.get("/api/university/students").status_code == 200
    ath_from_uni = uni_client.get("/api/athlete/profile")
    assert ath_from_uni.status_code == 403
    assert ath_from_uni.json()["code"] == "PORTAL_MISMATCH"
    assert ath_from_uni.json()["activePortal"] == "university"
    assert ath_from_uni.json()["requiredPortal"] == "athlete"

    # ADMIN in `staff` portal is allowed on university & scout endpoints, but blocked on athlete endpoints
    admin_client, _ = _login_client("admin@fnctn.eg", "AdminPass123!", "staff")
    assert admin_client.get("/api/university/students").status_code == 200
    assert admin_client.get("/api/scout/athletes").status_code == 200
    admin_on_ath = admin_client.get("/api/athlete/profile")
    assert admin_on_ath.status_code == 403
    assert admin_on_ath.json()["code"] == "PORTAL_MISMATCH"
    assert admin_on_ath.json()["activePortal"] == "staff"
    assert admin_on_ath.json()["requiredPortal"] == "athlete"

