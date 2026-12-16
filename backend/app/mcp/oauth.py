"""OAuth 2.1 + PKCE sign-in to Swiggy MCP (Builders Club, localhost development).

Flow, per Swiggy's docs: dynamic client registration (RFC 7591) ->
/auth/authorize with an S256 code challenge (the student signs in with phone +
OTP on Swiggy's own page) -> our callback exchanges the code -> tokens are kept
server-side only. Access tokens last 5 days; refresh tokens rotate, so the
newest one is always saved.
"""
from __future__ import annotations

import base64
import hashlib
import secrets
from datetime import datetime, timedelta
from urllib.parse import urlencode

import httpx

from .. import db
from ..config import settings

REDIRECT_PATH = "/api/mcp/oauth/callback"


def _redirect_uri() -> str:
    return settings.public_backend_url + REDIRECT_PATH


def _b64url(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def _client_id() -> str:
    row = db.one("SELECT client_id FROM oauth_tokens WHERE id = 1")
    if row and row.get("client_id"):
        return row["client_id"]
    resp = httpx.post(f"{settings.mcp_auth_base}/auth/register", json={
        "client_name": "Mess Shield + Swiggy Attendance (prototype)",
        "redirect_uris": [_redirect_uri()],
        "grant_types": ["authorization_code", "refresh_token"],
        "response_types": ["code"],
        "token_endpoint_auth_method": "none",
        "scope": "mcp:tools",
    }, timeout=15)
    resp.raise_for_status()
    cid = resp.json()["client_id"]
    with db.tx() as c:
        c.execute("INSERT INTO oauth_tokens(id, client_id) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET client_id = excluded.client_id", (cid,))
    return cid


def start() -> str:
    """Return the Swiggy authorize URL to send the browser to."""
    verifier = _b64url(secrets.token_bytes(48))
    challenge = _b64url(hashlib.sha256(verifier.encode()).digest())
    state = secrets.token_urlsafe(24)
    db.kv_set(f"oauth_state:{state}", {"verifier": verifier, "at": datetime.now().isoformat()})
    params = {"response_type": "code", "client_id": _client_id(), "redirect_uri": _redirect_uri(),
              "code_challenge": challenge, "code_challenge_method": "S256", "state": state, "scope": "mcp:tools"}
    return f"{settings.mcp_auth_base}/auth/authorize?{urlencode(params)}"


def _save(tok: dict) -> None:
    expires = datetime.now() + timedelta(seconds=int(tok.get("expires_in", 432000)) - 60)
    with db.tx() as c:
        c.execute("UPDATE oauth_tokens SET access_token = ?, refresh_token = ?, expires_at = ? WHERE id = 1",
                  (tok["access_token"], tok.get("refresh_token"), expires.isoformat()))


def finish(code: str, state: str) -> None:
    saved = db.kv_get(f"oauth_state:{state}")
    if not saved:
        raise ValueError("Sign-in expired or was started elsewhere. Try again.")
    db.kv_set(f"oauth_state:{state}", None)
    resp = httpx.post(f"{settings.mcp_auth_base}/auth/token", json={
        "grant_type": "authorization_code", "code": code, "code_verifier": saved["verifier"],
        "redirect_uri": _redirect_uri(), "client_id": _client_id(),
    }, timeout=15)
    resp.raise_for_status()
    _save(resp.json())


def _refresh(refresh_token: str) -> str | None:
    resp = httpx.post(f"{settings.mcp_auth_base}/auth/token",
                      json={"grant_type": "refresh_token", "refresh_token": refresh_token}, timeout=15)
    if resp.status_code == 400:  # invalid_grant: must sign in again; do not retry
        with db.tx() as c:
            c.execute("UPDATE oauth_tokens SET access_token = NULL, refresh_token = NULL WHERE id = 1")
        return None
    resp.raise_for_status()
    tok = resp.json()
    _save(tok)
    return tok["access_token"]


def access_token() -> str | None:
    row = db.one("SELECT access_token, refresh_token, expires_at FROM oauth_tokens WHERE id = 1")
    if not row or not row.get("access_token"):
        return None
    if row.get("expires_at") and datetime.fromisoformat(row["expires_at"]) > datetime.now():
        return row["access_token"]
    return _refresh(row["refresh_token"]) if row.get("refresh_token") else None


def status() -> dict:
    row = db.one("SELECT access_token, expires_at FROM oauth_tokens WHERE id = 1")
    return {"connected": bool(row and row.get("access_token")), "expires_at": row.get("expires_at") if row else None}


def sign_out() -> None:
    with db.tx() as c:
        c.execute("UPDATE oauth_tokens SET access_token = NULL, refresh_token = NULL, expires_at = NULL WHERE id = 1")
