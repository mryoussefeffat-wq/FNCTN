"""Standard SMTP EmailService provider (Gmail STARTTLS port 587 compatible).

Sends multipart plain-text + HTML emails using Python's stdlib `smtplib` and
`email.message.EmailMessage`.
"""

from email.message import EmailMessage
from email.utils import formataddr
import logging
import smtplib
import ssl
from typing import Optional

from Email.interface import EmailService
from Email.templates import (
    RenderedEmail,
    render_email_verification_email,
    render_invitation_email,
    render_password_changed_notice_email,
    render_password_reset_email,
)

logger = logging.getLogger("fnctn.email.smtp")


class SMTPEmailService(EmailService):
    """SMTP email delivery supporting STARTTLS (port 587) and implicit SSL (port 465)."""

    def __init__(
        self,
        *,
        host: str,
        port: int = 587,
        use_tls: bool = True,
        username: str = "",
        password: str = "",
        from_name: str = "FNCTN",
        from_address: str = "no-reply@fnctn.eg",
        timeout: int = 15,
    ) -> None:
        if not host:
            raise ValueError("SMTP_HOST is required when EMAIL_PROVIDER=smtp")
        if not from_address:
            raise ValueError("EMAIL_FROM_ADDRESS is required when EMAIL_PROVIDER=smtp")

        self.host = host
        self.port = int(port)
        self.use_tls = bool(use_tls)
        self.username = username
        self.password = password
        self.from_name = from_name
        self.from_address = from_address
        self.timeout = int(timeout)

    def _build_message(self, to_email: str, rendered: RenderedEmail) -> EmailMessage:
        msg = EmailMessage()
        msg["Subject"] = rendered.subject
        msg["From"] = formataddr((self.from_name, self.from_address)) if self.from_name else self.from_address
        msg["To"] = to_email
        msg.set_content(rendered.text_body, subtype="plain", charset="utf-8")
        msg.add_alternative(rendered.html_body, subtype="html", charset="utf-8")
        return msg

    def _deliver(self, to_email: str, rendered: RenderedEmail) -> None:
        msg = self._build_message(to_email, rendered)
        tls_context = ssl.create_default_context()

        # Port 465 uses implicit SSL; port 587 (Gmail/standard) uses STARTTLS
        if self.port == 465 and self.use_tls:
            with smtplib.SMTP_SSL(
                self.host, self.port, timeout=self.timeout, context=tls_context
            ) as server:
                if self.username and self.password:
                    server.login(self.username, self.password)
                server.send_message(msg)
        else:
            with smtplib.SMTP(self.host, self.port, timeout=self.timeout) as server:
                server.ehlo()
                if self.use_tls:
                    server.starttls(context=tls_context)
                    server.ehlo()
                if self.username and self.password:
                    server.login(self.username, self.password)
                server.send_message(msg)

        logger.info("SMTP email delivered to=%s subject=%s", to_email, rendered.subject)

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
        self._deliver(to_email, rendered)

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
        self._deliver(to_email, rendered)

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
        self._deliver(to_email, rendered)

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
        self._deliver(to_email, rendered)
