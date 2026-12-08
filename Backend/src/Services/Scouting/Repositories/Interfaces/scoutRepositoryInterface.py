"""Abstract repository interface for Scouting operations."""

from abc import ABC, abstractmethod
from typing import Any, Dict, Optional


class ScoutRepositoryInterface(ABC):
    @abstractmethod
    def search_athletes(
        self,
        scout_id: str,
        sport: Optional[str] = None,
        university: Optional[str] = None,
        position: Optional[str] = None,
        min_goals: Optional[int] = None,
        search: Optional[str] = None,
        page: int = 1,
        limit: int = 20,
    ) -> Dict[str, Any]:
        """Search and filter athlete directory with pagination."""
        pass

    @abstractmethod
    def toggle_bookmark(
        self, scout_id: str, athlete_id: str, notes: Optional[str]
    ) -> Dict[str, Any]:
        """Bookmark or unbookmark an athlete for a scout."""
        pass
