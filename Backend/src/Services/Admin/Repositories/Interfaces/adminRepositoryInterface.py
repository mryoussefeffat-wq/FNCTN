"""Abstract repository interface for Platform Admin operations."""

from abc import ABC, abstractmethod
from typing import Any, Dict, List, Optional


class AdminRepositoryInterface(ABC):
    @abstractmethod
    def get_platform_metrics(self) -> Dict[str, Any]:
        """Aggregate high-level platform performance metrics."""
        pass

    @abstractmethod
    def get_system_health(self) -> Dict[str, Any]:
        """Check system service health and latency telemetry."""
        pass

    @abstractmethod
    def get_recent_audit_logs(self, limit: int = 10) -> List[Dict[str, Any]]:
        """Retrieve latest platform audit log records."""
        pass

    @abstractmethod
    def get_users(
        self,
        page: int = 1,
        limit: int = 25,
        role: Optional[str] = None,
        status: Optional[str] = None,
        search: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Fetch paginated users with optional role, status, and text search filtering."""
        pass

    @abstractmethod
    def update_user_role(self, user_id: str, role: str, actor_email: str) -> bool:
        """Update user role and append audit trail."""
        pass

    @abstractmethod
    def update_user_status(
        self, user_id: str, status: str, reason: Optional[str], actor_email: str
    ) -> bool:
        """Update account status (active/suspended) and record disciplinary reason."""
        pass
