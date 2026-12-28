"""Pluggable EmailService interface.

Swap providers via `EMAIL_PROVIDER` in `.env` (e.g. `console`, `smtp`, or future
`brevo` / `resend` / `ses` provider classes implementing this ABC).
"""

from abc import ABC, abstractmethod
from typing import Optional


class EmailService(ABC):
    """Abstract contract for transactional authentication emails."""

    @abstractmethod
    def send_password_reset(
        self,
        to_email: str,
        reset_url: str,
        *,
        first_name: Optional[str] = None,
        expires_in_minutes: int = 60,
    ) -> None:
        """Send a one-time password reset link to the user."""

    @abstractmethod
    def send_email_verification(
        self,
        to_email: str,
        verify_url: str,
        *,
        first_name: Optional[str] = None,
        expires_in_minutes: int = 60,
    ) -> None:
        """Send an email verification link after account registration."""

    @abstractmethod
    def send_invitation(
        self,
        to_email: str,
        invite_url: str,
        *,
        role: str,
        invited_by_email: Optional[str] = None,
        expires_in_hours: int = 72,
    ) -> None:
        """Send an invite-only onboarding link for non-athlete roles."""

    @abstractmethod
    def send_password_changed_notice(
        self,
        to_email: str,
        *,
        first_name: Optional[str] = None,
        login_url: Optional[str] = None,
    ) -> None:
        """Send a security notification confirming the user's password was changed."""
