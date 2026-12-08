"""Abstract repository interface for Public showcase data operations."""

from abc import ABC, abstractmethod
from typing import Any, Dict, List


class PublicRepositoryInterface(ABC):
    @abstractmethod
    def get_featured_tournaments(self) -> List[Dict[str, Any]]:
        """Fetch featured tournaments with their associated sponsors and fan services."""
        pass
