"""Shared access to the Swiggy Food MCP for the services.

Searches and restaurant menus are cached for 10 minutes, so a screen costs a handful of calls rather than dozens.
Cart calls are serialized: the connected Swiggy account has a single cart, so two requests must never interleave.
"""
from __future__ import annotations

import logging
import threading
import time
from collections.abc import Callable

from ..config import settings
from ..mcp import catalog
from ..mcp import client as mcp

CACHE_TTL_S = 600
log = logging.getLogger(__name__)

_cache_lock = threading.Lock()
_cache: dict[tuple, tuple[float, dict]] = {}
_cart_lock = threading.Lock()


def _cached(key: tuple, fetch: Callable[[], dict]) -> dict:
    key = (settings.mcp_mode, *key)
    with _cache_lock:
        hit = _cache.get(key)
        if hit and time.time() - hit[0] < CACHE_TTL_S:
            return hit[1]
    data = fetch()
    with _cache_lock:
        _cache[key] = (time.time(), data)
    return data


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


def clear_cache() -> None:
    with _cache_lock:
        _cache.clear()


def saved_addresses() -> list[dict]:
    """The account's saved addresses (id and tag only; the street address never leaves this function)."""
    res = _cached(("get_addresses",), lambda: mcp.get("food").call("get_addresses", {"pageSize": 20}))
    return [{"id": a["id"], "label": a.get("addressTag") or a.get("addressCategory") or "Address", "category": a.get("addressCategory")}
            for a in res.get("addresses", []) if a.get("id")]


def search_restaurants(query: str) -> dict:
    """Restaurants (and matching dishes) for a query, near campus. Returns the tool's `data` object."""
    return _cached(("search_restaurants", mcp.address_id(), query.lower()), lambda: data_of(mcp.get("food").call(
        "search_restaurants", {"query": query, **mcp.location_args()})))


def search_dishes(query: str, veg: bool) -> list[dict]:
    """Dishes matching a query, in the same shape as search_restaurants' `dishes`.

    The live server's restaurant search returns no dishes, so Mess Shield falls back to this.
    """
    def fetch() -> dict:
        args = {"query": query, **mcp.location_args(), **({"vegFilter": 1} if veg else {})}
        return data_of(mcp.get("food").call("search_menu", args))
    items = _cached(("search_menu", mcp.address_id(), query.lower(), veg), fetch).get("items", [])
    return [{"id": i["menu_item_id"], "name": i.get("name", ""), "price": num(i.get("price"), 0), "isVeg": bool(i.get("isVeg")),
             "inStock": i.get("inStock", 1), "isBestseller": bool(i.get("isBestseller")), "rating": num(i.get("rating")),
             "description": i.get("description") or "", "restaurantId": i["restaurant_id"],
             "restaurantName": i.get("restaurant_name", ""), "restaurantRating": num(i.get("restaurant_rating")),
             "distanceKm": num(i.get("distanceKm"))}
            for i in items if i.get("menu_item_id") and i.get("restaurant_id")]


def restaurant_menu(rid: str) -> dict:
    """A restaurant's menu, grouped in categories. Returns the tool's `data` object."""
    return _cached(("get_restaurant_menu", mcp.address_id(), rid), lambda: data_of(mcp.get("food").call(
        "get_restaurant_menu", {"restaurantId": rid, **mcp.location_args(), "pageSize": 8})))


def menu_items(menu: dict) -> list[dict]:
    return [i for cat in menu.get("categories", []) for i in cat.get("items", [])]


def price_cart(restaurant_id: str, items: list[dict], *, keep: bool = False) -> dict:
    """Put items in the Swiggy cart and return the cart as Swiggy prices it.

    keep=False empties the cart afterwards (a price and stock check); keep=True leaves it for checkout.
    """
    food = mcp.get("food")
    with _cart_lock:
        food.call("update_food_cart", {"restaurantId": restaurant_id, "cartItems": items, **mcp.location_args()})
        cart = food.call("get_food_cart", {"addressId": mcp.address_id()})
        if not keep:
            try:
                food.call("flush_food_cart", {})
            except mcp.McpError as e:
                # Not worth failing the request (the next update replaces the cart), but on a real account say so.
                log.warning("Could not empty the Swiggy cart after pricing: %s", e)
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
        return restaurant_id in settings.sponsored_ids
    return restaurant_id in catalog.SPONSORED_IDS
