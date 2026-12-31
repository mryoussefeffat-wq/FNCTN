"""CSRF protection middleware for cookie-authenticated state-changing requests.

Supports both:
- Same-root-domain deployments (double-submit `X-CSRF-Token` matching `fnctn_csrf` cookie).
- Cross-origin previews where `document.cookie` cannot read the API cookie:
  the frontend receives `csrfToken` in `/api/auth/login` and `/api/auth/me` JSON responses
  and sends it back in `X-CSRF-Token` (alongside `X-Requested-With: XMLHttpRequest`), while
  this middleware also validates `Origin` against `ALLOWED_ORIGINS`.
"""

import hmac
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse

from config import ALLOWED_ORIGINS
from Authentication.Security.cookies import (
    ACCESS_COOKIE_NAME,
    CSRF_COOKIE_NAME,
    REFRESH_COOKIE_NAME,
)

STATE_CHANGING_METHODS = {"POST", "PUT", "PATCH", "DELETE"}

# Public pre-auth / unauthenticated entrypoints that do not rely on an existing session cookie
CSRF_EXEMPT_PATHS = {
    "/api/auth/login",
    "/api/auth/register",
    "/api/auth/forgot-password",
    "/api/auth/reset-password",
    "/api/auth/verify-email",
    "/api/auth/invitations/accept",
    "/api/public/mailing-list/subscribe",
}


class CSRFMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        if request.method.upper() not in STATE_CHANGING_METHODS:
            return await call_next(request)

        path = request.url.path.rstrip("/")
        if path in CSRF_EXEMPT_PATHS:
            return await call_next(request)

        has_auth_cookie = bool(
            request.cookies.get(ACCESS_COOKIE_NAME)
            or request.cookies.get(REFRESH_COOKIE_NAME)
        )
        if not has_auth_cookie:
            # Unauthenticated requests will be rejected by auth guards (401)
            return await call_next(request)

        # 1. Validate Origin header when present (blocks cross-origin browser CSRF)
        origin = request.headers.get("origin")
        if origin:
            normalized_origin = origin.strip().rstrip("/")
            if normalized_origin not in ALLOWED_ORIGINS:
                return JSONResponse(
                    status_code=403,
                    content={"detail": "CSRF validation failed: untrusted request origin."},
                )

        # 2. For /api/auth/refresh, require either valid double-submit CSRF token OR
        #    X-Requested-With: XMLHttpRequest (safe against HTML form CSRF even if CSRF cookie expired)
        csrf_cookie = request.cookies.get(CSRF_COOKIE_NAME)
        csrf_header = (request.headers.get("x-csrf-token") or "").strip()

        if path == "/api/auth/refresh":
            if csrf_cookie and csrf_header and hmac.compare_digest(csrf_cookie, csrf_header):
                return await call_next(request)
            if request.headers.get("x-requested-with") == "XMLHttpRequest":
                return await call_next(request)
            return JSONResponse(
                status_code=403,
                content={"detail": "CSRF validation failed on session refresh."},
            )

        # 3. All other cookie-authenticated mutations require matching CSRF cookie & header
        if not csrf_cookie or not csrf_header or not hmac.compare_digest(csrf_cookie, csrf_header):
            return JSONResponse(
                status_code=403,
                content={"detail": "CSRF token missing or invalid."},
            )

        return await call_next(request)
