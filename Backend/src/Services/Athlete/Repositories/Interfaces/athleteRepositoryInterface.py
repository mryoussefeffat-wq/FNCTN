"""Abstract repository interface for Athlete data operations."""

from abc import ABC, abstractmethod
from typing import Any, Dict, Optional


class AthleteRepositoryInterface(ABC):
    @abstractmethod
    def get_dashboard_data(self, user_id: str) -> Dict[str, Any]:
        """Fetch athlete summary, upcoming matches, active team, and priority alerts."""
        pass

    @abstractmethod
    def get_profile_data(self, user_id: str) -> Optional[Dict[str, Any]]:
        """Fetch complete athlete profile details and verification status."""
        pass

    @abstractmethod
    def update_profile_data(self, user_id: str, updates: Dict[str, Any]) -> Dict[str, Any]:
        """Update biometric and academic fields in athlete_profiles."""
        pass

    @abstractmethod
    def record_document_upload(
        self, user_id: str, document_type: str, file_url: str
    ) -> Dict[str, Any]:
        """Save uploaded ID document URL and update verification status to under_review."""
        pass

    @abstractmethod
    def upload_document_to_storage(
        self,
        user_id: str,
        document_type: str,
        file_bytes: bytes,
        filename: str,
        content_type: str,
    ) -> Dict[str, Any]:
        """Upload file directly to Supabase athlete-documents bucket, record clean path in users table, and return signed URL."""
        pass
