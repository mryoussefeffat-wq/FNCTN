"""Reusable HTML + plain-text email templates for FNCTN authentication emails.

All dynamic values are HTML-escaped before interpolation to prevent injection.
"""

from dataclasses import dataclass
from html import escape
from typing import Optional


@dataclass(frozen=True)
class RenderedEmail:
    subject: str
    text_body: str
    html_body: str


ROLE_LABELS = {
    "ORGANIZER": "Tournament Organizer",
    "UNI_ADMIN": "University Administrator",
    "SCOUT": "Official Talent Scout",
    "ADMIN": "Platform Administrator",
}


def _greeting(first_name: Optional[str]) -> str:
    clean = (first_name or "").strip()
    return f"Hi {clean}," if clean else "Hi,"


def _wrap_html(title: str, body_html: str) -> str:
    safe_title = escape(title)
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{safe_title}</title>
</head>
<body style="margin:0;padding:0;background-color:#000000;color:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#000000;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#0A0A0A;border:1px solid #1F1F24;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:28px 32px 20px 32px;border-bottom:1px solid #1F1F24;">
              <span style="display:inline-block;font-size:22px;font-weight:900;letter-spacing:2px;color:#ffffff;">FNCTN</span>
              <span style="display:inline-block;margin-left:8px;padding:3px 8px;border-radius:6px;background-color:#A60E13;color:#ffffff;font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;">Collegiate Sports</span>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 32px;font-size:14px;line-height:1.65;color:#E5E5EA;">
              {body_html}
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px;border-top:1px solid #1F1F24;font-size:12px;color:#8E8E93;">
              This is an automated security email from FNCTN. Please do not reply directly to this message.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def _cta_block(label: str, url: str) -> str:
    safe_label = escape(label)
    safe_url = escape(url, quote=True)
    return (
        f'<div style="margin:24px 0;">'
        f'<a href="{safe_url}" style="display:inline-block;padding:13px 24px;border-radius:10px;'
        f'background-color:#A60E13;color:#ffffff;text-decoration:none;font-weight:700;'
        f'font-size:13px;letter-spacing:0.5px;text-transform:uppercase;">{safe_label}</a>'
        f'</div>'
        f'<p style="margin:0 0 12px 0;font-size:12px;color:#8E8E93;">'
        f'Or copy and paste this link into your browser:<br />'
        f'<a href="{safe_url}" style="color:#FF6B70;word-break:break-all;">{safe_url}</a>'
        f'</p>'
    )


def render_password_reset_email(
    reset_url: str,
    *,
    first_name: Optional[str] = None,
    expires_in_minutes: int = 60,
) -> RenderedEmail:
    subject = "Reset your FNCTN password"
    greet = _greeting(first_name)

    text_body = (
        f"{greet}\n\n"
        f"We received a request to reset the password for your FNCTN account.\n\n"
        f"Reset your password using this one-time link (expires in {expires_in_minutes} minutes):\n"
        f"{reset_url}\n\n"
        f"If you did not request a password reset, you can safely ignore this email — "
        f"your password will remain unchanged.\n\n"
        f"— The FNCTN Team"
    )

    body_html = (
        f'<h1 style="margin:0 0 16px 0;font-size:20px;color:#ffffff;">Reset Your Password</h1>'
        f'<p style="margin:0 0 12px 0;">{escape(greet)}</p>'
        f'<p style="margin:0 0 12px 0;">We received a request to reset the password for your FNCTN account. '
        f'This one-time link expires in <strong>{int(expires_in_minutes)} minutes</strong>.</p>'
        f'{_cta_block("Reset Password", reset_url)}'
        f'<p style="margin:16px 0 0 0;font-size:12px;color:#8E8E93;">'
        f'If you did not request a password reset, you can safely ignore this email.</p>'
    )
    return RenderedEmail(subject=subject, text_body=text_body, html_body=_wrap_html(subject, body_html))


def render_email_verification_email(
    verify_url: str,
    *,
    first_name: Optional[str] = None,
    expires_in_minutes: int = 60,
) -> RenderedEmail:
    subject = "Verify your FNCTN email address"
    greet = _greeting(first_name)

    text_body = (
        f"{greet}\n\n"
        f"Welcome to FNCTN! Please verify your email address to activate full account access.\n\n"
        f"Verify your email (link expires in {expires_in_minutes} minutes):\n"
        f"{verify_url}\n\n"
        f"If you did not create an FNCTN account, you can ignore this message.\n\n"
        f"— The FNCTN Team"
    )

    body_html = (
        f'<h1 style="margin:0 0 16px 0;font-size:20px;color:#ffffff;">Verify Your Email</h1>'
        f'<p style="margin:0 0 12px 0;">{escape(greet)}</p>'
        f'<p style="margin:0 0 12px 0;">Welcome to FNCTN! Please confirm your email address using the button below. '
        f'This link expires in <strong>{int(expires_in_minutes)} minutes</strong>.</p>'
        f'{_cta_block("Verify Email Address", verify_url)}'
        f'<p style="margin:16px 0 0 0;font-size:12px;color:#8E8E93;">'
        f'If you did not create an FNCTN account, you can safely ignore this email.</p>'
    )
    return RenderedEmail(subject=subject, text_body=text_body, html_body=_wrap_html(subject, body_html))


def render_invitation_email(
    invite_url: str,
    *,
    role: str,
    invited_by_email: Optional[str] = None,
    expires_in_hours: int = 72,
) -> RenderedEmail:
    role_label = ROLE_LABELS.get(role.upper(), role.upper())
    subject = f"You're invited to join FNCTN as {role_label}"
    inviter_clause = f" by {invited_by_email}" if invited_by_email else ""

    text_body = (
        f"Hello,\n\n"
        f"You have been invited{inviter_clause} to join FNCTN with the role: {role_label}.\n\n"
        f"Accept your invitation (link expires in {expires_in_hours} hours):\n"
        f"{invite_url}\n\n"
        f"If you were not expecting this invitation, you can ignore this email.\n\n"
        f"— The FNCTN Team"
    )

    body_html = (
        f'<h1 style="margin:0 0 16px 0;font-size:20px;color:#ffffff;">You\'re Invited to FNCTN</h1>'
        f'<p style="margin:0 0 12px 0;">Hello,</p>'
        f'<p style="margin:0 0 12px 0;">You have been invited{escape(inviter_clause)} to join FNCTN as '
        f'<strong>{escape(role_label)}</strong>. This invitation link expires in '
        f'<strong>{int(expires_in_hours)} hours</strong>.</p>'
        f'{_cta_block("Accept Invitation", invite_url)}'
        f'<p style="margin:16px 0 0 0;font-size:12px;color:#8E8E93;">'
        f'If you were not expecting this invitation, you can safely ignore this email.</p>'
    )
    return RenderedEmail(subject=subject, text_body=text_body, html_body=_wrap_html(subject, body_html))


def render_password_changed_notice_email(
    *,
    first_name: Optional[str] = None,
    login_url: Optional[str] = None,
) -> RenderedEmail:
    subject = "Your FNCTN password was changed"
    greet = _greeting(first_name)
    login_line = f"\nSign in here: {login_url}\n" if login_url else ""

    text_body = (
        f"{greet}\n\n"
        f"This is a confirmation that the password for your FNCTN account was recently changed, "
        f"and all previously active sessions have been signed out for your security.\n"
        f"{login_line}\n"
        f"If you did not make this change, please contact FNCTN support immediately and reset your password.\n\n"
        f"— The FNCTN Security Team"
    )

    cta_html = _cta_block("Sign In to FNCTN", login_url) if login_url else ""
    body_html = (
        f'<h1 style="margin:0 0 16px 0;font-size:20px;color:#ffffff;">Password Changed</h1>'
        f'<p style="margin:0 0 12px 0;">{escape(greet)}</p>'
        f'<p style="margin:0 0 12px 0;">Your FNCTN account password was recently updated. '
        f'For your security, all previous sessions have been revoked.</p>'
        f'{cta_html}'
        f'<p style="margin:16px 0 0 0;font-size:12px;color:#FF6B70;">'
        f'If you did not authorize this change, please contact FNCTN support immediately.</p>'
    )
    return RenderedEmail(subject=subject, text_body=text_body, html_body=_wrap_html(subject, body_html))
