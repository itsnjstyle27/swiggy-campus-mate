"""Whole journeys on the demo campus: orders, rewards, Proxy, Backlog, Meal Leave, Full Tiffin and the ops numbers.

Everything goes through the Swiggy Food MCP client to the in-process simulator.
"""
from __future__ import annotations

import time
from datetime import timedelta

import pytest

from app import clock, db
from app.domain import rules
from app.mcp import catalog
from app.ml import pilot
from app.services import league, menus, ops, orders, students, swiggy, tiffin

RAJMA = [{"menu_item_id": "r108-1", "quantity": 1}]


def titles(res: dict) -> set[str]:
    return {r["title"] for r in res["earned"]}


# ------------------------------------------------------------------ Attendance
def test_riyas_next_order_completes_three_things_at_once(food):
    before = league.register("riya")
    assert (before["streak"], before["streak_orders"], before["run"]["days"], before["this_week"]["orders"]) == (4, 14, 9, 1)
    res = orders.place("riya", "r108", RAJMA)
    assert titles(res) == {"Streak week 5", "Silver badge", "10-day Run"}
    assert {r["title"]: r["value_rs"] for r in res["earned"]} == {"Streak week 5": 30, "Silver badge": 60, "10-day Run": 50}
    after = res["attendance"]
    assert (after["streak"], after["badge"]["name"], after["tiffin_pct"], after["run"]["days"]) == (5, "Silver", 5, 10)
    assert res["week_completed"] and res["run_day_added"] == 10
    assert titles(orders.place("riya", "r108", RAJMA)) == set()      # a third order this week pays nothing twice


def test_the_quote_is_the_bill_and_the_order_lands_in_history(food):
    coupon = next(r for r in league.rewards("riya") if r["title"] == "Streak week 4")
    q = orders.quote("riya", "r108", RAJMA, coupon["id"])
    assert q["to_pay"] == pytest.approx(q["item_total"] + q["delivery"] + q["taxes"] - 25) and q["coupon_rs"] == 25
    placed = orders.place("riya", "r108", RAJMA, coupon_id=coupon["id"])
    newest = orders.history("riya")[0]
    assert (newest["id"], newest["paid_rs"], newest["items"][0]["id"]) == (placed["id"], q["to_pay"], "r108-1")
    assert placed["to_pay"] == q["to_pay"]


def test_nearby_marks_partners_and_places_never_tried(food):
    got = {r["id"]: r for r in orders.nearby("riya")["restaurants"]}
    assert len(got) == len(catalog.RESTAURANTS) and got["r108"]["partner"] and not got["r201"]["partner"]
    assert got["r201"]["new_to_you"] and not got["r108"]["new_to_you"]


def test_a_reset_puts_the_campus_back(food):
    from app import seed
    orders.place("riya", "r108", RAJMA)
    clock.advance(days=3)
    seed.reset()
    assert clock.now() == seed.demo_start() and league.register("riya")["streak_orders"] == 14


def test_impact_counts_the_plates_a_hostel_took_leave_from(food):
    before = next(h for h in tiffin.impact("riya")["hostels"] if h["mine"])["plates"]
    week = tiffin.leave_week("riya")
    key = week["suggested"][0]
    pick = tiffin.leave_options("riya", "this", [key])["meals"][0]["pick"]
    tiffin.leave_book("riya", "this", [{"key": key, "item_id": pick["item_id"], "slot": None}])
    assert next(h for h in tiffin.impact("riya")["hostels"] if h["mine"])["plates"] == before + 1


def test_coupon_comes_off_the_bill_once(food):
    coupon = next(r for r in league.rewards("riya") if r["title"] == "Streak week 4")
    plain = orders.place("riya", "r108", RAJMA)
    with_coupon = orders.place("riya", "r108", RAJMA, coupon_id=coupon["id"])
    assert with_coupon["to_pay"] == pytest.approx(plain["to_pay"] - 25)
    with pytest.raises(students.Invalid, match="already used"):
        orders.place("riya", "r108", RAJMA, coupon_id=coupon["id"])
    instamart = next(r for r in league.rewards("riya") if r["channel"] == "instamart")
    with pytest.raises(students.Invalid, match="food orders"):
        orders.place("riya", "r108", RAJMA, coupon_id=instamart["id"])


def test_a_free_order_covers_taxes_and_delivery_up_to_120(food):
    orders.place("rohan", "r108", RAJMA)                              # day 20 of the Run
    free = next(r for r in league.rewards("rohan") if r["title"] == "20-day Run")
    plain = orders.place("rohan", "r108", RAJMA)["to_pay"]
    assert plain > 120 and orders.place("rohan", "r108", RAJMA, coupon_id=free["id"])["to_pay"] == pytest.approx(plain - 120)
    assert league.coupon_for_order("riya", next(r for r in league.rewards("riya") if r["title"] == "Streak week 4")["id"], 10, 60)[1] == 10


def test_proxy_fills_the_week_but_not_the_run(food):
    sara = league.register("sara")
    res = league.use_proxy("rohan")
    assert res["this_week"]["met"] and res["streak"] == 10
    assert res["run"]["days"] == 19 and not res["run"]["ordered_today"]
    after = league.register("sara")
    assert after["this_week"]["orders"] == sara["this_week"]["orders"] - 1
    assert after["streak_orders"] == sara["streak_orders"] - 1
    with pytest.raises(students.Invalid, match="used this week"):
        league.use_proxy("rohan")


def test_backlog_list_is_never_tried_and_sponsored_first(food):
    s, tried = students.get("ananya"), league.tried_restaurants("ananya")
    out = league.backlog_restaurants("ananya")
    assert out and all(r["id"] not in tried for r in out)
    assert "search_restaurants" in food.tools() and "get_restaurant_menu" in food.tools()
    flags = [r["sponsored"] for r in out]
    assert flags == sorted(flags, reverse=True)
    assert all(i["is_veg"] or not s["veg"] for r in out for i in r["items"])
    n = len(food.calls)
    league.backlog_restaurants("ananya")
    assert len(food.calls) == n                                       # the second look costs no Swiggy calls


def test_backlog_order_revives_last_week(food):
    before = league.register("ananya")
    assert before["at_risk"] and before["backlogs"]["left"] == 1 and before["badge"]["name"] == "Silver"
    with pytest.raises(students.Invalid, match="never ordered"):
        orders.place("ananya", "r102", [{"menu_item_id": "r102-1"}], "backlog")
    res = orders.place("ananya", "r202", [{"menu_item_id": "r202-1"}], "backlog")["attendance"]
    assert res["at_risk"] is None and res["streak"] == 8 and res["backlogs"]["left"] == 0
    assert res["this_week"]["orders"] == 1                            # it counts for last week, not this one
    assert res["streak_orders"] == before["streak_orders"] + 2         # the Backlog order, plus Monday's that was on hold
    assert next(w for w in res["register"] if w["status"] == "saved")["coupon_rs"] == 35


def test_referral_revives_only_after_the_friend_orders(food):
    with pytest.raises(students.Invalid, match="college email"):
        league.refer_friend("ananya", "Meera", "meera@gmail.com")
    res = league.refer_friend("ananya", "Meera", "meera@college.ac.in")
    assert res["at_risk"]["referral"]["friend_name"] == "Meera" and res["streak"] == 7
    res = league.friend_ordered("ananya", res["at_risk"]["referral"]["id"])
    assert res["at_risk"] is None and res["streak"] == 8
    assert res["streak_orders"] == 17                                 # Monday's order comes off hold; the friend's order is the friend's


def test_streak_and_badges_go_if_the_week_is_not_revived(food):
    clock.advance(days=7)
    res = league.register("ananya")
    assert (res["streak"], res["badge"], res["backlogs"]["left"]) == (0, None, 2)
    silver = [r for r in res["rewards"] if r["title"] == "Silver badge"]
    assert len(silver) == 1                                           # a reward already earned is kept


def test_a_demo_left_open_overnight_changes_nothing(food, monkeypatch):
    before, at, real = league.register("riya"), clock.now(), time.time()
    monkeypatch.setattr(time, "time", lambda: real + 11 * 3600)
    assert clock.now() == at and league.register("riya")["run"]["days"] == before["run"]["days"] == 9
    assert clock.advance(hours=3) == at + timedelta(hours=3)          # only a demo control moves it


def test_missing_a_day_restarts_only_the_run(food):
    clock.advance(days=1)
    res = league.register("riya")
    assert res["run"]["days"] == 0 and res["run"]["best"] == 9
    assert res["streak"] == 4 and res["badge"]["name"] == "Bronze"


# ------------------------------------------------------------------ Meal Leave
def open_meals(sid: str, which: str = "this") -> list[dict]:
    return [m for d in tiffin.leave_week(sid, which)["days"] for m in d["meals"] if m["can_leave"] and m["open"]]


def test_leave_replacements_respect_budget_and_diet(food):
    keys = [m["key"] for m in open_meals("ananya")][:4]
    res = tiffin.leave_options("ananya", "this", keys, budget=119)
    assert [m["key"] for m in res["meals"]] == keys
    assert len({m["pick"]["restaurant_id"] for m in res["meals"]}) == 4   # variety first
    for m in res["meals"]:
        for c in [m["pick"], *m["alternatives"]]:
            assert c["is_veg"] and round(c["menu_price"] * 0.9) <= 119
            assert c["restaurant_id"] in catalog.PARTNER_IDS
            assert c["price_rs"] == round(round(c["menu_price"] * 0.9) * 0.95)  # Silver: 5% more off


def test_leave_is_booked_together_and_the_mess_gets_the_count(food):
    wed = [m["key"] for m in open_meals("riya")][:2]
    before = {m["meal"]: m["plates"] for m in ops.night_before()["messes"][3]["meals"]}
    picks = tiffin.leave_options("riya", "this", wed)["meals"]
    food.calls.clear()
    res = tiffin.leave_book("riya", "this", [{"key": m["key"], "item_id": m["pick"]["item_id"]} for m in picks])
    assert res["booked"] == 2 and res["confirmed"]
    assert res["league"]["weeks_completed"] == 1 and res["league"]["badge_reached"] == "Silver"
    assert food.tools() == ["update_food_cart", "get_food_cart", "flush_food_cart"] * res["restaurants"]
    after = {m["meal"]: m["plates"] for m in ops.night_before()["messes"][3]["meals"]}
    assert {k: before[k] - after[k] for k in after} == {"lunch": 1, "dinner": 1}
    with pytest.raises(students.Invalid, match="already have"):
        tiffin.leave_book("riya", "this", [{"key": wed[0], "item_id": picks[0]["pick"]["item_id"]}])


def test_two_tiffin_meals_complete_the_week_and_each_day_feeds_the_run(food):
    orders.place("riya", "r108", RAJMA)                               # today, so the Run is at 10
    keys = ["2-dinner", "3-dinner"]
    picks = tiffin.leave_options("riya", "this", keys)["meals"]
    tiffin.leave_book("riya", "this", [{"key": m["key"], "item_id": m["pick"]["item_id"]} for m in picks])
    assert league.register("riya")["streak_orders"] == 15             # booked is not delivered
    clock.advance(days=2, hours=3)                                    # Thursday 9 pm
    res = league.register("riya")
    assert res["streak_orders"] == 17 and res["run"]["days"] == 12
    assert sum(i["kind"] == "tiffin" for i in res["this_week"]["items"]) == 2


def test_leave_refused_when_swiggys_price_moved(food, monkeypatch):
    key = open_meals("arjun")[0]["key"]
    pick = tiffin.leave_options("arjun", "this", [key])["meals"][0]["pick"]
    monkeypatch.setitem(catalog.ITEM_BY_ID[pick["item_id"]], "price", 400)
    money = tiffin.wallet("arjun")["available_rs"]
    with pytest.raises(students.Invalid, match="now costs ₹400 on Swiggy"):
        tiffin.leave_book("arjun", "this", [{"key": key, "item_id": pick["item_id"]}])
    assert tiffin.wallet("arjun")["available_rs"] == money


def test_leave_closes_at_nine_the_night_before(food):
    picks = tiffin.leave_options("riya", "this", ["2-lunch"])["meals"]
    clock.advance(hours=3)                                            # 9 pm on Tuesday
    with pytest.raises(students.Invalid, match="closed at 9 pm"):
        tiffin.leave_book("riya", "this", [{"key": "2-lunch", "item_id": picks[0]["pick"]["item_id"]}])


def test_one_student_adds_the_menu_for_the_whole_hostel(food):
    assert tiffin.leave_week("riya", "next")["menu_status"] == "missing"
    menus.copy_last_week("arjun", "next")
    week = tiffin.leave_week("riya", "next")
    assert week["menu_status"] == "ready" and week["menu_by"] == "Arjun Mehta"
    lauki = next(m for m in week["days"][0]["meals"] if m["meal"] == "lunch")
    assert "Lauki Chana Dal" in lauki["dishes"] and lauki["likely_skip"] and lauki["open"]
    with pytest.raises(students.Invalid, match="for hostels"):
        menus.save_week("dev", "next", [{}] * 7, "typed")


# ------------------------------------------------------------------ Full Tiffin
FULL = {"restaurant_id": "r106", "period": "week", "lunch_days": list(range(7)), "dinner_days": list(range(7)), "dinner_slot": "dinner_10pm"}


def test_full_tiffin_has_one_clear_price(food):
    q = tiffin.full_quote("dev", FULL)
    assert q["meals"] == 14 and q["total_rs"] == 14 * q["rate_rs"] and q["rate_rs"] == 123
    assert q["league"] == {"weeks_completed": 2, "run_days": 7, "badge_reached": "Silver"}
    month = tiffin.full_quote("dev", FULL | {"period": "month"})
    assert month["meals"] == 56 and month["rate_rs"] == q["rate_rs"]


def test_full_tiffin_menu_choice_and_days(food):
    q = tiffin.full_quote("dev", FULL | {"lunch_days": [], "dinner_days": [0, 2, 4], "menu": {"2-dinner": "r106-3"}})
    assert q["meals"] == 3 and {m["key"] for m in q["menu"]} == {"0-dinner", "2-dinner", "4-dinner"}
    assert next(m for m in q["menu"] if m["key"] == "2-dinner")["item_name"] == "Paneer Thali"
    with pytest.raises(students.Invalid, match="at least one meal"):
        tiffin.full_quote("dev", FULL | {"lunch_days": [], "dinner_days": []})


def test_every_badge_makes_full_tiffin_cheaper(food):
    rates = {sid: next(p for p in tiffin.full_partners(sid)["partners"] if p["id"] == "r106")["rate_rs"] for sid in ("dev", "riya", "ananya", "rohan")}
    assert rates == {"dev": 123, "riya": round(123 * 0.97), "ananya": round(123 * 0.95), "rohan": round(123 * 0.93)}


def test_skip_before_the_cutoff_and_the_meal_is_free(food):
    tiffin.full_book("dev", FULL)
    start = tiffin.wallet("dev")
    assert start["balance_rs"] == 2000 and start["held_rs"] == 14 * 123 and start["available_rs"] == 2000 - 14 * 123
    first, second, third = tiffin.current("dev")["ahead"][:3]
    tiffin.change_meal("dev", first["id"], "skip")
    assert tiffin.wallet("dev")["available_rs"] == start["available_rs"] + 123
    clock.advance(hours=3)                                            # 9 pm: Wednesday is final
    assert tiffin.wallet("dev")["balance_rs"] == 2000 - 123           # only Wednesday dinner is charged
    with pytest.raises(students.Invalid, match="9 pm cut-off"):
        tiffin.change_meal("dev", second["id"], "skip")
    swap = tiffin.swap_options("dev", third["id"])
    assert swap["same_price"] and all(o["restaurant_name"] == "Ghar Ki Thali" for o in swap["options"])
    changed = tiffin.change_meal("dev", third["id"], "swap", swap["options"][0]["item_id"])["meal"]
    assert changed["item_name"] == swap["options"][0]["name"] and changed["price_rs"] == 123


def test_tiffin_needs_money_in_the_wallet(food):
    with pytest.raises(students.Invalid, match="to your Tiffin wallet"):
        tiffin.full_book("dev", FULL | {"period": "month"})
    assert tiffin.current("dev")["plans"] == []


# ------------------------------------------------------------------ ops numbers
def test_night_before_counts_add_up(food):
    n = ops.night_before()
    assert not n["final"] and len(n["messes"]) == 4
    assert all(m["plates"] + m["on_leave"] == x["residents"] for x in n["messes"] for m in x["meals"])
    booked = db.one("SELECT COUNT(*) AS n FROM plan_meals WHERE skipped = 0 AND meal_date = ?", (n["date"],))["n"]
    assert n["tiffin_meals"] == booked == sum(line["count"] for t in n["restaurants"] for line in t["lines"])
    clock.advance(hours=3)
    assert ops.night_before()["final"]


def test_economics_prices_the_ladder_from_the_rules(food):
    e = {p["key"]: p for p in ops.economics()["patterns"]}
    assert e["steady"]["face_rs"] == 15 + 20 + 25 + 30 + 35 * 5 + 30 + 60
    assert e["run"]["face_rs"] == 15 + 20 + 25 + 30 + 210 + 370
    assert all(p["pays"] for p in e.values()) and rules.REWARD_COFUND_PCT == 0   # every pattern pays back on Swiggy's money alone
    assert not any(p["pays"] for p in ops.economics(redemption_pct=100)["patterns"])   # if every reward were used, it would not
    assert all(t["discount_rs"] <= t["contribution_rs"] for t in ops.economics()["tiffin"])


def test_pilot_replays_the_real_engine():
    r = pilot.report()
    assert r["simulated"] and r["stop_rule"]["limit"] == rules.STOP_RULE_RS_PER_EXTRA_ORDER == 17.3
    assert {m["key"] for m in r["metrics"]} == set(rules.PILOT_TARGETS)


# ------------------------------------------------------------------ Swiggy unavailable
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


@pytest.fixture()
def go_live(food, monkeypatch):
    import dataclasses

    from app.config import settings
    from app.mcp import client as mcp

    def start(client):
        monkeypatch.setattr(swiggy, "settings", dataclasses.replace(settings, mcp_mode="live"))  # settings is frozen
        monkeypatch.setattr(mcp, "get", lambda server: client)
        monkeypatch.setattr(mcp, "address_id", lambda: "addr-1")
        swiggy.clear_cache()
        db.kv_set("swiggy_cooldown_until", 0)
        return client

    yield start
    db.kv_set("swiggy_cooldown_until", 0)


def test_live_shapes_unwrap_top_level_and_null_data():
    assert swiggy.data_of({"restaurants": [1]}) == {"restaurants": [1]}       # live: results at the top level
    assert swiggy.data_of({"data": {"items": [2]}}) == {"items": [2]}         # simulator: wrapped in data
    assert swiggy.data_of({"statusCode": 0, "data": None})["statusCode"] == 0  # empty live cart
    view = {"items": [{"menu_item_id": 155, "subtotal": 120}], "pricing": {"item_total": 120}}
    line = swiggy.cart_line(view, "155")                                       # live ids are ints; ours are strings
    assert line and swiggy.line_price(line, view) == 120


def test_rate_limit_falls_back_to_sample_then_pauses_calls(go_live):
    busy = go_live(_BusySwiggy(busy=99))
    box = swiggy.begin_request()
    assert swiggy.search_dishes("dosa", veg=True) and box["source"] == "sample"
    assert swiggy.cooldown_left() > 0 and busy.calls == 1
    swiggy.search_dishes("thali", veg=True)
    assert busy.calls == 1                                # cooling down: Swiggy isn't called again


def test_saved_results_outlive_a_rate_limit(go_live):
    client = go_live(_BusySwiggy(busy=0))
    assert swiggy.search_dishes("dosa", veg=True)[0]["name"] == "Live Dosa"
    with db.tx() as c:  # make the saved result stale, then let Swiggy rate-limit us
        c.execute("UPDATE mcp_cache SET saved_at = saved_at - 86400")
    client.busy, client.calls = 99, 0
    box = swiggy.begin_request()
    assert swiggy.search_dishes("dosa", veg=True)[0]["name"] == "Live Dosa"
    assert box["source"] == "saved" and "saved_at" in box
    view = swiggy.price_cart("x1", [{"menu_item_id": "900", "quantity": 2}])  # priced from the saved price
    assert view["estimated"] and view["pricing"]["item_total"] == 240


def test_seven_days_is_the_whole_backlog_window(food):
    deadline = league.register("ananya")["at_risk"]["deadline"]
    clock.set_now(clock.now() + timedelta(days=5, hours=5))           # Sunday 11 pm, an hour before it closes
    assert league.register("ananya")["at_risk"]["deadline"] == deadline
    clock.advance(hours=2)
    assert league.register("ananya")["at_risk"] is None
