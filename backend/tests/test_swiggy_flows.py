"""Backlog list and Mess Shield bookings go through the Swiggy Food MCP (in-process simulator, seeded demo data)."""
from __future__ import annotations

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import db, seed
from app.domain import rules
from app.mcp import catalog
from app.mcp import client as mcp
from app.mcp.simulator import router
from app.services import attendance, menus, mess_shield, students, swiggy


class Spy:
    """Wraps the Food MCP client and records each tool call."""

    def __init__(self, inner: mcp.McpClient):
        self.inner, self.calls = inner, []

    def __getattr__(self, name):
        return getattr(self.inner, name)

    def call(self, tool: str, args: dict) -> dict:
        self.calls.append((tool, args))
        return self.inner.call(tool, args)

    def tools(self) -> list[str]:
        return [t for t, _ in self.calls]


@pytest.fixture(scope="module")
def seeded():
    db.connect()
    seed.seed(force=True)


@pytest.fixture()
def food(seeded):
    sim = FastAPI()
    sim.include_router(router)
    spy = Spy(mcp.McpClient("food", "http://testserver/mcp-sim/food", mode="simulated", http=TestClient(sim)))
    mcp._clients["simulated:food"] = spy
    swiggy.clear_cache()
    mess_shield._candidates.clear()
    yield spy
    mcp._clients.pop("simulated:food", None)


def test_backlog_list_comes_from_swiggy(food):
    s = students.get("ananya")
    tried = attendance.tried_restaurants("ananya")
    out = attendance.backlog_restaurants("ananya")
    assert out, "an at-risk student should see restaurants to try"
    assert "search_restaurants" in food.tools() and "get_restaurant_menu" in food.tools()
    assert all(r["id"] not in tried for r in out)
    flags = [r["sponsored"] for r in out]
    assert flags == sorted(flags, reverse=True)                        # paid placements first
    assert {r["id"] for r in out if r["sponsored"]} <= set(catalog.SPONSORED_IDS)
    for r in out:
        assert r["items"]
        for i in r["items"]:
            assert i["price"] >= rules.QUALIFYING_MIN_ORDER_RS         # one dish is enough to save the week
            assert i["is_veg"] or not s["veg"]                         # Ananya is vegetarian


def test_backlog_list_is_cached(food):
    attendance.backlog_restaurants("ananya")
    first = len(food.calls)
    attendance.backlog_restaurants("ananya")
    assert len(food.calls) == first


def _next_week_pick(sid: str) -> dict:
    menus.copy_last_week(sid, "next")
    meals = [m for m in mess_shield.suggest(sid, "next")["meals"] if m["pick"]]
    assert meals, "the copied menu should have a meal worth replacing"
    return meals[0]


def test_booking_is_confirmed_in_a_swiggy_cart(food):
    meal = _next_week_pick("riya")
    item_id = meal["pick"]["item_id"]
    food.calls.clear()
    res = mess_shield.subscribe("riya", "next", [{"key": meal["key"], "item_id": item_id}])
    assert res["booked"] == 1 and res["confirmed_with_swiggy"] == 1
    assert food.tools() == ["update_food_cart", "get_food_cart", "flush_food_cart"]
    assert food.calls[0][1]["cartItems"] == [{"menu_item_id": item_id, "quantity": 1}]
    booked = next(m for m in res["week"]["plan"] if m["item_id"] == item_id)
    assert booked["menu_price"] == catalog.ITEM_BY_ID[item_id]["price"]  # the price Swiggy's cart gave


def test_booking_refused_when_swiggy_price_changed(food, monkeypatch):
    meal = _next_week_pick("arjun")
    item_id = meal["pick"]["item_id"]
    monkeypatch.setitem(catalog.ITEM_BY_ID[item_id], "price", 400)    # price went up after suggestions were shown
    before = len(mess_shield.week_view("arjun", "next")["plan"])
    with pytest.raises(students.Invalid, match="now costs ₹400 on Swiggy"):
        mess_shield.subscribe("arjun", "next", [{"key": meal["key"], "item_id": item_id}])
    assert len(mess_shield.week_view("arjun", "next")["plan"]) == before  # nothing booked, nothing charged


def test_live_client_refuses_order_and_payment_tools():
    """On a real account the app may search and price a cart, never order, pay or edit addresses."""
    from app.mcp.client import McpClient, McpError

    live = McpClient("food", "https://mcp.example.invalid/food", mode="live", token_provider=lambda: "t")
    for tool in ("place_food_order", "confirm_order", "check_payment_status", "create_address", "delete_address", "checkout"):
        with pytest.raises(McpError, match="blocked"):
            live.call(tool, {})


def test_live_shapes_unwrap_top_level_and_null_data():
    from app.services import swiggy

    assert swiggy.data_of({"restaurants": [1]}) == {"restaurants": [1]}       # live: results at the top level
    assert swiggy.data_of({"data": {"items": [2]}}) == {"items": [2]}        # simulator: wrapped in data
    assert swiggy.data_of({"statusCode": 0, "data": None})["statusCode"] == 0  # empty live cart
    view = {"items": [{"menu_item_id": 155, "subtotal": 120}], "pricing": {"item_total": 120}}
    line = swiggy.cart_line(view, "155")                                       # live ids are ints; ours are strings
    assert line and swiggy.line_price(line, view) == 120
