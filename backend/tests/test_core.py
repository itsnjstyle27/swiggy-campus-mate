"""Unit tests for pricing, cut-offs, recommender rules, forecast maths and the MCP simulator."""
from __future__ import annotations

from datetime import date, datetime

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.domain import rules
from app.domain.timeutil import cutoff_for, drop_time, week_start
from app.mcp.client import _parse_body
from app.mcp.simulator import router
from app.ml import forecast, recommender
from app.ml.dishes import disliked_in


# ------------------------------------------------------------------ pricing
@pytest.mark.parametrize("menu,badge,after,final", [(115, 0, 104, 104), (115, 5, 104, 99), (160, 15, 144, 122), (110, 10, 99, 89)])
def test_price_partner_then_badge(menu, badge, after, final):
    assert recommender.price_for(menu, badge) == (after, final)


# ------------------------------------------------------------------ cut-offs (PDF: lunch 9 pm night before, dinner 2 pm same day)
def test_cutoffs_and_drops():
    thu = date(2026, 12, 17)
    assert cutoff_for(thu, "lunch_1pm") == datetime(2026, 12, 16, 21, 0)
    assert cutoff_for(thu, "dinner_8pm") == datetime(2026, 12, 17, 14, 0)
    assert cutoff_for(thu, "late_10pm") == datetime(2026, 12, 17, 14, 0)
    assert drop_time(thu, "late_10pm") == datetime(2026, 12, 17, 22, 0)
    assert week_start(thu) == date(2026, 12, 14)  # weeks run Monday to Sunday


# ------------------------------------------------------------------ recommender rules
REST = {"id": "r1", "availabilityStatus": "OPEN", "distanceKm": 1.0, "avgRating": 4.3, "cuisines": ["South Indian"]}


def item(**kw):
    base = {"menu_item_id": "i1", "name": "Masala Dosa Combo", "description": "", "price": 115, "isVeg": True, "inStock": 1,
            "restaurant_id": "r1", "restaurant_name": "Dosa Place", "rating": 4.5}
    return base | kw


@pytest.mark.parametrize("kw,rest,why", [
    ({}, {"distanceKm": 3.5}, "too far"),
    ({}, {"availabilityStatus": "CLOSED"}, "closed"),
    ({"inStock": 0}, {}, "out of stock"),
    ({"isVeg": False, "name": "Chicken Roll"}, {}, "not veg"),
    ({"name": "Lauki Kofta Thali"}, {}, "has a disliked ingredient"),
    ({"price": 200}, {}, "outside ₹99-149"),
    ({"price": 100}, {}, "outside ₹99-149"),   # 100 -> 90 after partner discount: under the floor
])
def test_eligibility_rejects(kw, rest, why):
    ok, reason = recommender.eligible(item(**kw), REST | rest, veg=True, dislikes=["lauki"], budget_max=149)
    assert not ok and reason == why


def test_eligibility_budget_and_pass():
    assert recommender.eligible(item(price=160), REST, veg=False, dislikes=[], budget_max=129) == (False, "over your budget")
    assert recommender.eligible(item(), REST, veg=True, dislikes=["lauki"], budget_max=149) == (True, "")


def test_dislike_synonyms():
    assert disliked_in("Ghiya Chana Dal", ["lauki"])
    assert disliked_in("Bottle gourd curry", ["lauki"])
    assert not disliked_in("Rajma Masala", ["lauki"])


def test_assign_never_repeats_a_restaurant():
    a = recommender.score(item(menu_item_id="a"), REST, ["South Indian"], 0)
    b = recommender.score(item(menu_item_id="b", restaurant_id="r2"), REST | {"id": "r2"}, [], 0)
    out = recommender.assign([{"key": "3-lunch", "p_skip": 0.9}, {"key": "4-dinner", "p_skip": 0.7}, {"key": "5-dinner", "p_skip": 0.5}], [a, b])
    picks = {o["key"]: o["pick"] for o in out}
    assert picks["3-lunch"]["restaurant_id"] == "r1"          # highest-risk meal gets the best dish
    assert picks["4-dinner"]["restaurant_id"] == "r2"
    assert picks["5-dinner"] is None                           # pool exhausted: no repeat


# ------------------------------------------------------------------ forecast maths
def test_poisson_binomial_moments():
    r = forecast.poisson_binomial([0.5] * 100)
    assert r["mean"] == 50.0 and r["sd"] == 5.0
    assert r["low"] == 43 and r["high"] == 57  # 50 -/+ 1.2816 * 5
    certain = forecast.poisson_binomial([1.0] * 12)
    assert certain == {"mean": 12.0, "low": 12, "high": 12, "sd": 0.0}


def test_skip_rate_prior():
    assert forecast.skip_rate(0, 0) == pytest.approx(0.1)
    assert forecast.skip_rate(50, 100) == pytest.approx(51 / 110)


# ------------------------------------------------------------------ MCP simulator speaks JSON-RPC like the real servers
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


def test_rules_match_business_model():
    assert rules.WEEKLY_TARGET == 2 and rules.QUALIFYING_MIN_ORDER_RS == 149
    assert [(b.weeks, b.mess_shield_extra_pct) for b in rules.BADGES] == [(4, 5), (8, 10), (12, 15)]
    assert rules.PARTNER_DISCOUNT_PCT == 10 and rules.PARTNER_RADIUS_KM == 3
