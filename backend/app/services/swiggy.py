"""Shared access to the Swiggy Food MCP for the services, built to spend as few calls as possible.

Swiggy rate-limits a connected account, so every read goes through three layers:

1. Saved results (SQLite, kept across restarts). Fresh for 6 hours on a real account, 10 minutes in the simulator.
2. Swiggy itself, called only when nothing fresh is saved and we're not cooling down.
3. Fallback. After a rate limit or an outage we stop calling Swiggy for a while and serve the last saved result,
   however old. With nothing saved, the in-process sample catalog answers in the same shape.

Each request records where its data came from ("swiggy", "saved" or "sample"); main.py returns that in the
X-Swiggy-Source header so the app can say so in plain words.

Cart calls are serialized: the connected Swiggy account has a single cart, so two requests must never interleave.
"""
from __future__ import annotations

import contextvars
import json
import logging
import threading
import time
from collections import defaultdict

from .. import db
from ..config import settings
from ..mcp import catalog
from ..mcp import client as mcp
from ..mcp import simulator

LIVE_TTL_S = 6 * 3600
SIM_TTL_S = 600
ADDRESS_TTL_S = 24 * 3600
COOLDOWN_RATE_LIMIT_S = 10 * 60
COOLDOWN_OUTAGE_S = 2 * 60
log = logging.getLogger(__name__)

_cart_lock = threading.Lock()
_items_lock = threading.Lock()
_known_items: dict[str, dict] = {}  # menu_item_id -> {price, name, restaurant_id, restaurant_name}, from anything we've read

_RANK = {"swiggy": 0, "saved": 1, "sample": 2}
_source: contextvars.ContextVar[dict | None] = contextvars.ContextVar("swiggy_source", default=None)


# ------------------------------------------------------------------ where this request's data came from
def begin_request() -> dict:
    box: dict = {}
    _source.set(box)  # a mutable box, so worker threads that copied the context can still report into it
    return box


def _note(source: str, saved_at: float | None = None) -> None:
    box = _source.get()
    if box is None:
        return
    if _RANK[source] >= _RANK.get(box.get("source", "swiggy"), 0):
        box["source"] = source
        if saved_at:
            box["saved_at"] = min(saved_at, box.get("saved_at", saved_at))


# ------------------------------------------------------------------ cooldown
def cooldown_left() -> int:
    """Seconds until we call Swiggy again (0 = calling normally)."""
    until = db.kv_get("swiggy_cooldown_until") or 0
    return max(0, int(until - time.time()))


def _cool_down(seconds: int, why: str) -> None:
    db.kv_set("swiggy_cooldown_until", time.time() + seconds)
    db.kv_set("swiggy_cooldown_reason", why)
    log.warning("Pausing Swiggy MCP calls for %ss: %s", seconds, why)


def status() -> dict:
    left = cooldown_left()
    row = db.one("SELECT COUNT(*) AS n FROM mcp_cache")
    return {"cooldown_s": left, "cooldown_reason": db.kv_get("swiggy_cooldown_reason") if left else None,
            "saved_results": row["n"] if row else 0}


# ------------------------------------------------------------------ helpers for both response shapes
def data_of(resp: dict | None) -> dict:
    """Swiggy returns results at the top level; some docs and the simulator wrap them in `data`. Accept both."""
    resp = resp or {}
    inner = resp.get("data")
    return inner if isinstance(inner, dict) else resp


def num(v, default: float | None = None) -> float | None:
    """Ratings and prices sometimes arrive as text ("4.3", "--")."""
    try:
        return float(v)
    except (TypeError, ValueError):
        return default


# ------------------------------------------------------------------ the read path
def _key(server: str, tool: str, args: dict) -> str:
    return json.dumps([settings.mcp_mode, server, tool, {k: v for k, v in args.items() if k not in ("latitude", "longitude")}],
                      sort_keys=True)


def _sample(server: str, tool: str, args: dict) -> dict:
    """The sample catalog, answering in the MCP's shape. Used when Swiggy is unavailable and nothing is saved."""
    _note("sample")
    try:
        return data_of(simulator.call_tool(server, tool, args, session="fallback"))
    except (KeyError, ValueError):
        return {}


_reading: dict[str, threading.Lock] = defaultdict(threading.Lock)


def read(server: str, tool: str, args: dict, *, ttl: int | None = None) -> dict:
    """A read-only MCP call through the saved results, the cooldown and the fallback."""
    with _reading[_key(server, tool, args)]:    # two screens asking for the same thing share one call to Swiggy
        return _read(server, tool, args, ttl)


def _read(server: str, tool: str, args: dict, ttl: int | None) -> dict:
    live = settings.mcp_mode == "live"
    ttl = ttl or (LIVE_TTL_S if live else SIM_TTL_S)
    key = _key(server, tool, args)
    row = db.one("SELECT saved_at, data FROM mcp_cache WHERE key = ?", (key,))
    if row and time.time() - row["saved_at"] < ttl:
        _note("swiggy" if live else "sample")
        return _remember(json.loads(row["data"]))
    if live and cooldown_left():
        if row:
            _note("saved", row["saved_at"])
            return _remember(json.loads(row["data"]))
        return _remember(_sample(server, tool, args))
    try:
        data = data_of(mcp.get(server).call(tool, args))
    except mcp.McpError as e:
        if not live or not (e.transient or e.auth):
            raise
        if e.transient:
            _cool_down(COOLDOWN_RATE_LIMIT_S if "limiting" in str(e) else COOLDOWN_OUTAGE_S, str(e))
        if row:
            _note("saved", row["saved_at"])
            return _remember(json.loads(row["data"]))
        return _remember(_sample(server, tool, args))
    with db.tx() as c:
        c.execute("INSERT INTO mcp_cache(key, saved_at, data) VALUES (?,?,?) "
                  "ON CONFLICT(key) DO UPDATE SET saved_at = excluded.saved_at, data = excluded.data",
                  (key, time.time(), json.dumps(data, ensure_ascii=False)))
    _note("swiggy" if live else "sample")
    return _remember(data)


def _remember(data: dict) -> dict:
    """Index every dish we read, so a cart can still be priced from saved prices when Swiggy is busy."""
    found: list[tuple[str, dict]] = []
    for i in data.get("items") or []:  # search_menu
        if i.get("menu_item_id") is not None:
            found.append((str(i["menu_item_id"]), {"price": num(i.get("price"), 0), "name": i.get("name", ""),
                                                   "restaurant_id": str(i.get("restaurant_id", "")),
                                                   "restaurant_name": i.get("restaurant_name", "")}))
    rest = data.get("restaurant") or {}
    for cat in data.get("categories") or []:  # get_restaurant_menu
        for i in cat.get("items") or []:
            if i.get("id") is not None:
                found.append((str(i["id"]), {"price": num(i.get("price"), 0), "name": i.get("name", ""),
                                             "restaurant_id": str(rest.get("id", "")), "restaurant_name": rest.get("name", "")}))
    if found:
        with _items_lock:
            _known_items.update(found)
    return data


def known_item(menu_item_id: str) -> dict | None:
    with _items_lock:
        hit = _known_items.get(str(menu_item_id))
    if hit:
        return hit
    i = catalog.ITEM_BY_ID.get(str(menu_item_id))
    if i:
        return {"price": i["price"], "name": i["name"], "restaurant_id": i["restaurantId"], "restaurant_name": i["restaurant_name"]}
    return None


def clear_cache() -> None:
    with db.tx() as c:
        c.execute("DELETE FROM mcp_cache")
    with _items_lock:
        _known_items.clear()


# ------------------------------------------------------------------ the reads the app uses
def saved_addresses() -> list[dict]:
    """The account's saved addresses (id and tag only; the street address never leaves this function)."""
    if settings.mcp_mode != "live":
        return []
    res = read("food", "get_addresses", {"pageSize": 20}, ttl=ADDRESS_TTL_S)
    return [{"id": a["id"], "label": a.get("addressTag") or a.get("addressCategory") or "Address", "category": a.get("addressCategory")}
            for a in res.get("addresses", []) if a.get("id")]


def search_restaurants(query: str) -> dict:
    """Restaurants (and matching dishes, in the simulator) for a query, near the chosen address."""
    return read("food", "search_restaurants", {"query": query.lower(), **mcp.location_args()})


def search_menu(query: str, veg: bool) -> dict:
    return read("food", "search_menu", {"query": query.lower()[:60], **mcp.location_args(), **({"vegFilter": 1} if veg else {})})


def search_dishes(query: str, veg: bool) -> list[dict]:
    """Dishes matching a query, in the same shape as search_restaurants' `dishes`.

    Each dish carries its restaurant, distance and rating, so one call per query is enough.
    """
    items = search_menu(query, veg).get("items", [])
    return [{"id": str(i["menu_item_id"]), "name": i.get("name", ""), "price": num(i.get("price"), 0), "isVeg": bool(i.get("isVeg")),
             "inStock": i.get("inStock", 1), "isBestseller": bool(i.get("isBestseller")), "rating": num(i.get("rating")),
             "description": i.get("description") or "", "restaurantId": str(i["restaurant_id"]),
             "restaurantName": i.get("restaurant_name", ""), "restaurantRating": num(i.get("restaurant_rating")),
             "distanceKm": num(i.get("distanceKm"))}
            for i in items if i.get("menu_item_id") and i.get("restaurant_id")]


def restaurant_menu(rid: str) -> dict:
    """A restaurant's menu, grouped in categories."""
    return read("food", "get_restaurant_menu", {"restaurantId": rid, **mcp.location_args(), "pageSize": 8})


def menu_items(menu: dict) -> list[dict]:
    return [i for cat in menu.get("categories", []) for i in cat.get("items", [])]


# ------------------------------------------------------------------ cart
def _estimated_cart(restaurant_id: str, items: list[dict]) -> dict:
    """Price a cart from saved menu prices when Swiggy can't be asked. Marked estimated; stock isn't confirmed."""
    lines, total, rest_name = [], 0.0, ""
    for ci in items:
        k = known_item(ci["menu_item_id"])
        if not k or not k["price"]:
            raise mcp.McpError("Swiggy is busy and this dish's price isn't saved yet. Try again in a few minutes.")
        sub = k["price"] * ci["quantity"]
        total += sub
        rest_name = rest_name or k["restaurant_name"]
        lines.append({"menu_item_id": ci["menu_item_id"], "name": k["name"], "quantity": ci["quantity"],
                      "subtotal": sub, "final_price": sub, "in_stock": 1})
    taxes = round(total * 0.05, 2)
    delivery = 0 if total >= 149 else 25
    _note("saved")
    return {"estimated": True, "restaurant": {"id": restaurant_id, "name": rest_name or restaurant_id}, "items": lines,
            "pricing": {"item_total": total, "delivery_charge": delivery, "taxes_and_charges": taxes,
                        "to_pay": round(total + taxes + delivery, 2)}}


def price_cart(restaurant_id: str, items: list[dict], *, keep: bool = False) -> dict:
    """Put items in the Swiggy cart and return the cart as Swiggy prices it.

    keep=False empties the cart afterwards (a price and stock check); keep=True leaves it for checkout.
    On a real account that's rate-limited or down, the cart is priced from saved prices instead (view["estimated"]).
    """
    live = settings.mcp_mode == "live"
    if live and cooldown_left():
        return _estimated_cart(restaurant_id, items)
    food = mcp.get("food")
    try:
        with _cart_lock:
            food.call("update_food_cart", {"restaurantId": restaurant_id, "cartItems": items, **mcp.location_args()})
            cart = food.call("get_food_cart", {"addressId": mcp.address_id()})
            if not keep:
                try:
                    food.call("flush_food_cart", {})
                except mcp.McpError as e:
                    # Not worth failing the request (the next update replaces the cart), but on a real account say so.
                    log.warning("Could not empty the Swiggy cart after pricing: %s", e)
    except mcp.McpError as e:
        if not (live and e.transient):
            raise
        _cool_down(COOLDOWN_RATE_LIMIT_S if "limiting" in str(e) else COOLDOWN_OUTAGE_S, str(e))
        return _estimated_cart(restaurant_id, items)
    _note("swiggy" if live else "sample")
    return data_of(data_of(cart))  # an empty cart comes back with data: null


def cart_line(view: dict, menu_item_id: str) -> dict | None:
    want = str(menu_item_id)
    return next((i for i in view.get("items") or []
                 if want in (str(i.get("menu_item_id")), str(i.get("item_id")), str(i.get("id")))), None)


def line_price(line: dict, view: dict) -> float:
    for k in ("subtotal", "final_price", "total", "price"):
        v = num(line.get(k))
        if v:
            return v
    return num((view.get("pricing") or {}).get("item_total"), 0) or 0


def is_sponsored(restaurant_id: str) -> bool:
    """Paid Backlog placements are Swiggy's ad contracts, not part of the MCP API.

    The demo keeps them in its catalog; live mode reads SWIGGY_SPONSORED_IDS (comma-separated restaurant ids).
    """
    if settings.mcp_mode == "live":
        return restaurant_id in settings.sponsored_ids or restaurant_id in catalog.SPONSORED_IDS
    return restaurant_id in catalog.SPONSORED_IDS
