"""Authentication repository interface definitions."""

from datetime import datetime
from typing import Any, Dict, Optional, Protocol


class AuthRepositoryInterface(Protocol):
    def get_user_by_email(self, email: str, include_password: bool = False) -> Optional[Dict[str, Any]]:
        ...

    def get_user_by_id(self, user_id: str, include_password: bool = False) -> Optional[Dict[str, Any]]:
        ...

    def rpc_register_athlete(
        self,
        email: str,
        password_hash: str,
        first_name: str,
        last_name: str,
        verify_token_hash: str,
        verify_expires_at: datetime,
    ) -> Dict[str, Any]:
        ...

    def complete_athlete_onboarding(
        self, user_id: str, profile_data: Dict[str, Any]
    ) -> Dict[str, Any]:
        ...

    def create_session(
        self,
        user_id: str,
        token_hash: str,
        expires_at: datetime,
        user_agent: Optional[str] = None,
        ip_address: Optional[str] = None,
        active_portal: str = "athlete",
    ) -> Dict[str, Any]:
        ...

    def rpc_rotate_refresh_session(
        self,
        token_hash: str,
        new_token_hash: str,
        new_expires_at: datetime,
        user_agent: Optional[str] = None,
        ip_address: Optional[str] = None,
    ) -> Dict[str, Any]:
        ...

    def revoke_session_by_token_hash(self, token_hash: str) -> bool:
        ...

    def revoke_all_sessions_and_bump_token_version(self, user_id: str) -> int:
        ...

    def invalidate_unused_action_tokens(
        self,
        user_id: str,
        purpose: str,
    ) -> int:
        ...

    def create_action_token(
        self,
        user_id: str,
        purpose: str,
        token_hash: str,
        expires_at: datetime,
    ) -> Dict[str, Any]:
        ...

    def rpc_consume_action_token(
        self,
        token_hash: str,
        purpose: str,
        new_password_hash: Optional[str] = None,
    ) -> Dict[str, Any]:
        ...

    def create_invitation(
        self,
        email: str,
        role: str,
        university_id: Optional[str],
        token_hash: str,
        invited_by: str,
        expires_at: datetime,
    ) -> Dict[str, Any]:
        ...

    def get_invitation_by_token_hash(self, token_hash: str) -> Optional[Dict[str, Any]]:
        ...

    def rpc_accept_invitation(
        self,
        token_hash: str,
        password_hash: Optional[str] = None,
        first_name: Optional[str] = None,
        last_name: Optional[str] = None,
    ) -> Dict[str, Any]:
        ...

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
        ...
