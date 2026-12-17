"""Ordinary Swiggy orders through Food MCP.

The cart is built for real with update_food_cart / get_food_cart. Placing the
order is simulated: we record it locally so it counts toward the League. No
payment, no real order.
"""
from __future__ import annotations

import json

from .. import clock, db
from ..config import settings
from ..domain import rules
from ..mcp import catalog
from ..mcp import client as mcp
from . import league, swiggy
from .students import Invalid

BUILDERS_CLUB_CART_CAP_RS = 1000  # Swiggy v1 hard cap on Builders Club orders


def search(query: str, veg: bool = False) -> dict:
    q = query.strip()
    if not q:
        raise Invalid("Type a dish or restaurant.")
    items = swiggy.search_menu(q, veg).get("items", [])
    return {"items": items[:20], "mode": mcp.get("food").mode}


def restaurant_menu(rid: str) -> dict:
    return swiggy.restaurant_menu(rid)


NEARBY_QUERIES = ("north indian", "south indian", "biryani", "chinese", "rolls", "healthy", "fast food", "street food", "desserts",
                  "beverages", "momos", "bengali")
LIVE_NEARBY_QUERIES = 3


def nearby(sid: str) -> dict:
    """Restaurants around campus, closest first, through Swiggy Food MCP. Marks Tiffin partners and places this student hasn't tried."""
    live = settings.mcp_mode == "live"
    tried = league.tried_restaurants(sid)
    found: dict[str, dict] = {}
    for q in NEARBY_QUERIES[:LIVE_NEARBY_QUERIES] if live else NEARBY_QUERIES:
        for r in swiggy.search_restaurants(q).get("restaurants", []):
            rid = str(r.get("id") or "")
            if rid and rid not in found and r.get("availabilityStatus", "OPEN") == "OPEN":
                found[rid] = {"id": rid, "name": r.get("name", rid), "cuisines": r.get("cuisines") or [], "rating": swiggy.num(r.get("avgRating")),
                              "ratings": r.get("totalRatings"), "distance_km": swiggy.num(r.get("distanceKm")),
                              "eta_min": swiggy.num(r.get("deliveryTimeMinutes")), "cost_for_two": r.get("costForTwo"), "veg": bool(r.get("veg")),
                              "partner": rid in catalog.PARTNER_IDS, "new_to_you": rid not in tried}
    return {"restaurants": sorted(found.values(), key=lambda r: r["distance_km"] if r["distance_km"] is not None else 99)}


def _cart(items: list[dict]) -> list[dict]:
    return [{"menu_item_id": str(i["menu_item_id"]), "quantity": max(1, min(5, int(i.get("quantity", 1))))} for i in items]


def quote(sid: str, restaurant_id: str, items: list[dict], coupon_id: int | None = None) -> dict:
    """The bill for a cart, line by line, exactly as it will be charged."""
    view = swiggy.price_cart(restaurant_id, _cart(items))
    p = view.get("pricing") or {}
    to_pay, food = float(p.get("to_pay") or 0), float(p.get("item_total") or 0)
    if to_pay <= 0:
        raise Invalid("Swiggy couldn't price this cart. Try another dish.")
    off = league.coupon_for_order(sid, coupon_id, food, to_pay)[1] if coupon_id is not None else 0.0
    return {"item_total": food, "delivery": float(p.get("delivery_charge") or 0), "taxes": float(p.get("taxes_and_charges") or 0),
            "coupon_rs": round(off, 2), "to_pay": round(to_pay - off, 2), "estimated": bool(view.get("estimated"))}


def history(sid: str, limit: int = 20) -> list[dict]:
    rows = db.q("SELECT id, placed_at, restaurant_id, restaurant_name, amount_rs, items, purpose, coupon_rs, paid_rs FROM orders "
                "WHERE student_id = ? AND placed_at <= ? ORDER BY placed_at DESC, id DESC LIMIT ?", (sid, clock.now().isoformat(), limit))
    return [{**r, "items": json.loads(r["items"])} for r in rows]


def place(sid: str, restaurant_id: str, items: list[dict], purpose: str = "regular", coupon_id: int | None = None) -> dict:
    if not items:
        raise Invalid("Add at least one dish.")
    if purpose not in ("regular", "backlog"):
        raise Invalid("Unknown order type.")
    if purpose == "backlog" and restaurant_id in league.tried_restaurants(sid):
        raise Invalid("Backlog needs a restaurant you've never ordered from.")
    # Priced through Swiggy, then the cart is emptied: the prototype never checks out, so nothing is left in a real cart.
    view = swiggy.price_cart(restaurant_id, _cart(items))
    pricing = view.get("pricing") or {}
    to_pay = float(pricing.get("to_pay") or 0)
    if to_pay <= 0:
        raise Invalid("Swiggy couldn't price this cart. Try another dish.")
    if to_pay > BUILDERS_CLUB_CART_CAP_RS:
        raise Invalid(f"Prototype orders are capped at ₹{BUILDERS_CLUB_CART_CAP_RS}.")
    rest = (view.get("restaurant") or {}).get("name") or restaurant_id
    order_value = float(pricing.get("item_total") or to_pay)
    if purpose == "backlog" and order_value < rules.QUALIFYING_MIN_ORDER_RS:
        raise Invalid(f"A Backlog order must be ₹{rules.QUALIFYING_MIN_ORDER_RS} or more before fees.")

    coupon, off = None, 0.0
    if coupon_id is not None:
        coupon, off = league.coupon_for_order(sid, coupon_id, order_value, to_pay)

    before = league.register(sid)
    if purpose == "backlog":
        league.record_backlog(sid, "new_restaurant", restaurant_id)  # raises if there's nothing to revive
    now = clock.now().isoformat()
    with db.tx() as c:
        oid = c.execute(
            "INSERT INTO orders(student_id, placed_at, restaurant_id, restaurant_name, amount_rs, items, purpose, coupon_rs, paid_rs) "
            "VALUES (?,?,?,?,?,?,?,?,?)",
            (sid, now, restaurant_id, rest, order_value,
             json.dumps([{"id": str(i.get("menu_item_id") or i.get("id") or ""), "name": i.get("name"), "quantity": i.get("quantity"),
                          "price": swiggy.num(i.get("subtotal")), "veg": bool(i.get("is_veg"))} for i in view.get("items", [])]), purpose, off, round(to_pay - off, 2))).lastrowid
        if coupon:
            c.execute("UPDATE rewards SET used_at = ?, used_order_id = ? WHERE id = ?", (now, oid, coupon["id"]))
    after = league.register(sid)
    known = {r["id"] for r in before["rewards"]}
    return {"id": oid, "restaurant_id": restaurant_id, "placed_at": now, "restaurant": rest, "to_pay": round(to_pay - off, 2), "order_value": order_value, "pricing": pricing, "coupon_rs": off,
            "counts": order_value >= rules.QUALIFYING_MIN_ORDER_RS, "purpose": purpose, "simulated": True,
            "estimated": bool(view.get("estimated")),
            # What this one order did for the League, so the success screen can show the moment.
            "earned": [r for r in after["rewards"] if r["id"] not in known],
            "run_day_added": after["run"]["days"] if after["run"]["ordered_today"] and not before["run"]["ordered_today"] else None,
            "week_completed": after["this_week"]["met"] and not before["this_week"]["met"],
            "attendance": after}
