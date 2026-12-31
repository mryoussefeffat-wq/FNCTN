"""Abstract repository interface for Public showcase data operations."""

from abc import ABC, abstractmethod
from typing import Any, Dict, List, Optional


class PublicRepositoryInterface(ABC):
    @abstractmethod
    def get_featured_tournaments(self) -> List[Dict[str, Any]]:
        """Fetch all published, non-deleted tournaments with sponsors, fan services, and universities."""
        pass

    @abstractmethod
    def get_published_tournament_by_id(self, tournament_id: str) -> Optional[Dict[str, Any]]:
        """Fetch a single published, non-deleted tournament by ID (returns None for drafts or deleted)."""
        pass

    @abstractmethod
    def get_published_tournament_schedule(self, tournament_id: str) -> Optional[Dict[str, Any]]:
        """Fetch public schedule, scores, and bracket rounds for a published tournament."""
        pass

    @abstractmethod
    def get_public_match_center(
        self,
        tournament_id: Optional[str] = None,
        status_filter: Optional[str] = None,
    ) -> Optional[Dict[str, Any]]:
        """Fetch public Match Center payload (all published tournaments or single tournament)."""
        pass

    @abstractmethod
    def subscribe_mailing_list(
        self, email: str, source: str = "operations_desk"
    ) -> Dict[str, Any]:
        """Idempotently subscribe (or reactivate) an email address in mailing_list_subscribers."""
        pass
