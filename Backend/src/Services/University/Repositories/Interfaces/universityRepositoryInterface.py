"""Abstract repository interface for University Registrar operations."""

from abc import ABC, abstractmethod
from typing import Any, Dict, Optional


class UniversityRepositoryInterface(ABC):
    @abstractmethod
    def get_student_queue(self, university_id: Optional[str]) -> Dict[str, Any]:
        """Fetch unverified student cards pending university registrar verification."""
        pass

    @abstractmethod
    def update_student_clearance(
        self, student_id: str, status: str, rejection_reason: Optional[str]
    ) -> bool:
        """Approve or reject student enrollment clearance."""
        pass

    @abstractmethod
    def get_university_teams(self, university_id: Optional[str]) -> Dict[str, Any]:
        """Fetch delegation endorsement requests from campus teams."""
        pass

    @abstractmethod
    def update_team_clearance(
        self, team_id: str, status: str, permit_code: Optional[str], rejection_reason: Optional[str]
    ) -> bool:
        """Issue university permit code or reject team delegation."""
        pass

    @abstractmethod
    def get_universities_list(self) -> Dict[str, Any]:
        """Fetch list of all Egyptian universities."""
        pass

    @abstractmethod
    def submit_university_onboarding(
        self, user_id: str, payload: Dict[str, Any]
    ) -> Dict[str, Any]:
        """Record university admin onboarding information and complete status."""
        pass

