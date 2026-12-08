"""Authentication repository interface definitions."""

from typing import Protocol, Optional, Dict, Any


class AuthRepositoryInterface(Protocol):
    def get_user_by_email(self, email: str) -> Optional[Dict[str, Any]]:
        ...

    def get_user_by_id(self, user_id: str) -> Optional[Dict[str, Any]]:
        ...

    def create_user(self, user: Dict[str, Any]) -> Dict[str, Any]:
        ...

    def update_user(self, user_id: str, updates: Dict[str, Any]) -> Dict[str, Any]:
        ...

    def create_or_update_athlete_profile(
        self, user_id: str, profile_data: Dict[str, Any]
    ) -> Dict[str, Any]:
        ...
