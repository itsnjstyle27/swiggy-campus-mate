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
    """auth: the user must sign in again. transient: rate-limited or unreachable, so serve saved data and retry later."""

    def __init__(self, message: str, *, auth: bool = False, transient: bool = False):
        super().__init__(message)
        self.auth = auth
        self.transient = transient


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


# Tools the app may call on a real Swiggy account: read-only lookups and the cart (filled, priced, then emptied).
# Anything that places an order, pays, books a table or edits saved addresses is refused, whatever the caller asks.
LIVE_ALLOWED_TOOLS = frozenset({
    "get_addresses", "search_restaurants", "search_menu", "get_restaurant_menu",
    "get_food_cart", "update_food_cart", "flush_food_cart", "fetch_food_coupons",
    "search_restaurants_dineout", "get_restaurant_details", "search_products",
})
SIM_ADDRESS_ID = "campus-gate"
LIVE_MIN_GAP_S = 0.4  # at most ~2.5 calls a second to a real account


class McpClient:
    def __init__(self, server: str, url: str, *, mode: str, http: Any = None, token_provider=None):
        self.server, self.url, self.mode = server, url, mode
        self._http = http or httpx.Client(timeout=httpx.Timeout(20.0, connect=5.0))
        self._token_provider = token_provider
        self._session: str | None = None
        self._ids = 0
        self._lock = threading.Lock()
        self._last_post = 0.0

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
        if self.mode == "live":  # space calls out: Swiggy rate-limits bursts
            gap = LIVE_MIN_GAP_S - (time.monotonic() - self._last_post)
            if gap > 0:
                time.sleep(gap)
        resp = self._http.post(self.url, json=payload, headers=self._headers())
        self._last_post = time.monotonic()
        if resp.status_code == 429:  # rate-limited: fail fast; the caller serves saved data and pauses calls
            raise McpError("Swiggy is limiting requests right now.", transient=True)
        if resp.status_code >= 500:
            raise McpError(f"Swiggy MCP returned HTTP {resp.status_code}", transient=True)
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
        if self.mode == "live" and tool not in LIVE_ALLOWED_TOOLS:
            raise McpError(f"{tool} is blocked: this prototype never orders, pays, books or changes your Swiggy account.")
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
            raise McpError(f"Could not reach the {self.server} MCP server", transient=True) from e
        except McpError as e:
            summary = str(e)
            raise
        finally:
            ms = int((time.perf_counter() - t0) * 1000)
            safe_args = {k: v for k, v in args.items() if k not in ("latitude", "longitude", "addressId")}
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


def address_id() -> str:
    """The Swiggy delivery address the app uses: the one picked in the ops console, else Swiggy's default."""
    if settings.mcp_mode != "live":
        return SIM_ADDRESS_ID
    aid = db.kv_get("swiggy_address_id")
    if not aid:
        res = get("food").call("get_addresses", {"pageSize": 20})
        aid = (res.get("resolution") or {}).get("defaultAddressId") or next((a.get("id") for a in res.get("addresses", [])), None)
        if not aid:
            raise McpError("Add a delivery address in the Swiggy app first.")
        db.kv_set("swiggy_address_id", aid)
    return aid


def location_args() -> dict:
    """Where to search: the chosen saved address on a real account, the campus coordinates in the simulator."""
    if settings.mcp_mode == "live":
        try:
            return {"addressId": address_id()}
        except McpError as e:
            if e.auth:
                raise
    return {"latitude": settings.campus_lat, "longitude": settings.campus_lng}
