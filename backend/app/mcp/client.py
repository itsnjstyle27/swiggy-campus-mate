"""Minimal MCP client over Streamable HTTP (JSON-RPC 2.0).

Used for both the live Swiggy servers and our local simulator. Handles the
initialize handshake, the Mcp-Session-Id header, JSON or SSE responses, and
reads results from `structuredContent` as Swiggy's docs ask. Every call is
written to the mcp_calls table so the app can show exactly which tools ran.
"""
from __future__ import annotations

import json
import threading
import time
from typing import Any

import httpx

from .. import clock, db
from ..config import settings
from . import oauth

CLIENT_INFO = {"name": "mess-shield-attendance", "version": "0.1.0"}


class McpError(RuntimeError):
    def __init__(self, message: str, *, auth: bool = False):
        super().__init__(message)
        self.auth = auth


def _parse_body(resp: httpx.Response) -> dict:
    ctype = resp.headers.get("content-type", "")
    if "text/event-stream" in ctype:
        last = None
        for line in resp.text.splitlines():
            if line.startswith("data:"):
                payload = line[5:].strip()
                if payload:
                    try:
                        msg = json.loads(payload)
                    except json.JSONDecodeError:
                        continue
                    if "result" in msg or "error" in msg:
                        last = msg
        if last is None:
            raise McpError("Empty event stream from MCP server")
        return last
    return resp.json()


class McpClient:
    def __init__(self, server: str, url: str, *, mode: str, http: Any = None, token_provider=None):
        self.server, self.url, self.mode = server, url, mode
        self._http = http or httpx.Client(timeout=httpx.Timeout(20.0, connect=5.0))
        self._token_provider = token_provider
        self._session: str | None = None
        self._ids = 0
        self._lock = threading.Lock()

    def _headers(self) -> dict[str, str]:
        h = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream",
             "MCP-Protocol-Version": "2025-06-18"}
        if self._session:
            h["Mcp-Session-Id"] = self._session
        if self._token_provider:
            tok = self._token_provider()
            if not tok:
                raise McpError("Not signed in to Swiggy MCP. Connect your Swiggy account first.", auth=True)
            h["Authorization"] = f"Bearer {tok}"
        return h

    def _post(self, payload: dict) -> httpx.Response:
        resp = self._http.post(self.url, json=payload, headers=self._headers())
        if resp.status_code in (401, 419):
            raise McpError("Swiggy MCP session expired. Sign in again.", auth=True)
        if resp.status_code >= 400 and resp.status_code != 202:
            raise McpError(f"MCP server returned HTTP {resp.status_code}")
        return resp

    def _rpc(self, method: str, params: dict | None = None) -> dict:
        self._ids += 1
        resp = self._post({"jsonrpc": "2.0", "id": self._ids, "method": method, "params": params or {}})
        sid = resp.headers.get("mcp-session-id")
        if sid:
            self._session = sid
        msg = _parse_body(resp)
        if "error" in msg:
            err = msg["error"]
            raise McpError(err.get("message", "MCP error"), auth=err.get("code") == -32001)
        return msg.get("result", {})

    def _ensure_session(self) -> None:
        if self._session is not None:
            return
        self._rpc("initialize", {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": CLIENT_INFO})
        self._post({"jsonrpc": "2.0", "method": "notifications/initialized"})

    def list_tools(self) -> list[dict]:
        with self._lock:
            self._ensure_session()
            return self._rpc("tools/list").get("tools", [])

    def call(self, tool: str, args: dict) -> dict:
        t0 = time.perf_counter()
        ok, summary = False, ""
        try:
            with self._lock:
                self._ensure_session()
                try:
                    result = self._rpc("tools/call", {"name": tool, "arguments": args})
                except McpError as e:
                    if "session" in str(e).lower() and not e.auth:
                        self._session = None  # server forgot us; re-initialise once
                        self._ensure_session()
                        result = self._rpc("tools/call", {"name": tool, "arguments": args})
                    else:
                        raise
            if result.get("isError"):
                text = " ".join(c.get("text", "") for c in result.get("content", []) if c.get("type") == "text")
                raise McpError(text or f"{tool} failed")
            data = result.get("structuredContent")
            if data is None:  # fall back to the text block
                text = "".join(c.get("text", "") for c in result.get("content", []) if c.get("type") == "text")
                data = json.loads(text) if text else {}
            ok = True
            summary = _summarise(tool, data)
            return data
        except httpx.HTTPError as e:
            summary = f"network error: {e.__class__.__name__}"
            raise McpError(f"Could not reach the {self.server} MCP server") from e
        except McpError as e:
            summary = str(e)
            raise
        finally:
            ms = int((time.perf_counter() - t0) * 1000)
            safe_args = {k: v for k, v in args.items() if k not in ("latitude", "longitude")}
            try:
                with db.tx() as c:
                    c.execute("INSERT INTO mcp_calls(at, mode, server, tool, args, ok, ms, summary) VALUES (?,?,?,?,?,?,?,?)",
                              (clock.now().isoformat(), self.mode, self.server, tool, json.dumps(safe_args, ensure_ascii=False),
                               int(ok), ms, summary[:300]))
            except Exception:  # logging must never break the user flow
                pass


def _summarise(tool: str, data: dict) -> str:
    d = data.get("data", data)
    if isinstance(d, dict):
        for key in ("restaurants", "items", "dishes", "products", "categories"):
            if isinstance(d.get(key), list):
                return f"{len(d[key])} {key}"
        if isinstance(d.get("data"), dict) and "pricing" in d["data"]:
            return f"cart to_pay ₹{d['data']['pricing'].get('to_pay')}"
        if "pricing" in d:
            return f"cart to_pay ₹{d['pricing'].get('to_pay')}"
    return "ok"


_clients: dict[str, McpClient] = {}
_clients_lock = threading.Lock()


def get(server: str) -> McpClient:
    """Shared client per server for the configured mode."""
    mode = settings.mcp_mode
    key = f"{mode}:{server}"
    with _clients_lock:
        if key not in _clients:
            if mode == "live":
                url = {"food": settings.mcp_food_url, "dineout": settings.mcp_dineout_url,
                       "instamart": settings.mcp_instamart_url}[server]
                _clients[key] = McpClient(server, url, mode=mode, token_provider=oauth.access_token)
            else:
                _clients[key] = McpClient(server, f"{settings.internal_backend_url}/mcp-sim/{server}", mode=mode)
        return _clients[key]


def location_args() -> dict:
    return {"latitude": settings.campus_lat, "longitude": settings.campus_lng}
