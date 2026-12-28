"""Environment-aware HttpOnly auth cookie helpers."""

from fastapi import Response
from config import (
    ACCESS_TOKEN_EXPIRE_MINUTES,
    COOKIE_DOMAIN,
    COOKIE_SAMESITE,
    COOKIE_SECURE,
    REFRESH_TOKEN_EXPIRE_DAYS,
)

ACCESS_COOKIE_NAME = "fnctn_access"
REFRESH_COOKIE_NAME = "fnctn_refresh"
CSRF_COOKIE_NAME = "fnctn_csrf"


def set_auth_cookies(
    response: Response,
    access_token: str,
    refresh_token: str,
    csrf_token: str,
) -> None:
    """Set HttpOnly access + refresh cookies and readable CSRF cookie."""
    common_kwargs = {
        "secure": COOKIE_SECURE,
        "samesite": COOKIE_SAMESITE,
    }
    if COOKIE_DOMAIN:
        common_kwargs["domain"] = COOKIE_DOMAIN

    response.set_cookie(
        key=ACCESS_COOKIE_NAME,
        value=access_token,
        httponly=True,
        path="/api",
        max_age=ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        **common_kwargs,
    )
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=refresh_token,
        httponly=True,
        path="/api/auth",
        max_age=REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60,
        **common_kwargs,
    )
    response.set_cookie(
        key=CSRF_COOKIE_NAME,
        value=csrf_token,
        httponly=False,
        path="/",
        max_age=REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60,
        **common_kwargs,
    )


def clear_auth_cookies(response: Response) -> None:
    """Clear all auth & CSRF cookies with matching paths and domain."""
    common_kwargs = {
        "secure": COOKIE_SECURE,
        "samesite": COOKIE_SAMESITE,
    }
    if COOKIE_DOMAIN:
        common_kwargs["domain"] = COOKIE_DOMAIN

    response.delete_cookie(key=ACCESS_COOKIE_NAME, path="/api", **common_kwargs)
    response.delete_cookie(key=REFRESH_COOKIE_NAME, path="/api/auth", **common_kwargs)
    response.delete_cookie(key=CSRF_COOKIE_NAME, path="/", **common_kwargs)
