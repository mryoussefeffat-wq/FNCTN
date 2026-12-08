"""Abstract repository interface for Tournament Organizer & Match Day operations."""

from abc import ABC, abstractmethod
from typing import Any, Dict, List, Optional


class OrganizerRepositoryInterface(ABC):
    @abstractmethod
    def get_dashboard(self, organizer_id: str) -> Dict[str, Any]:
        """Fetch tournaments owned by the organizer with enrolled and financial counts."""
        pass

    @abstractmethod
    def create_tournament(self, organizer_id: str, payload: Dict[str, Any]) -> Dict[str, Any]:
        """Insert new tournament and initial configuration."""
        pass

    @abstractmethod
    def get_tournament_setup(self, tournament_id: str) -> Dict[str, Any]:
        """Fetch rules, sponsors, and fan amenities for a tournament."""
        pass

    @abstractmethod
    def update_tournament_setup(
        self, tournament_id: str, updates: Dict[str, Any]
    ) -> Dict[str, Any]:
        """Update tournament rules, sponsors, and fan amenities."""
        pass

    @abstractmethod
    def get_verification_desk(self, tournament_id: str) -> Dict[str, Any]:
        """Fetch pending fee payment receipts and athlete ID cards for verification."""
        pass

    @abstractmethod
    def review_payment(
        self, payment_id: str, status: str, rejection_reason: Optional[str]
    ) -> bool:
        """Approve or reject team entry fee payment."""
        pass

    @abstractmethod
    def review_player_card(
        self, review_id: str, status: str, rejection_reason: Optional[str]
    ) -> bool:
        """Approve or reject athlete document clearance for tournament."""
        pass

    # Match Day Operations
    @abstractmethod
    def get_live_match(self, match_id: str) -> Dict[str, Any]:
        """Fetch real-time controller state including rosters, stopwatch clock, and events."""
        pass

    @abstractmethod
    def update_roll_call(self, match_id: str, player_id: str, status: str) -> bool:
        """Update pitch roll call check-in status."""
        pass

    @abstractmethod
    def log_match_event(self, match_id: str, event_data: Dict[str, Any]) -> Dict[str, Any]:
        """Record goal, card, or substitution and recalculate score."""
        pass

    @abstractmethod
    def update_match_clock(self, match_id: str, clock_data: Dict[str, Any]) -> bool:
        """Modify stopwatch running state, base seconds, or period."""
        pass

    @abstractmethod
    def end_match(self, match_id: str, winner_team_id: Optional[str]) -> bool:
        """Conclude match and advance winner."""
        pass
