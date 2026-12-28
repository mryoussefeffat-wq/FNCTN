"""Pluggable Email service package."""

from Email.factory import (
    PROVIDER_REGISTRY,
    build_frontend_url,
    create_email_service,
    dispatch_email_safely,
    get_email_service,
    reset_email_service_cache,
)
from Email.interface import EmailService
from Email.providers.console import ConsoleEmailService
from Email.providers.smtp import SMTPEmailService

__all__ = [
    "ConsoleEmailService",
    "EmailService",
    "PROVIDER_REGISTRY",
    "SMTPEmailService",
    "build_frontend_url",
    "create_email_service",
    "dispatch_email_safely",
    "get_email_service",
    "reset_email_service_cache",
]
