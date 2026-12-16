"""Shared access to the Swiggy Food MCP for the services.

Searches and restaurant menus are cached for 10 minutes, so a screen costs a handful of calls rather than dozens.
Cart calls are serialized: the connected Swiggy account has a single cart, so two requests must never interleave.
"""
from __future__ import annotations

import threading
import time
from collections.abc import Callable

from ..config import settings
from ..mcp import catalog
from ..mcp import client as mcp

CACHE_TTL_S = 600
ADDRESS_ID = "campus-gate"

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


def clear_cache() -> None:
    with _cache_lock:
        _cache.clear()


def search_restaurants(query: str) -> dict:
    """Restaurants (and matching dishes) for a query, near campus. Returns the tool's `data` object."""
    return _cached(("search_restaurants", query.lower()), lambda: mcp.get("food").call(
        "search_restaurants", {"query": query, **mcp.location_args()}).get("data", {}))


def restaurant_menu(rid: str) -> dict:
    """A restaurant's menu, grouped in categories. Returns the tool's `data` object."""
    return _cached(("get_restaurant_menu", rid), lambda: mcp.get("food").call(
        "get_restaurant_menu", {"restaurantId": rid, **mcp.location_args(), "pageSize": 8}).get("data", {}))


def menu_items(menu: dict) -> list[dict]:
    return [i for cat in menu.get("categories", []) for i in cat.get("items", [])]


def price_cart(restaurant_id: str, items: list[dict], *, keep: bool = False) -> dict:
    """Put items in the Swiggy cart and return the cart as Swiggy prices it.

    keep=False empties the cart afterwards (a price and stock check); keep=True leaves it for checkout.
    """
    food = mcp.get("food")
    with _cart_lock:
        food.call("update_food_cart", {"restaurantId": restaurant_id, "cartItems": items, **mcp.location_args()})
        cart = food.call("get_food_cart", {"addressId": ADDRESS_ID})
        if not keep:
            try:
                food.call("flush_food_cart", {})
            except mcp.McpError:
                pass  # a cart left behind is replaced by the next update; not worth failing the request
    view = cart.get("data", {})
    return view.get("data", view)  # the docs show both nesting shapes; accept either


def cart_line(view: dict, menu_item_id: str) -> dict | None:
    return next((i for i in view.get("items", []) if str(i.get("menu_item_id")) == str(menu_item_id)), None)


def is_sponsored(restaurant_id: str) -> bool:
    """Paid Backlog placements are Swiggy's ad contracts, not part of the MCP API.

    The demo keeps them in its catalog; live mode reads SWIGGY_SPONSORED_IDS (comma-separated restaurant ids).
    """
    if settings.mcp_mode == "live":
        return restaurant_id in settings.sponsored_ids
    return restaurant_id in catalog.SPONSORED_IDS
