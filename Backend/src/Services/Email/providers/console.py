"""Console EmailService provider (default for local development & pytest).

Logs the full clickable frontend URL to stdout without making any network calls.
"""

import logging
from typing import Optional

from Email.interface import EmailService
from Email.templates import (
    render_email_verification_email,
    render_invitation_email,
    render_password_changed_notice_email,
    render_password_reset_email,
)

logger = logging.getLogger("fnctn.email.console")


class ConsoleEmailService(EmailService):
    """Development/test email provider that prints clickable links to stdout."""

    def _emit(self, category: str, to_email: str, subject: str, url: Optional[str], detail: str) -> None:
        lines = [
            f"\n[EMAIL:{category}] To: {to_email} | Subject: {subject}",
        ]
        if url:
            lines.append(f"[EMAIL:{category}] URL: {url}")
        if detail:
            lines.append(f"[EMAIL:{category}] {detail}")
        output = "\n".join(lines)
        print(output, flush=True)
        logger.info("[EMAIL:%s] to=%s subject=%s url=%s", category, to_email, subject, url or "-")

    def send_password_reset(
        self,
        to_email: str,
        reset_url: str,
        *,
        first_name: Optional[str] = None,
        expires_in_minutes: int = 60,
    ) -> None:
        rendered = render_password_reset_email(
            reset_url,
            first_name=first_name,
            expires_in_minutes=expires_in_minutes,
        )
        self._emit(
            "PASSWORD_RESET",
            to_email,
            rendered.subject,
            reset_url,
            f"Expires in {expires_in_minutes} minutes.",
        )

    def send_email_verification(
        self,
        to_email: str,
        verify_url: str,
        *,
        first_name: Optional[str] = None,
        expires_in_minutes: int = 60,
    ) -> None:
        rendered = render_email_verification_email(
            verify_url,
            first_name=first_name,
            expires_in_minutes=expires_in_minutes,
        )
        self._emit(
            "EMAIL_VERIFICATION",
            to_email,
            rendered.subject,
            verify_url,
            f"Expires in {expires_in_minutes} minutes.",
        )

    def send_invitation(
        self,
        to_email: str,
        invite_url: str,
        *,
        role: str,
        invited_by_email: Optional[str] = None,
        expires_in_hours: int = 72,
    ) -> None:
        rendered = render_invitation_email(
            invite_url,
            role=role,
            invited_by_email=invited_by_email,
            expires_in_hours=expires_in_hours,
        )
        self._emit(
            "INVITATION",
            to_email,
            rendered.subject,
            invite_url,
            f"Role: {role} | Expires in {expires_in_hours} hours.",
        )

    def send_password_changed_notice(
        self,
        to_email: str,
        *,
        first_name: Optional[str] = None,
        login_url: Optional[str] = None,
    ) -> None:
        rendered = render_password_changed_notice_email(
            first_name=first_name,
            login_url=login_url,
        )
        self._emit(
            "PASSWORD_CHANGED",
            to_email,
            rendered.subject,
            login_url,
            "Password changed confirmation sent.",
        )
