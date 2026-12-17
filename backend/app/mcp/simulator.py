"""A local MCP server that mirrors Swiggy's Food, Dineout and Instamart tools.

It speaks the same protocol as https://mcp.swiggy.com (Streamable HTTP,
JSON-RPC 2.0, results in `structuredContent`), and its Food tools use the field
names in Swiggy's Builders Club reference: search_restaurants, search_menu,
get_restaurant_menu, update_food_cart, get_food_cart, flush_food_cart,
fetch_food_coupons. Our backend talks to it through the same MCP client it uses
for the live servers, so switching SWIGGY_MCP_MODE=live changes only the URL
and the bearer token.

Dineout and Instamart tool names beyond `search_restaurants_dineout` are our
stand-ins; their live schemas were not in the docs we read.
"""
from __future__ import annotations

import json
import uuid
from typing import Any

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from ..ml.dishes import normalize
from . import catalog

router = APIRouter()
PROTOCOL_VERSION = "2025-06-18"
_carts: dict[str, dict[str, Any]] = {}


def _schema(props: dict, required: list[str]) -> dict:
    return {"type": "object", "properties": props, "required": required}


LOC = {"addressId": {"type": "string"}, "latitude": {"type": "number"}, "longitude": {"type": "number"}}

TOOLS: dict[str, list[dict]] = {
    "food": [
        {"name": "search_restaurants", "description": "Find restaurants (and matching dishes) for delivery.",
         "inputSchema": _schema({"query": {"type": "string"}, **LOC, "offset": {"type": "number"}}, ["query"])},
        {"name": "search_menu", "description": "Find dishes by keyword, with variants and add-ons.",
         "inputSchema": _schema({"query": {"type": "string"}, **LOC, "restaurantIdOfAddedItem": {"type": "string"},
                                 "vegFilter": {"type": "number"}, "offset": {"type": "number"}}, ["query"])},
        {"name": "get_restaurant_menu", "description": "Browse a restaurant's categories and dishes.",
         "inputSchema": _schema({"restaurantId": {"type": "string"}, **LOC, "page": {"type": "number"},
                                 "pageSize": {"type": "number"}}, ["restaurantId"])},
        {"name": "update_food_cart", "description": "Add or change items in the cart (one restaurant per cart).",
         "inputSchema": _schema({"restaurantId": {"type": "string"}, "cartItems": {"type": "array"}, **LOC,
                                 "restaurantName": {"type": "string"}}, ["restaurantId", "cartItems"])},
        {"name": "get_food_cart", "description": "View the cart and totals.",
         "inputSchema": _schema({"addressId": {"type": "string"}}, ["addressId"])},
        {"name": "flush_food_cart", "description": "Empty the cart.", "inputSchema": _schema({}, [])},
        {"name": "fetch_food_coupons", "description": "List coupons for the cart.",
         "inputSchema": _schema({"restaurantId": {"type": "string"}, "addressId": {"type": "string"}}, ["restaurantId"])},
    ],
    "dineout": [
        {"name": "search_restaurants_dineout", "description": "Find dine-in restaurants and deals near a location.",
         "inputSchema": _schema({"query": {"type": "string"}, **LOC}, ["query"])},
    ],
    "instamart": [
        {"name": "search_products", "description": "Search Instamart products (simulated stand-in).",
         "inputSchema": _schema({"query": {"type": "string"}, **LOC}, ["query"])},
    ],
}


def _match(q: str, *fields: str) -> bool:
    words = [w for w in normalize(q).split() if w]
    hay = " ".join(normalize(f) for f in fields)
    return all(w in hay for w in words) if words else True


def _tool_search_restaurants(a: dict) -> dict:
    q = a.get("query", "")
    rest = [r for r in catalog.RESTAURANTS if _match(q, r["name"], " ".join(r["cuisines"]))]
    dishes = [i for i in catalog.ITEMS if _match(q, i["name"], i["category"], i["description"])]
    if not rest and dishes:
        ids = {d["restaurantId"] for d in dishes}
        rest = [r for r in catalog.RESTAURANTS if r["id"] in ids]
    off = int(a.get("offset", 0))
    page = rest[off:off + 10]
    public = [{k: v for k, v in r.items() if k not in ("partner", "sponsored")} for r in page]
    return {"data": {"restaurants": public, "dishes": dishes[:20], "query": q, "totalRestaurants": len(rest),
                     "hasMore": off + 10 < len(rest), "nextOffset": off + 10}}


def _tool_search_menu(a: dict) -> dict:
    q = a.get("query", "")
    items = [i for i in catalog.ITEMS if _match(q, i["name"], i["category"], i["description"], i["restaurant_name"])]
    if a.get("restaurantIdOfAddedItem"):
        items = [i for i in items if i["restaurant_id"] == a["restaurantIdOfAddedItem"]]
    if int(a.get("vegFilter", 0) or 0) == 1:
        items = [i for i in items if i["isVeg"]]
    off = int(a.get("offset", 0))
    out = [{"name": i["name"], "price": i["price"], "isVeg": i["isVeg"], "menu_item_id": i["menu_item_id"],
            "inStock": i["inStock"], "restaurant_id": i["restaurant_id"], "restaurant_name": i["restaurant_name"],
            "imageUrl": None, "rating": i["rating"], "totalRatings": "200+", "hasVariants": False, "hasAddons": False,
            "isBestseller": i["isBestseller"], "priceModel": "additive", "description": i["description"],
            "category": i["category"], "distanceKm": catalog.RESTAURANT_BY_ID[i["restaurant_id"]]["distanceKm"],
            "restaurant_rating": catalog.RESTAURANT_BY_ID[i["restaurant_id"]]["avgRating"],
            "deliveryTimeMinutes": catalog.RESTAURANT_BY_ID[i["restaurant_id"]]["deliveryTimeMinutes"]}
           for i in items[off:off + 25]]
    return {"data": {"items": out, "query": q, "totalItems": len(items), "hasMore": off + 25 < len(items),
                     "nextOffset": off + 25}}


def _tool_get_restaurant_menu(a: dict) -> dict:
    r = catalog.RESTAURANT_BY_ID.get(a.get("restaurantId", ""))
    if not r:
        raise ValueError("Unknown restaurantId")
    items = [i for i in catalog.ITEMS if i["restaurantId"] == r["id"]]
    cats: dict[str, list] = {}
    for i in items:
        cats.setdefault(i["category"], []).append({k: i[k] for k in ("id", "name", "description", "price", "isVeg",
                                                                       "isBestseller", "rating", "inStock")})
    categories = [{"title": t, "categoryId": f"{r['id']}-{n}", "totalItems": len(v), "hasMoreItems": False, "items": v}
                  for n, (t, v) in enumerate(cats.items())]
    return {"data": {"restaurant": {"id": r["id"], "name": r["name"], "areaName": r["areaName"], "cuisines": r["cuisines"],
                                    "avgRating": r["avgRating"], "isOpen": True, "deliveryTime": r["deliveryTimeMinutes"]},
                     "categories": categories, "totalCategories": len(categories), "page": 1, "pageSize": 8, "hasMore": False}}


def _cart_view(session: str) -> dict:
    c = _carts.get(session)
    if not c:
        return {"data": {"cart_id": None, "result": "EMPTY", "items": [], "item_count": 0,
                         "pricing": {"item_total": 0, "delivery_charge": 0, "taxes_and_charges": 0, "to_pay": 0},
                         "offers": {"coupon_applied": None, "coupon_discount": 0, "free_delivery_applied": False}}}
    items = []
    total = 0.0
    for ci in c["items"]:
        it = catalog.ITEM_BY_ID[ci["menu_item_id"]]
        sub = it["price"] * ci["quantity"]
        total += sub
        items.append({"menu_item_id": it["id"], "name": it["name"], "quantity": ci["quantity"], "is_veg": it["isVeg"],
                      "subtotal": sub, "total": sub, "final_price": sub, "in_stock": True})
    taxes = round(total * 0.05, 2)
    delivery = 0 if total >= 149 else 25
    r = catalog.RESTAURANT_BY_ID[c["restaurantId"]]
    return {"data": {"cart_id": c["cart_id"], "result": "SUCCESS",
                     "restaurant": {"id": r["id"], "name": r["name"], "area": r["areaName"]},
                     "items": items, "item_count": sum(i["quantity"] for i in items),
                     "pricing": {"item_total": total, "delivery_charge": delivery, "taxes_and_charges": taxes,
                                 "to_pay": round(total + taxes + delivery, 2)},
                     "offers": {"coupon_applied": None, "coupon_discount": 0, "free_delivery_applied": delivery == 0},
                     "modifier_issue": None}}


def _tool_update_food_cart(a: dict, session: str) -> dict:
    rid = a.get("restaurantId")
    if rid not in catalog.RESTAURANT_BY_ID:
        raise ValueError("Unknown restaurantId")
    items = []
    for ci in a.get("cartItems") or []:
        mid = ci.get("menu_item_id")
        if mid not in catalog.ITEM_BY_ID or catalog.ITEM_BY_ID[mid]["restaurantId"] != rid:
            raise ValueError(f"Item {mid} is not on this restaurant's menu")
        q = int(ci.get("quantity", 1))
        if q > 0:
            items.append({"menu_item_id": mid, "quantity": q})
    # Changing restaurant replaces the cart, as on the live server.
    _carts[session] = {"cart_id": _carts.get(session, {}).get("cart_id") or uuid.uuid4().hex[:12],
                       "restaurantId": rid, "items": items}
    view = _cart_view(session)
    return {"data": view, "statusCode": 0, "statusMessage": "done"}


def _tool_get_food_cart(a: dict, session: str) -> dict:
    view = _cart_view(session)
    view["addressId"] = a.get("addressId")
    view["availablePaymentMethods"] = [{"id": "cod", "groupName": "Cash", "displayName": "Cash on delivery", "enabled": True}]
    return {"data": view}


def _tool_fetch_food_coupons(a: dict) -> dict:
    return {"data": {"coupon_sections": [{"title": "Student offers", "coupons": [
        {"id": "STUDENT40", "applicable": True, "description": "40% off up to ₹80 for verified students"},
        {"id": "TIFFIN10", "applicable": True, "description": "10% off Tiffin meals booked the night before"},
    ]}]}}


def call_tool(server: str, name: str, args: dict, session: str) -> dict:
    if server == "food":
        if name == "search_restaurants":
            return _tool_search_restaurants(args)
        if name == "search_menu":
            return _tool_search_menu(args)
        if name == "get_restaurant_menu":
            return _tool_get_restaurant_menu(args)
        if name == "update_food_cart":
            return _tool_update_food_cart(args, session)
        if name == "get_food_cart":
            return _tool_get_food_cart(args, session)
        if name == "flush_food_cart":
            _carts.pop(session, None)
            return {"data": {"result": "FLUSHED"}}
        if name == "fetch_food_coupons":
            return _tool_fetch_food_coupons(args)
    if server == "dineout" and name == "search_restaurants_dineout":
        q = args.get("query", "")
        return {"data": {"restaurants": [d for d in catalog.DINEOUT if _match(q, d["name"], d["offer"])] or catalog.DINEOUT}}
    if server == "instamart" and name == "search_products":
        q = args.get("query", "")
        return {"data": {"products": [p for p in catalog.INSTAMART if _match(q, p["name"], p.get("category", ""))] or catalog.INSTAMART}}
    raise KeyError(name)


def _rpc_error(id_: Any, code: int, msg: str) -> dict:
    return {"jsonrpc": "2.0", "id": id_, "error": {"code": code, "message": msg}}


@router.post("/mcp-sim/{server}")
async def mcp_endpoint(server: str, request: Request):
    if server not in TOOLS:
        return JSONResponse(_rpc_error(None, -32601, "Unknown server"), status_code=404)
    try:
        msg = await request.json()
    except json.JSONDecodeError:
        return JSONResponse(_rpc_error(None, -32700, "Parse error"), status_code=400)
    session = request.headers.get("mcp-session-id") or ""
    method, id_ = msg.get("method"), msg.get("id")
    headers: dict[str, str] = {}
    if method == "initialize":
        session = uuid.uuid4().hex
        headers["Mcp-Session-Id"] = session
        result = {"protocolVersion": PROTOCOL_VERSION, "capabilities": {"tools": {"listChanged": False}},
                  "serverInfo": {"name": f"swiggy-{server}-simulated", "version": "0.1.0"}}
    elif method and method.startswith("notifications/"):
        return JSONResponse(None, status_code=202)
    elif method == "tools/list":
        result = {"tools": TOOLS[server]}
    elif method == "tools/call":
        p = msg.get("params") or {}
        try:
            data = call_tool(server, p.get("name", ""), p.get("arguments") or {}, session or "guest")
            result = {"content": [{"type": "text", "text": json.dumps(data, ensure_ascii=False)}],
                      "structuredContent": data, "isError": False}
        except KeyError:
            return JSONResponse(_rpc_error(id_, -32602, f"Unknown tool {p.get('name')}"))
        except ValueError as e:
            result = {"content": [{"type": "text", "text": str(e)}], "isError": True}
    elif method == "ping":
        result = {}
    else:
        return JSONResponse(_rpc_error(id_, -32601, f"Method not found: {method}"))
    return JSONResponse({"jsonrpc": "2.0", "id": id_, "result": result}, headers=headers)
