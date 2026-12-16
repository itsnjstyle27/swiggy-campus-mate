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


class _BusySwiggy:
    """A live client that's rate-limited for its first `busy` calls, then answers like Swiggy."""

    mode = "live"

    def __init__(self, busy: int):
        self.busy, self.calls = busy, 0

    def call(self, tool, args):
        from app.mcp.client import McpError

        self.calls += 1
        if self.calls <= self.busy:
            raise McpError("Swiggy is limiting requests right now.", transient=True)
        return {"items": [{"menu_item_id": 900, "name": "Live Dosa", "price": 120, "restaurant_id": "x1",
                           "restaurant_name": "Live Udupi", "isVeg": True, "inStock": 1, "distanceKm": 1.0}]}


def _go_live(monkeypatch, client):
    import dataclasses

    from app.config import settings
    from app.mcp import client as mcp
    from app.services import swiggy

    monkeypatch.setattr(swiggy, "settings", dataclasses.replace(settings, mcp_mode="live"))  # settings is frozen
    monkeypatch.setattr(mcp, "get", lambda server: client)
    monkeypatch.setattr(mcp, "address_id", lambda: "addr-1")
    swiggy.clear_cache()
    db.kv_set("swiggy_cooldown_until", 0)
    return swiggy


def test_rate_limit_falls_back_to_sample_then_pauses_calls(monkeypatch):
    busy = _BusySwiggy(busy=99)
    swiggy = _go_live(monkeypatch, busy)
    box = swiggy.begin_request()
    dishes = swiggy.search_dishes("dosa", veg=True)
    assert dishes and box["source"] == "sample"          # nothing saved yet: the sample catalog answers
    assert swiggy.cooldown_left() > 0 and busy.calls == 1
    swiggy.search_dishes("thali", veg=True)
    assert busy.calls == 1                                # cooling down: Swiggy isn't called again


def test_saved_results_outlive_a_rate_limit(monkeypatch):
    ok = _BusySwiggy(busy=0)
    swiggy = _go_live(monkeypatch, ok)
    assert swiggy.search_dishes("dosa", veg=True)[0]["name"] == "Live Dosa"
    with db.tx() as c:  # make the saved result stale, then let Swiggy rate-limit us
        c.execute("UPDATE mcp_cache SET saved_at = saved_at - 86400")
    ok.busy, ok.calls = 99, 0
    box = swiggy.begin_request()
    assert swiggy.search_dishes("dosa", veg=True)[0]["name"] == "Live Dosa"
    assert box["source"] == "saved" and "saved_at" in box
    view = swiggy.price_cart("x1", [{"menu_item_id": "900", "quantity": 2}])  # priced from the saved price
    assert view["estimated"] and view["pricing"]["item_total"] == 240
