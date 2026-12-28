"""Concrete Supabase (PostgREST) implementation of AuthRepositoryInterface.

Zero silent fallbacks to in-memory mock users: database failures surface cleanly
as HTTP 503 / RuntimeError instead of fabricating identities.
"""

from datetime import date, datetime, timezone
import logging
import uuid
from typing import Any, Dict, Optional

from fastapi import HTTPException, status
from supabase import Client, create_client

from Authentication.Repositories.Interfaces.authInterface import AuthRepositoryInterface
from Authentication.Security.audit import write_audit_log

logger = logging.getLogger("fnctn.auth.repo")

SAFE_USER_COLUMNS = (
    "id, email, first_name, last_name, full_name, roles, university_id, "
    "is_active, token_version, email_verified_at, is_onboarding_complete, "
    "verification_status, deleted_at"
)
LOGIN_USER_COLUMNS = f"{SAFE_USER_COLUMNS}, password_hash"


def is_valid_uuid(val: Any) -> bool:
    if not val:
        return False
    try:
        uuid.UUID(str(val))
        return True
    except (ValueError, TypeError, AttributeError):
        return False


class SupaBaseAuthRepository(AuthRepositoryInterface):
    def __init__(self, supabase_url: str, supabase_key: str):
        self.client: Client = create_client(supabase_url, supabase_key)

    def _raise_db_unavailable(self, action: str, exc: Exception) -> None:
        logger.error("Database failure during %s: %s", action, exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication service is temporarily unavailable.",
        )

    def get_user_by_email(
        self, email: str, include_password: bool = False
    ) -> Optional[Dict[str, Any]]:
        clean_email = email.strip().lower()
        cols = LOGIN_USER_COLUMNS if include_password else SAFE_USER_COLUMNS
        try:
            res = (
                self.client.table("users")
                .select(cols)
                .eq("email", clean_email)
                .is_("deleted_at", "null")
                .limit(1)
                .execute()
            )
            if res.data:
                return res.data[0]
            # Fallback case-insensitive lookup for any legacy un-normalized rows
            res_ilike = (
                self.client.table("users")
                .select(cols)
                .ilike("email", clean_email)
                .is_("deleted_at", "null")
                .limit(1)
                .execute()
            )
            return res_ilike.data[0] if res_ilike.data else None
        except Exception as exc:
            self._raise_db_unavailable("get_user_by_email", exc)

    def get_user_by_id(
        self, user_id: str, include_password: bool = False
    ) -> Optional[Dict[str, Any]]:
        if not is_valid_uuid(user_id):
            return None
        cols = LOGIN_USER_COLUMNS if include_password else SAFE_USER_COLUMNS
        try:
            res = (
                self.client.table("users")
                .select(cols)
                .eq("id", str(user_id))
                .is_("deleted_at", "null")
                .limit(1)
                .execute()
            )
            return res.data[0] if res.data else None
        except Exception as exc:
            self._raise_db_unavailable("get_user_by_id", exc)

    def rpc_register_athlete(
        self,
        email: str,
        password_hash: str,
        first_name: str,
        last_name: str,
        verify_token_hash: str,
        verify_expires_at: datetime,
    ) -> Dict[str, Any]:
        try:
            res = self.client.rpc(
                "rpc_register_athlete",
                {
                    "p_email": email.strip().lower(),
                    "p_password_hash": password_hash,
                    "p_first_name": first_name.strip(),
                    "p_last_name": last_name.strip(),
                    "p_verify_token_hash": verify_token_hash,
                    "p_verify_expires_at": verify_expires_at.isoformat(),
                },
            ).execute()
            if isinstance(res.data, dict):
                return res.data
            if isinstance(res.data, list) and res.data:
                return res.data[0]
            raise RuntimeError("Unexpected empty RPC result from rpc_register_athlete")
        except HTTPException:
            raise
        except Exception as exc:
            self._raise_db_unavailable("rpc_register_athlete", exc)

    def complete_athlete_onboarding(
        self, user_id: str, profile_data: Dict[str, Any]
    ) -> Dict[str, Any]:
        if not is_valid_uuid(user_id):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid user ID")

        uni_name = (profile_data.get("university") or "").strip()
        uni_id: Optional[str] = None
        try:
            if uni_name:
                uni_res = (
                    self.client.table("universities")
                    .select("id")
                    .ilike("name", uni_name)
                    .limit(1)
                    .execute()
                )
                if uni_res.data:
                    uni_id = str(uni_res.data[0]["id"])
                else:
                    ins = (
                        self.client.table("universities")
                        .insert({"name": uni_name})
                        .execute()
                    )
                    if ins.data:
                        uni_id = str(ins.data[0]["id"])

            user_updates: Dict[str, Any] = {
                "first_name": profile_data["firstName"].strip(),
                "last_name": profile_data["lastName"].strip(),
                "phone": profile_data["phoneNumber"].strip(),
                "is_onboarding_complete": True,
            }
            if uni_id:
                user_updates["university_id"] = uni_id

            u_res = (
                self.client.table("users")
                .update(user_updates)
                .eq("id", str(user_id))
                .is_("deleted_at", "null")
                .execute()
            )
            if not u_res.data:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

            age = int(profile_data.get("age") or 20)
            today = date.today()
            approx_dob = date(today.year - age, 1, 1).isoformat()

            profile_row: Dict[str, Any] = {
                "user_id": str(user_id),
                "gender": profile_data.get("gender", "Male"),
                "date_of_birth": approx_dob,
                "sports": profile_data.get("sports") or ["Football"],
                "bio": profile_data.get("bio") or "",
            }
            self.client.table("athlete_profiles").upsert(profile_row).execute()

            refreshed = self.get_user_by_id(user_id)
            if not refreshed:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
            return refreshed
        except HTTPException:
            raise
        except Exception as exc:
            self._raise_db_unavailable("complete_athlete_onboarding", exc)

    def create_session(
        self,
        user_id: str,
        token_hash: str,
        expires_at: datetime,
        user_agent: Optional[str] = None,
        ip_address: Optional[str] = None,
        active_portal: str = "athlete",
    ) -> Dict[str, Any]:
        clean_portal = str(active_portal or "athlete").strip().lower()
        if clean_portal not in ("athlete", "staff", "university", "scout"):
            clean_portal = "athlete"
        record: Dict[str, Any] = {
            "user_id": str(user_id),
            "token_hash": token_hash,
            "token_family_id": str(uuid.uuid4()),
            "active_portal": clean_portal,
            "user_agent": (user_agent or "")[:512] or None,
            "expires_at": expires_at.isoformat(),
            "last_used_at": datetime.now(timezone.utc).isoformat(),
        }
        if ip_address and ip_address != "unknown":
            record["ip_address"] = ip_address
        try:
            res = self.client.table("user_sessions").insert(record).execute()
            if not res.data:
                raise RuntimeError("Failed to insert user_sessions row")
            return res.data[0]
        except Exception as exc:
            self._raise_db_unavailable("create_session", exc)

    def rpc_rotate_refresh_session(
        self,
        token_hash: str,
        new_token_hash: str,
        new_expires_at: datetime,
        user_agent: Optional[str] = None,
        ip_address: Optional[str] = None,
    ) -> Dict[str, Any]:
        try:
            res = self.client.rpc(
                "rpc_rotate_refresh_session",
                {
                    "p_token_hash": token_hash,
                    "p_new_token_hash": new_token_hash,
                    "p_new_expires_at": new_expires_at.isoformat(),
                    "p_user_agent": (user_agent or "")[:512] or None,
                    "p_ip_address": ip_address if ip_address and ip_address != "unknown" else None,
                },
            ).execute()
            if isinstance(res.data, dict):
                return res.data
            if isinstance(res.data, list) and res.data:
                return res.data[0]
            raise RuntimeError("Unexpected empty RPC result from rpc_rotate_refresh_session")
        except HTTPException:
            raise
        except Exception as exc:
            self._raise_db_unavailable("rpc_rotate_refresh_session", exc)

    def revoke_session_by_token_hash(self, token_hash: str) -> bool:
        try:
            res = (
                self.client.table("user_sessions")
                .update({"revoked_at": datetime.now(timezone.utc).isoformat()})
                .eq("token_hash", token_hash)
                .is_("revoked_at", "null")
                .execute()
            )
            return bool(res.data)
        except Exception as exc:
            self._raise_db_unavailable("revoke_session_by_token_hash", exc)

    def revoke_all_sessions_and_bump_token_version(self, user_id: str) -> int:
        if not is_valid_uuid(user_id):
            return 0
        try:
            user = self.get_user_by_id(user_id)
            if not user:
                return 0
            new_ver = int(user.get("token_version") or 1) + 1
            self.client.table("users").update({"token_version": new_ver}).eq("id", str(user_id)).execute()
            self.client.table("user_sessions").update(
                {"revoked_at": datetime.now(timezone.utc).isoformat()}
            ).eq("user_id", str(user_id)).is_("revoked_at", "null").execute()
            return new_ver
        except HTTPException:
            raise
        except Exception as exc:
            self._raise_db_unavailable("revoke_all_sessions_and_bump_token_version", exc)

    def invalidate_unused_action_tokens(
        self,
        user_id: str,
        purpose: str,
    ) -> int:
        if not is_valid_uuid(user_id):
            return 0
        try:
            res = (
                self.client.table("auth_action_tokens")
                .update({"consumed_at": datetime.now(timezone.utc).isoformat()})
                .eq("user_id", str(user_id))
                .eq("purpose", purpose)
                .is_("consumed_at", "null")
                .execute()
            )
            return len(res.data) if res.data else 0
        except Exception as exc:
            self._raise_db_unavailable("invalidate_unused_action_tokens", exc)

    def create_action_token(
        self,
        user_id: str,
        purpose: str,
        token_hash: str,
        expires_at: datetime,
    ) -> Dict[str, Any]:
        try:
            res = (
                self.client.table("auth_action_tokens")
                .insert({
                    "user_id": str(user_id),
                    "purpose": purpose,
                    "token_hash": token_hash,
                    "expires_at": expires_at.isoformat(),
                })
                .execute()
            )
            if not res.data:
                raise RuntimeError("Failed to insert auth_action_tokens row")
            return res.data[0]
        except Exception as exc:
            self._raise_db_unavailable("create_action_token", exc)

    def rpc_consume_action_token(
        self,
        token_hash: str,
        purpose: str,
        new_password_hash: Optional[str] = None,
    ) -> Dict[str, Any]:
        try:
            res = self.client.rpc(
                "rpc_consume_action_token",
                {
                    "p_token_hash": token_hash,
                    "p_purpose": purpose,
                    "p_new_password_hash": new_password_hash,
                },
            ).execute()
            if isinstance(res.data, dict):
                return res.data
            if isinstance(res.data, list) and res.data:
                return res.data[0]
            raise RuntimeError("Unexpected empty RPC result from rpc_consume_action_token")
        except HTTPException:
            raise
        except Exception as exc:
            self._raise_db_unavailable("rpc_consume_action_token", exc)

    def create_invitation(
        self,
        email: str,
        role: str,
        university_id: Optional[str],
        token_hash: str,
        invited_by: str,
        expires_at: datetime,
    ) -> Dict[str, Any]:
        clean_email = email.strip().lower()
        try:
            # Revoke any older pending invitation for the same (email, role) before issuing fresh invite
            self.client.table("user_invitations").update(
                {"revoked_at": datetime.now(timezone.utc).isoformat()}
            ).eq("email", clean_email).eq("role", role).is_("accepted_at", "null").is_(
                "revoked_at", "null"
            ).execute()

            record: Dict[str, Any] = {
                "email": clean_email,
                "role": role,
                "university_id": university_id,
                "token_hash": token_hash,
                "invited_by": str(invited_by),
                "expires_at": expires_at.isoformat(),
            }
            res = self.client.table("user_invitations").insert(record).execute()
            if not res.data:
                raise RuntimeError("Failed to insert user_invitations row")
            return res.data[0]
        except Exception as exc:
            self._raise_db_unavailable("create_invitation", exc)

    def get_invitation_by_token_hash(self, token_hash: str) -> Optional[Dict[str, Any]]:
        try:
            res = (
                self.client.table("user_invitations")
                .select("id, email, role, university_id, invited_by, expires_at, accepted_at, revoked_at, created_at")
                .eq("token_hash", token_hash)
                .limit(1)
                .execute()
            )
            return res.data[0] if res.data else None
        except Exception as exc:
            self._raise_db_unavailable("get_invitation_by_token_hash", exc)

    def rpc_accept_invitation(
        self,
        token_hash: str,
        password_hash: Optional[str] = None,
        first_name: Optional[str] = None,
        last_name: Optional[str] = None,
    ) -> Dict[str, Any]:
        try:
            res = self.client.rpc(
                "rpc_accept_invitation",
                {
                    "p_token_hash": token_hash,
                    "p_password_hash": password_hash,
                    "p_first_name": first_name,
                    "p_last_name": last_name,
                },
            ).execute()
            if isinstance(res.data, dict):
                return res.data
            if isinstance(res.data, list) and res.data:
                return res.data[0]
            raise RuntimeError("Unexpected empty RPC result from rpc_accept_invitation")
        except HTTPException:
            raise
        except Exception as exc:
            self._raise_db_unavailable("rpc_accept_invitation", exc)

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
        write_audit_log(
            self.client,
            event_type=event_type,
            description=description,
            actor_user_id=actor_user_id,
            actor_email=actor_email,
            entity_type=entity_type,
            entity_id=entity_id,
            metadata=metadata,
        )
