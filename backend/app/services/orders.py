"""Ordinary Swiggy orders through Food MCP.

The cart is built for real with update_food_cart / get_food_cart. Placing the
order is simulated (the business model's prototype "stops at the cart"): we
record it locally so it counts toward Attendance. No payment, no real order.
"""
from __future__ import annotations

import json

from .. import clock, db
from ..domain import rules
from ..mcp import client as mcp
from . import attendance
from .students import Invalid

BUILDERS_CLUB_CART_CAP_RS = 1000  # Swiggy v1 hard cap on Builders Club orders


def search(query: str, veg: bool = False) -> dict:
    q = query.strip()
    if not q:
        raise Invalid("Type a dish or restaurant.")
    data = mcp.get("food").call("search_menu", {"query": q[:60], **mcp.location_args(), **({"vegFilter": 1} if veg else {})})
    items = data.get("data", {}).get("items", [])
    return {"items": items[:20], "mode": mcp.get("food").mode}


def restaurant_menu(rid: str) -> dict:
    return mcp.get("food").call("get_restaurant_menu", {"restaurantId": rid, **mcp.location_args(), "pageSize": 8}).get("data", {})


def place(sid: str, restaurant_id: str, items: list[dict], purpose: str = "regular") -> dict:
    if not items:
        raise Invalid("Add at least one dish.")
    if purpose not in ("regular", "backlog"):
        raise Invalid("Unknown order type.")
    cart_items = [{"menu_item_id": str(i["menu_item_id"]), "quantity": max(1, min(5, int(i.get("quantity", 1))))} for i in items]
    food = mcp.get("food")
    food.call("update_food_cart", {"restaurantId": restaurant_id, "cartItems": cart_items, **mcp.location_args()})
    cart = food.call("get_food_cart", {"addressId": "campus-gate"})
    view = cart.get("data", {})
    view = view.get("data", view)  # docs show both nesting shapes; accept either
    pricing = view.get("pricing") or {}
    to_pay = float(pricing.get("to_pay") or 0)
    if to_pay <= 0:
        raise Invalid("Swiggy couldn't price this cart. Try another dish.")
    if to_pay > BUILDERS_CLUB_CART_CAP_RS:
        raise Invalid(f"Prototype orders are capped at ₹{BUILDERS_CLUB_CART_CAP_RS}.")
    rest = (view.get("restaurant") or {}).get("name") or restaurant_id
    # The ₹149 rule is judged on the food (item total), not on taxes or delivery fees, so a fee can't make a small order count.
    order_value = float(pricing.get("item_total") or to_pay)

    if purpose == "backlog":
        if restaurant_id in attendance.tried_restaurants(sid):
            raise Invalid("Backlog needs a restaurant you've never ordered from.")
        if order_value < rules.QUALIFYING_MIN_ORDER_RS:
            raise Invalid(f"A Backlog order must be ₹{rules.QUALIFYING_MIN_ORDER_RS} or more before fees.")
        attendance.record_backlog(sid, "new_restaurant", restaurant_id)  # raises if nothing to save

    with db.tx() as c:
        c.execute("INSERT INTO orders(student_id, placed_at, restaurant_id, restaurant_name, amount_rs, source, items, purpose) "
                  "VALUES (?,?,?,?,?,?,?,?)", (sid, clock.now().isoformat(), restaurant_id, rest, order_value, "app",
                                               json.dumps([{"name": i.get("name"), "quantity": i.get("quantity")} for i in view.get("items", [])]),
                                               purpose))
    counts = purpose == "regular" and order_value >= rules.QUALIFYING_MIN_ORDER_RS
    return {"restaurant": rest, "to_pay": to_pay, "order_value": order_value, "pricing": pricing, "counts": counts, "purpose": purpose,
            "simulated": True, "attendance": attendance.register(sid)}
