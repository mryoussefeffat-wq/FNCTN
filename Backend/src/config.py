"""Centralized configuration loader for environment variables.

Other modules should import values from here (e.g. `from config import PORT`).
"""

from dotenv import load_dotenv
from pathlib import Path
import os


# Look for a .env file in the backend folder (one level above src)
BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent
ENV_PATH = PROJECT_ROOT / ".env"

if ENV_PATH.exists():
    load_dotenv(dotenv_path=ENV_PATH)
else:
    load_dotenv()


PORT = int(os.getenv("PORT", 8000))
ENVIRONMENT = os.getenv("ENVIRONMENT", "development").strip().lower()
IS_PRODUCTION = ENVIRONMENT in ("production", "prod")

_raw_origins = os.getenv(
    "ALLOWED_ORIGINS",
    "http://localhost:8443,http://127.0.0.1:8443,http://localhost:5173,http://127.0.0.1:5173",
)
ALLOWED_ORIGINS = [o.strip().rstrip("/") for o in _raw_origins.split(",") if o.strip()]
FRONTEND_URL = (
    os.getenv("FRONTEND_URL") or (ALLOWED_ORIGINS[0] if ALLOWED_ORIGINS else "http://localhost:5173")
).strip().rstrip("/")

# ============================================================================
# Email Service Configuration (pluggable via EMAIL_PROVIDER)
# ============================================================================
EMAIL_PROVIDER = os.getenv("EMAIL_PROVIDER", "console").strip().lower()
EMAIL_FROM_NAME = os.getenv("EMAIL_FROM_NAME", "FNCTN").strip()
EMAIL_FROM_ADDRESS = os.getenv("EMAIL_FROM_ADDRESS", "no-reply@fnctn.eg").strip()

SMTP_HOST = os.getenv("SMTP_HOST", "").strip()
SMTP_PORT = int(os.getenv("SMTP_PORT", 587))
SMTP_USE_TLS = os.getenv("SMTP_USE_TLS", "true").strip().lower() in ("1", "true", "yes")
SMTP_USERNAME = os.getenv("SMTP_USERNAME", "").strip()
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")
SMTP_TIMEOUT_SECONDS = int(os.getenv("SMTP_TIMEOUT_SECONDS", 15))

DATABASE_URL = os.getenv("DATABASE_URL")
SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY")
SUPABASE_ADMIN_KEY = SUPABASE_SERVICE_ROLE_KEY or SUPABASE_KEY

# JWT & Session configuration
JWT_SECRET = os.getenv("JWT_SECRET")
if not JWT_SECRET:
    raise RuntimeError("JWT_SECRET is not set in environment; set JWT_SECRET in your .env file")

JWT_ALGORITHM = "HS256"
JWT_ISSUER = os.getenv("JWT_ISSUER", "fnctn-api")
JWT_AUDIENCE = os.getenv("JWT_AUDIENCE", "fnctn-web")

# Short-lived access JWT + stateful rotating refresh sessions
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", 15))
REFRESH_TOKEN_EXPIRE_DAYS = int(os.getenv("REFRESH_TOKEN_EXPIRE_DAYS", 14))
ACTION_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACTION_TOKEN_EXPIRE_MINUTES", 60))
INVITATION_EXPIRE_HOURS = int(os.getenv("INVITATION_EXPIRE_HOURS", 72))

# Environment-aware cookie flags
_cookie_secure_env = os.getenv("COOKIE_SECURE")
if _cookie_secure_env is not None:
    COOKIE_SECURE = _cookie_secure_env.strip().lower() in ("1", "true", "yes")
else:
    COOKIE_SECURE = IS_PRODUCTION

_cookie_samesite_env = os.getenv("COOKIE_SAMESITE")
if _cookie_samesite_env is not None:
    COOKIE_SAMESITE = _cookie_samesite_env.strip().lower()
else:
    COOKIE_SAMESITE = "none" if COOKIE_SECURE else "lax"

if COOKIE_SAMESITE not in ("lax", "strict", "none"):
    COOKIE_SAMESITE = "lax"

# Browsers reject SameSite=None without Secure
if COOKIE_SAMESITE == "none" and not COOKIE_SECURE:
    COOKIE_SAMESITE = "lax"

COOKIE_DOMAIN = (os.getenv("COOKIE_DOMAIN") or "").strip() or None

if not SUPABASE_URL or not SUPABASE_KEY:
    raise ValueError("Missing Supabase configuration in environment variables!")


def get_allowed_origins():
    return list(ALLOWED_ORIGINS)
