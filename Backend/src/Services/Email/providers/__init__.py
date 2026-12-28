"""Email provider implementations."""

from Email.providers.console import ConsoleEmailService
from Email.providers.smtp import SMTPEmailService

__all__ = ["ConsoleEmailService", "SMTPEmailService"]
