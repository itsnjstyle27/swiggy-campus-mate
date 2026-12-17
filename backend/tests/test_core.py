"""Pricing, cut-offs, dish rules, forecast maths and the MCP simulator."""
from __future__ import annotations

from datetime import date, datetime

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.domain import rules
from app.domain.timeutil import cutoff_for, drop_time, first_open_date, week_start
from app.mcp.client import McpClient, McpError, _parse_body
from app.mcp.simulator import router
from app.ml import forecast, recommender
from app.ml.dishes import disliked_in
from app.services.students import Invalid, college_email


# ------------------------------------------------------------------ pricing and cut-offs
@pytest.mark.parametrize("menu,badge,after,final", [(115, 0, 104, 104), (115, 5, 104, 99), (160, 15, 144, 122), (110, 10, 99, 89)])
def test_partner_discount_then_badge(menu, badge, after, final):
    assert recommender.price_for(menu, badge) == (after, final)


def test_every_meal_closes_at_nine_the_night_before():
    thu = date(2026, 12, 17)
    assert cutoff_for(thu) == datetime(2026, 12, 16, 21, 0)
    assert drop_time(thu, "lunch_1pm") == datetime(2026, 12, 17, 13, 0)
    assert drop_time(thu, "dinner_10pm") == datetime(2026, 12, 17, 22, 0)
    assert week_start(thu) == date(2026, 12, 14)  # weeks run Monday to Sunday
    assert first_open_date(datetime(2026, 12, 16, 20, 59)) == thu
    assert first_open_date(datetime(2026, 12, 16, 21, 0)) == date(2026, 12, 18)


# ------------------------------------------------------------------ dish rules
def dish(**kw):
    return {"id": "i1", "name": "Masala Dosa Combo", "description": "", "price": 115, "isVeg": True, "inStock": 1, "rating": 4.5,
            "restaurantId": "r1", "restaurantName": "Dosa Place", "restaurantRating": 4.3, "distanceKm": 1.0} | kw


@pytest.mark.parametrize("kw,why", [
    ({"inStock": 0}, "out of stock"),
    ({"isVeg": False, "name": "Chicken Roll"}, "not veg"),
    ({"name": "Lauki Kofta Thali"}, "has something you don't eat"),
    ({"price": 200}, "outside ₹99-149"),
    ({"price": 100}, "outside ₹99-149"),   # 100 becomes 90 after the partner discount: under the floor
    ({"price": 160}, "over your budget"),  # 144 is in the band, but this student's limit is 129
])
def test_dishes_a_student_never_sees(kw, why):
    assert recommender.eligible(dish(**kw), veg=True, dislikes=["lauki"], budget_max=129) == (False, why)


def test_a_good_dish_passes():
    assert recommender.eligible(dish(), veg=True, dislikes=["lauki"], budget_max=149) == (True, "")


def test_dislike_synonyms():
    assert disliked_in("Ghiya Chana Dal", ["lauki"])
    assert disliked_in("Bottle gourd curry", ["lauki"])
    assert not disliked_in("Rajma Masala", ["lauki"])


def test_assign_spreads_restaurants_then_repeats_rather_than_leaving_a_meal_empty():
    a = recommender.score(dish(id="a", matches_cuisine=True), 0)
    b = recommender.score(dish(id="b", restaurantId="r2"), 0)
    out = recommender.assign([{"key": "3-lunch", "p_skip": 0.9}, {"key": "4-dinner", "p_skip": 0.7}, {"key": "5-dinner", "p_skip": 0.5}], [a, b])
    picks = {o["key"]: o["pick"]["restaurant_id"] for o in out}
    assert picks == {"3-lunch": "r1", "4-dinner": "r2", "5-dinner": "r1"}   # the worst meal gets the best dish
    assert recommender.assign([{"key": "0-lunch", "p_skip": 0.5}], [])[0]["pick"] is None


# ------------------------------------------------------------------ college email
@pytest.mark.parametrize("email,ok", [("Riya@iiitm.ac.in", True), ("a@mit.edu", True), ("a@college.edu.in", True),
                                      ("a@gmail.com", False), ("a@edu", False), ("not an email", False)])
def test_only_college_emails_verify(email, ok):
    if ok:
        assert college_email(email) == email.lower()
    else:
        with pytest.raises(Invalid):
            college_email(email)


# ------------------------------------------------------------------ forecast maths
def test_poisson_binomial_moments():
    r = forecast.poisson_binomial([0.5] * 100)
    assert r["mean"] == 50.0 and r["sd"] == 5.0
    assert r["low"] == 43 and r["high"] == 57  # 50 -/+ 1.2816 * 5
    assert forecast.poisson_binomial([1.0] * 12) == {"mean": 12.0, "low": 12, "high": 12, "sd": 0.0}


def test_skip_rate_prior():
    assert forecast.skip_rate(0, 0) == pytest.approx(0.1)
    assert forecast.skip_rate(50, 100) == pytest.approx(51 / 110)


# ------------------------------------------------------------------ the MCP simulator speaks JSON-RPC like the real servers
@pytest.fixture()
def sim():
    app = FastAPI()
    app.include_router(router)
    return TestClient(app)


def rpc(client, method, params=None, sid=None, id_=1):
    headers = {"Accept": "application/json, text/event-stream"} | ({"Mcp-Session-Id": sid} if sid else {})
    return client.post("/mcp-sim/food", json={"jsonrpc": "2.0", "id": id_, "method": method, "params": params or {}}, headers=headers)


def test_simulator_handshake_and_tools(sim):
    r = rpc(sim, "initialize", {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "t", "version": "1"}})
    assert r.status_code == 200
    sid = r.headers.get("mcp-session-id")
    assert sid
    note = sim.post("/mcp-sim/food", json={"jsonrpc": "2.0", "method": "notifications/initialized"}, headers={"Mcp-Session-Id": sid})
    assert note.status_code == 202
    tools = {t["name"] for t in rpc(sim, "tools/list", sid=sid).json()["result"]["tools"]}
    assert {"search_restaurants", "search_menu", "update_food_cart", "get_food_cart"} <= tools


def test_simulator_hides_partner_flags_and_builds_cart(sim):
    sid = rpc(sim, "initialize", {}).headers["mcp-session-id"]
    res = rpc(sim, "tools/call", {"name": "search_restaurants", "arguments": {"query": "biryani"}}, sid).json()["result"]
    for r in res["structuredContent"]["data"]["restaurants"]:
        assert "partner" not in r and "sponsored" not in r   # internal flags never leak to the "Swiggy" API surface
    rpc(sim, "tools/call", {"name": "update_food_cart", "arguments": {"restaurantId": "r103", "cartItems": [{"menu_item_id": "r103-2", "quantity": 1}]}}, sid)
    cart = rpc(sim, "tools/call", {"name": "get_food_cart", "arguments": {"addressId": "x"}}, sid).json()["result"]["structuredContent"]["data"]
    cart = cart.get("data", cart)   # the docs show both nestings; the client accepts either
    p = cart["pricing"]
    assert p["item_total"] == 135 and p["delivery_charge"] == 25    # under ₹149: delivery fee applies
    assert p["to_pay"] == pytest.approx(135 + p["taxes_and_charges"] + 25)


def test_parse_body_handles_sse():
    body = 'event: message\ndata: {"jsonrpc":"2.0","id":1,"result":{"ok":true}}\n\n'
    resp = httpx.Response(200, headers={"content-type": "text/event-stream"}, text=body)
    assert _parse_body(resp)["result"] == {"ok": True}


def test_live_client_refuses_order_and_payment_tools():
    """On a real account the app may search and price a cart, never order, pay or edit addresses."""
    live = McpClient("food", "https://mcp.example.invalid/food", mode="live", token_provider=lambda: "t")
    for tool in ("place_food_order", "confirm_order", "check_payment_status", "create_address", "delete_address", "checkout"):
        with pytest.raises(McpError, match="blocked"):
            live.call(tool, {})


def test_tiffin_rules():
    assert rules.PARTNER_DISCOUNT_PCT == 10 and rules.PARTNER_RADIUS_KM == 3
    assert (rules.TIFFIN_PRICE_MIN_RS, rules.TIFFIN_PRICE_MAX_RS) == (99, 149)
