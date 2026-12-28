"""Unit & integration tests for the pluggable EmailService (console & SMTP)
and FastAPI BackgroundTasks auth email dispatch + prior reset token invalidation.
"""

from datetime import datetime, timedelta, timezone
import inspect
import os
import sys
from typing import Any, Dict, List, Optional
from unittest.mock import MagicMock, patch
from urllib.parse import parse_qs, urlparse

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SRC_DIR = os.path.join(BACKEND_DIR, "src")
SERVICES_DIR = os.path.join(SRC_DIR, "Services")
for p in (SRC_DIR, SERVICES_DIR):
    if p not in sys.path:
        sys.path.insert(0, p)

os.environ.setdefault("ENVIRONMENT", "development")
os.environ.setdefault("JWT_SECRET", "test-jwt-secret-key-for-fnctn-phase2-pytest-suite-2026")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_KEY", "test-supabase-key")
os.environ.setdefault("ALLOWED_ORIGINS", "http://localhost:8443,http://localhost:5173")
os.environ["EMAIL_PROVIDER"] = "console"

import config
from main import app
from Email import (
    ConsoleEmailService,
    EmailService,
    PROVIDER_REGISTRY,
    SMTPEmailService,
    build_frontend_url,
    create_email_service,
    dispatch_email_safely,
    get_email_service,
    reset_email_service_cache,
)
from Authentication.Security.rate_limit import rate_limiter
from Authentication.dependencies import get_auth_repo
from tests.test_auth_and_rbac import InMemoryAuthRepo, UNI_CAIRO


class RecordingEmailService(EmailService):
    """Test spy implementing EmailService to inspect BackgroundTasks calls."""

    def __init__(self, *, fail_on: Optional[str] = None) -> None:
        self.sent: List[Dict[str, Any]] = []
        self.fail_on = fail_on

    def _record(self, kind: str, **kwargs: Any) -> None:
        if self.fail_on == kind:
            raise RuntimeError(f"Simulated SMTP failure on {kind}")
        self.sent.append({"kind": kind, **kwargs})

    def send_password_reset(
        self,
        to_email: str,
        reset_url: str,
        *,
        first_name: Optional[str] = None,
        expires_in_minutes: int = 60,
    ) -> None:
        self._record(
            "password_reset",
            to_email=to_email,
            reset_url=reset_url,
            first_name=first_name,
            expires_in_minutes=expires_in_minutes,
        )

    def send_email_verification(
        self,
        to_email: str,
        verify_url: str,
        *,
        first_name: Optional[str] = None,
        expires_in_minutes: int = 60,
    ) -> None:
        self._record(
            "email_verification",
            to_email=to_email,
            verify_url=verify_url,
            first_name=first_name,
            expires_in_minutes=expires_in_minutes,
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
        self._record(
            "invitation",
            to_email=to_email,
            invite_url=invite_url,
            role=role,
            invited_by_email=invited_by_email,
            expires_in_hours=expires_in_hours,
        )

    def send_password_changed_notice(
        self,
        to_email: str,
        *,
        first_name: Optional[str] = None,
        login_url: Optional[str] = None,
    ) -> None:
        self._record(
            "password_changed",
            to_email=to_email,
            first_name=first_name,
            login_url=login_url,
        )


def _extract_token(url: str) -> str:
    parsed = urlparse(url)
    params = parse_qs(parsed.query)
    return params["token"][0]


# ============================================================================
# 1. Provider Unit Tests (Console, SMTP, Factory)
# ============================================================================

def test_console_provider_logs_clickable_urls_without_network(capsys):
    svc = ConsoleEmailService()

    svc.send_password_reset(
        "player@cu.edu.eg",
        "http://localhost:5173/reset-password?token=abc123",
        first_name="Omar",
        expires_in_minutes=45,
    )
    svc.send_email_verification(
        "player@cu.edu.eg",
        "http://localhost:5173/verify-email?token=ver456",
        first_name="Omar",
        expires_in_minutes=60,
    )
    svc.send_invitation(
        "org@fnctn.eg",
        "http://localhost:5173/accept-invite?token=inv789",
        role="ORGANIZER",
        invited_by_email="admin@fnctn.eg",
        expires_in_hours=72,
    )
    svc.send_password_changed_notice(
        "player@cu.edu.eg",
        first_name="Omar",
        login_url="http://localhost:5173/login/athlete",
    )

    out = capsys.readouterr().out
    assert "http://localhost:5173/reset-password?token=abc123" in out
    assert "http://localhost:5173/verify-email?token=ver456" in out
    assert "http://localhost:5173/accept-invite?token=inv789" in out
    assert "http://localhost:5173/login/athlete" in out


def test_smtp_provider_starttls_multipart_html_and_plain():
    svc = SMTPEmailService(
        host="smtp.gmail.com",
        port=587,
        use_tls=True,
        username="sender@gmail.com",
        password="app-password-placeholder",
        from_name="FNCTN",
        from_address="no-reply@fnctn.eg",
    )

    mock_server = MagicMock()
    mock_smtp_cls = MagicMock()
    mock_smtp_cls.return_value.__enter__.return_value = mock_server

    with patch("Email.providers.smtp.smtplib.SMTP", mock_smtp_cls):
        svc.send_password_reset(
            "athlete@cu.edu.eg",
            "https://fnctn.eg/reset-password?token=secret-tok",
            first_name="Omar <script>",
            expires_in_minutes=30,
        )

    mock_smtp_cls.assert_called_once_with("smtp.gmail.com", 587, timeout=15)
    assert mock_server.ehlo.call_count == 2
    mock_server.starttls.assert_called_once()
    mock_server.login.assert_called_once_with("sender@gmail.com", "app-password-placeholder")
    mock_server.send_message.assert_called_once()

    sent_msg = mock_server.send_message.call_args[0][0]
    assert sent_msg["To"] == "athlete@cu.edu.eg"
    assert "FNCTN" in sent_msg["From"]
    assert "no-reply@fnctn.eg" in sent_msg["From"]
    assert sent_msg.is_multipart()

    plain_part = sent_msg.get_body(preferencelist=("plain",))
    html_part = sent_msg.get_body(preferencelist=("html",))
    assert plain_part is not None and html_part is not None
    assert "https://fnctn.eg/reset-password?token=secret-tok" in plain_part.get_content()
    html_content = html_part.get_content()
    assert "https://fnctn.eg/reset-password?token=secret-tok" in html_content
    # Ensure HTML escaping prevents raw script tags in rendered HTML
    assert "<script>" not in html_content
    assert "&lt;script&gt;" in html_content


def test_smtp_provider_requires_host_and_from_address():
    with pytest.raises(ValueError, match="SMTP_HOST"):
        SMTPEmailService(host="", from_address="no-reply@fnctn.eg")
    with pytest.raises(ValueError, match="EMAIL_FROM_ADDRESS"):
        SMTPEmailService(host="smtp.gmail.com", from_address="")


def test_email_factory_provider_selection_and_extensibility(monkeypatch):
    reset_email_service_cache()
    assert isinstance(create_email_service("console"), ConsoleEmailService)

    monkeypatch.setattr(config, "SMTP_HOST", "smtp.gmail.com")
    monkeypatch.setattr(config, "EMAIL_FROM_ADDRESS", "no-reply@fnctn.eg")
    assert isinstance(create_email_service("smtp"), SMTPEmailService)

    with pytest.raises(ValueError, match="Unsupported EMAIL_PROVIDER"):
        create_email_service("nonexistent_provider")

    # Pluggability: registering a new provider requires only adding a class & registry entry
    PROVIDER_REGISTRY["custom_spy"] = lambda: RecordingEmailService()
    try:
        assert isinstance(create_email_service("custom_spy"), RecordingEmailService)
    finally:
        PROVIDER_REGISTRY.pop("custom_spy", None)
        reset_email_service_cache()


def test_build_frontend_url_encodes_params(monkeypatch):
    monkeypatch.setattr(config, "FRONTEND_URL", "https://app.fnctn.eg/")
    url = build_frontend_url("/reset-password", {"token": "abc+123"})
    assert url == "https://app.fnctn.eg/reset-password?token=abc%2B123"


# ============================================================================
# 2. End-to-End Auth Integration Tests (BackgroundTasks + Token Invalidation)
# ============================================================================

@pytest.fixture
def auth_email_env():
    rate_limiter.reset()
    repo = InMemoryAuthRepo()
    athlete = repo.seed_user(
        "athlete@cu.edu.eg", "AthletePass123!", ["ATHLETE"], "Omar", "Hassan", UNI_CAIRO
    )
    suspended = repo.seed_user(
        "suspended@cu.edu.eg", "SuspPass123!", ["ATHLETE"], "Suspended", "User", UNI_CAIRO, is_active=False
    )
    admin = repo.seed_user("admin@fnctn.eg", "AdminPass123!", ["ADMIN"], "System", "Admin")
    mailer = RecordingEmailService()

    app.dependency_overrides[get_auth_repo] = lambda: repo
    app.dependency_overrides[get_email_service] = lambda: mailer

    yield {"repo": repo, "mailer": mailer, "athlete": athlete, "suspended": suspended, "admin": admin}
    app.dependency_overrides.clear()


def test_register_dispatches_verification_email_and_link_verifies(auth_email_env):
    mailer = auth_email_env["mailer"]
    client = TestClient(app)

    res = client.post(
        "/api/auth/register",
        json={
            "email": "fresh.athlete@cu.edu.eg",
            "password": "StrongPassword123!",
            "firstName": "Kareem",
            "lastName": "Adel",
        },
    )
    assert res.status_code == 201
    assert len(mailer.sent) == 1
    msg = mailer.sent[0]
    assert msg["kind"] == "email_verification"
    assert msg["to_email"] == "fresh.athlete@cu.edu.eg"
    assert msg["first_name"] == "Kareem"
    assert "/verify-email?token=" in msg["verify_url"]

    # Clicking the emailed verification link verifies the account
    token = _extract_token(msg["verify_url"])
    verify_res = client.post("/api/auth/verify-email", json={"token": token})
    assert verify_res.status_code == 200
    assert client.get("/api/auth/me").json()["user"]["emailVerified"] is True


def test_forgot_password_invalidates_prior_tokens_and_reset_sends_notice(auth_email_env):
    mailer = auth_email_env["mailer"]
    client = TestClient(app)

    # First forgot-password request
    r1 = client.post("/api/auth/forgot-password", json={"email": "athlete@cu.edu.eg"})
    assert r1.status_code == 200
    assert len(mailer.sent) == 1
    assert mailer.sent[0]["kind"] == "password_reset"
    first_token = _extract_token(mailer.sent[0]["reset_url"])

    # Second forgot-password request must invalidate the first unused token
    r2 = client.post("/api/auth/forgot-password", json={"email": "athlete@cu.edu.eg"})
    assert r2.status_code == 200
    assert len(mailer.sent) == 2
    assert mailer.sent[1]["kind"] == "password_reset"
    second_token = _extract_token(mailer.sent[1]["reset_url"])
    assert second_token != first_token

    # Old token is rejected
    old_reset = client.post(
        "/api/auth/reset-password",
        json={"token": first_token, "newPassword": "NewPassword123!"},
    )
    assert old_reset.status_code == 400

    # Latest token succeeds and dispatches password_changed notice
    new_reset = client.post(
        "/api/auth/reset-password",
        json={"token": second_token, "newPassword": "NewPassword123!"},
    )
    assert new_reset.status_code == 200
    assert len(mailer.sent) == 3
    notice = mailer.sent[2]
    assert notice["kind"] == "password_changed"
    assert notice["to_email"] == "athlete@cu.edu.eg"
    assert notice["first_name"] == "Omar"
    assert "/login/athlete" in (notice["login_url"] or "")


def test_forgot_password_nonexistent_or_suspended_sends_no_email(auth_email_env):
    mailer = auth_email_env["mailer"]
    client = TestClient(app)

    r_unknown = client.post("/api/auth/forgot-password", json={"email": "nobody@cu.edu.eg"})
    r_suspended = client.post("/api/auth/forgot-password", json={"email": "suspended@cu.edu.eg"})

    assert r_unknown.status_code == 200
    assert r_suspended.status_code == 200
    assert mailer.sent == []


def test_create_invitation_dispatches_invitation_email(auth_email_env):
    mailer = auth_email_env["mailer"]
    client = TestClient(app)
    login = client.post(
        "/api/auth/login",
        json={"email": "admin@fnctn.eg", "password": "AdminPass123!", "portal": "staff"},
    )
    assert login.status_code == 200
    csrf = login.json()["csrfToken"]

    inv = client.post(
        "/api/auth/invitations",
        json={"email": "new.scout@club.eg", "role": "SCOUT", "expiresInHours": 48},
        headers={"X-CSRF-Token": csrf},
    )
    assert inv.status_code == 201
    assert len(mailer.sent) == 1
    msg = mailer.sent[0]
    assert msg["kind"] == "invitation"
    assert msg["to_email"] == "new.scout@club.eg"
    assert msg["role"] == "SCOUT"
    assert msg["invited_by_email"] == "admin@fnctn.eg"
    assert msg["expires_in_hours"] == 48
    assert "/accept-invite?token=" in msg["invite_url"]

    # Clicking the emailed invite link previews cleanly
    token = _extract_token(msg["invite_url"])
    preview = TestClient(app).get(f"/api/auth/invitations/preview?token={token}")
    assert preview.status_code == 200
    assert preview.json()["role"] == "SCOUT"


def test_background_email_failure_does_not_break_http_response(auth_email_env):
    failing_mailer = RecordingEmailService(fail_on="password_reset")
    app.dependency_overrides[get_email_service] = lambda: failing_mailer
    client = TestClient(app)

    res = client.post("/api/auth/forgot-password", json={"email": "athlete@cu.edu.eg"})
    assert res.status_code == 200


@pytest.mark.parametrize(
    "email,roles,expected_path",
    [
        ("staff.reset@fnctn.eg", ["ADMIN"], "/login/staff"),
        ("org.reset@fnctn.eg", ["ORGANIZER"], "/login/staff"),
        ("dean.reset@cu.edu.eg", ["UNI_ADMIN"], "/login/university"),
        ("scout.reset@club.eg", ["SCOUT"], "/login/scout"),
        ("player.reset@cu.edu.eg", ["ATHLETE"], "/login/athlete"),
    ],
)
def test_reset_password_notice_resolves_role_based_login_url(
    auth_email_env, email, roles, expected_path
):
    repo = auth_email_env["repo"]
    mailer = auth_email_env["mailer"]
    repo.seed_user(email, "InitialPass123!", roles, "Role", "Tester", UNI_CAIRO)

    client = TestClient(app)
    r_forgot = client.post("/api/auth/forgot-password", json={"email": email})
    assert r_forgot.status_code == 200
    reset_token = _extract_token(mailer.sent[-1]["reset_url"])

    r_reset = client.post(
        "/api/auth/reset-password",
        json={"token": reset_token, "newPassword": "UpdatedPassword123!"},
    )
    assert r_reset.status_code == 200
    notice = mailer.sent[-1]
    assert notice["kind"] == "password_changed"
    assert notice["login_url"].endswith(expected_path)


def test_dispatch_email_safely_is_sync_for_threadpool_execution():
    # FastAPI/Starlette runs sync `def` BackgroundTasks in AnyIO's worker threadpool
    assert not inspect.iscoroutinefunction(dispatch_email_safely)

