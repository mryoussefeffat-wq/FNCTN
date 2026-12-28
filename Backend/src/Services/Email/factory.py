"""EmailService factory, provider registry, and URL builder.

To add a new provider (e.g. Brevo, Resend, Amazon SES):
1. Create a class implementing `EmailService` under `Services/Email/providers/`.
2. Register a builder function in `PROVIDER_REGISTRY` below.
3. Set `EMAIL_PROVIDER=<provider_name>` in `.env`.
"""

import logging
from typing import Any, Callable, Dict, Optional
from urllib.parse import urlencode

import config
from Email.interface import EmailService
from Email.providers.console import ConsoleEmailService
from Email.providers.smtp import SMTPEmailService

logger = logging.getLogger("fnctn.email")

ProviderBuilder = Callable[[], EmailService]


def _build_console_provider() -> EmailService:
    return ConsoleEmailService()


def _build_smtp_provider() -> EmailService:
    return SMTPEmailService(
        host=config.SMTP_HOST,
        port=config.SMTP_PORT,
        use_tls=config.SMTP_USE_TLS,
        username=config.SMTP_USERNAME,
        password=config.SMTP_PASSWORD,
        from_name=config.EMAIL_FROM_NAME,
        from_address=config.EMAIL_FROM_ADDRESS,
        timeout=config.SMTP_TIMEOUT_SECONDS,
    )


PROVIDER_REGISTRY: Dict[str, ProviderBuilder] = {
    "console": _build_console_provider,
    "smtp": _build_smtp_provider,
}

_email_service_instance: Optional[EmailService] = None


def create_email_service(provider_name: Optional[str] = None) -> EmailService:
    """Instantiate an EmailService for the requested (or configured) EMAIL_PROVIDER."""
    selected = (provider_name or config.EMAIL_PROVIDER or "console").strip().lower()
    builder = PROVIDER_REGISTRY.get(selected)
    if builder is None:
        supported = ", ".join(sorted(PROVIDER_REGISTRY.keys()))
        raise ValueError(
            f"Unsupported EMAIL_PROVIDER='{selected}'. Supported providers: {supported}"
        )
    return builder()


def get_email_service() -> EmailService:
    """FastAPI dependency returning a cached EmailService instance."""
    global _email_service_instance
    if _email_service_instance is None:
        _email_service_instance = create_email_service()
    return _email_service_instance


def reset_email_service_cache() -> None:
    """Clear the cached EmailService singleton (useful in tests)."""
    global _email_service_instance
    _email_service_instance = None


def build_frontend_url(path: str, params: Optional[Dict[str, str]] = None) -> str:
    """Construct a full clickable frontend URL from FRONTEND_URL, path, and query params."""
    base = config.FRONTEND_URL.rstrip("/")
    clean_path = "/" + path.lstrip("/")
    if not params:
        return f"{base}{clean_path}"
    query = urlencode(params)
    return f"{base}{clean_path}?{query}"


def dispatch_email_safely(fn: Callable[..., Any], *args: Any, **kwargs: Any) -> None:
    """BackgroundTask wrapper that logs delivery failures without crashing the worker."""
    try:
        fn(*args, **kwargs)
    except Exception:
        logger.exception("Background email delivery failed in %s", getattr(fn, "__name__", repr(fn)))
