"""Abstract repository interface for Teams operations."""

from abc import ABC, abstractmethod
from typing import Any, Dict, List, Optional


class TeamRepositoryInterface(ABC):
    @abstractmethod
    def get_teams_hub(self, user_id: str) -> Dict[str, Any]:
        """Fetch all teams the user belongs to plus available open tournaments."""
        pass

    @abstractmethod
    def create_team(self, user_id: str, payload: Dict[str, Any]) -> Dict[str, Any]:
        """Create a new team record and add creator as Captain."""
        pass

    @abstractmethod
    def get_team_by_name(self, name: str) -> Optional[Dict[str, Any]]:
        """Fetch team by name (case-insensitive) for duplicate name validation."""
        pass

    @abstractmethod
    def join_team_by_code(self, user_id: str, code: str) -> Optional[Dict[str, Any]]:
        """Join a team via 6-character invitation code."""
        pass

    @abstractmethod
    def get_team_preview_by_code(self, code: str) -> Optional[Dict[str, Any]]:
        """Fetch basic team squad details by invite code for preview before joining."""
        pass

    @abstractmethod
    def leave_team(self, user_id: str, team_id: str) -> bool:
        """Mark user membership as former."""
        pass

    @abstractmethod
    def apply_to_tournament(
        self, tournament_id: str, team_id: str, captain_certified: bool
    ) -> Dict[str, Any]:
        """Submit team enrollment into a championship."""
        pass
