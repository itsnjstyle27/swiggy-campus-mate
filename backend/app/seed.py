"""Demo world: one pilot campus, four hostels, five named personas and a
simulated population of 1,200 residents (for the forecast and ratings).

Personas are written so the 2-3 minute video can show every rule:
  Riya    Bronze, streak 7: one more good week is the Silver moment.
  Arjun   Riya's locked Proxy partner, Silver.
  Ananya  missed last week: the Backlog save flow.
  Rohan   Gold: 15% Mess Shield perk and 3 Backlogs.
  Kavya   brand new: onboarding and Student Rewards verification.
"""
from __future__ import annotations

import json
import random
from datetime import date, datetime, timedelta

import numpy as np

from . import clock, db
from .config import settings
from .domain import rules
from .domain.timeutil import week_start
from .mcp import catalog
from .ml import synth

HOSTELS = [("h1", "Hostel 1", "Gate A"), ("h2", "Hostel 2", "Gate B"), ("h3", "Hostel 3", "Gate C"), ("h4", "Hostel 4", "Gate D")]
POP_PER_HOSTEL = 300


def _dt(d: date, h: int, m: int = 0) -> str:
    return datetime(d.year, d.month, d.day, h, m).isoformat()


def is_seeded() -> bool:
    return bool(db.one("SELECT 1 AS x FROM students LIMIT 1"))


def write_menu(c, hostel_id: str, ws: date, menu: list[dict], by: str) -> None:
    for day, meals in enumerate(menu):
        for meal, dishes in meals.items():
            c.execute("INSERT OR REPLACE INTO mess_menus(hostel_id, week_start, day, meal, dishes, updated_by, updated_at) "
                      "VALUES (?,?,?,?,?,?,?)", (hostel_id, ws.isoformat(), day, meal, json.dumps(dishes), by,
                                                 clock.now().isoformat()))


def _app_order(c, sid: str, when: str, rid: str, amount: float, purpose: str = "regular") -> None:
    r = catalog.RESTAURANT_BY_ID[rid]
    item = next(i for i in catalog.ITEMS if i["restaurantId"] == rid)
    c.execute("INSERT INTO orders(student_id, placed_at, restaurant_id, restaurant_name, amount_rs, source, items, purpose) "
              "VALUES (?,?,?,?,?,?,?,?)", (sid, when, rid, r["name"], amount, "app",
                                           json.dumps([{"name": item["name"], "quantity": 1}]), purpose))


def _plan_meal(c, sid: str, d: date, meal: str, rid_item: str, badge_pct: int, rating: int | None = None, skipped: bool = False) -> None:
    it = catalog.ITEM_BY_ID[rid_item]
    ws = week_start(d).isoformat()
    c.execute("INSERT OR IGNORE INTO plans(student_id, week_start, created_at) VALUES (?,?,?)", (sid, ws, _dt(week_start(d) - timedelta(days=2), 18)))
    pid = c.execute("SELECT id FROM plans WHERE student_id = ? AND week_start = ?", (sid, ws)).fetchone()["id"]
    after = round(it["price"] * 0.9)
    price = round(after * (1 - badge_pct / 100))
    slot = rules.DEFAULT_SLOT_FOR_MEAL[meal]
    c.execute("INSERT OR IGNORE INTO plan_meals(plan_id, student_id, meal_date, meal, slot, restaurant_id, restaurant_name, item_id, "
              "item_name, is_veg, menu_price, price_rs, badge_pct, rating, reasons, created_at, skipped) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
              (pid, sid, d.isoformat(), meal, slot, it["restaurantId"], it["restaurantName"], it["id"], it["name"],
               int(it["isVeg"]), it["price"], price, badge_pct, None if skipped else rating, "[]", _dt(week_start(d) - timedelta(days=2), 18), int(skipped)))


def seed(force: bool = False) -> None:
    if is_seeded() and not force:
        return
    rng = np.random.default_rng(settings.seed)
    pyr = random.Random(settings.seed)
    now = clock.now()
    W0 = week_start(now)

    def W(n: int) -> date:
        return W0 + timedelta(weeks=n)

    with db.tx() as c:
        for t in ("mcp_calls", "wallet_topups", "plan_meals", "plans", "dish_ratings", "menu_edits", "mess_menus", "rewards",
                  "referrals", "backlogs", "proxies", "orders", "students", "hostels"):
            c.execute(f"DELETE FROM {t}")

        for hid, name, gate in HOSTELS:
            c.execute("INSERT INTO hostels(id, name, gate, residents, in_programme) VALUES (?,?,?,?,1)", (hid, name, gate, POP_PER_HOSTEL))

        # Hostel dish ratings (weekly in-app rating, simulated)
        for hi, (hid, _, _) in enumerate(HOSTELS):
            for dish, (n, mean) in synth.dish_ratings(np.random.default_rng(settings.seed + hi)).items():
                c.execute("INSERT INTO dish_ratings(hostel_id, dish, n, mean) VALUES (?,?,?,?)", (hid, dish, n, mean))

        # Mess menus: last week and this week uploaded by residents; next week not yet.
        for hi, (hid, _, _) in enumerate(HOSTELS):
            for wk in (-1, 0):
                write_menu(c, hid, W(wk), synth.hostel_menu(hi, wk % 2), by="arjun" if hid == "h4" else "resident")

        # Simulated population
        pop = synth.sample_students(rng, POP_PER_HOSTEL * len(HOSTELS))
        for i, s in enumerate(pop):
            hid = HOSTELS[i // POP_PER_HOSTEL][0]
            c.execute("INSERT INTO students(id, name, email, hostel_id, verified, is_demo, veg, budget_max, max_meals_per_week, dislikes, "
                      "cuisines, skip_propensity, enrolled_week, orders_last_month, onboarded, created_at) VALUES "
                      "(?,?,?,?,1,0,?,?,3,?,?,?,?,?,1,?)",
                      (f"p{i:04d}", f"Resident {i + 1}", None, hid, int(s["veg"]), 149, json.dumps(s["dislikes"]),
                       json.dumps(s["cuisines"]), s["skip_propensity"], W(-4).isoformat(), s["orders_last_month"], now.isoformat()))

        # Population bookings for this week and next (so the partner forecast has real "booked" counts)
        partner_items = [i for i in catalog.ITEMS if catalog.RESTAURANT_BY_ID[i["restaurantId"]]["partner"]
                         and 99 <= round(i["price"] * 0.9) <= 149]
        veg_items = [i for i in partner_items if i["isVeg"]]
        for i, s in enumerate(pop):
            if pyr.random() > 0.22:  # ~22% of residents subscribe in a given week
                continue
            sid = f"p{i:04d}"
            for wk in (0, 1):
                for _ in range(pyr.choice([1, 2, 2, 3])):
                    d = W(wk) + timedelta(days=pyr.randrange(7))
                    meal = pyr.choice(["lunch", "dinner", "dinner"])
                    it = pyr.choice(veg_items if s["veg"] else partner_items)
                    _plan_meal(c, sid, d, meal, it["id"], 0, rating=pyr.choice([3, 4, 4, 4, 5, 5]) if wk == 0 else None,
                               skipped=wk == 0 and pyr.random() < 0.08)

        # ---------------- Personas
        personas = [
            ("riya", "Riya Sharma", "riya.sharma@college.edu", "h4", 0, ["lauki", "karela", "tinda"], ["North Indian", "South Indian", "Rolls"], 0.18, -7),
            ("arjun", "Arjun Mehta", "arjun.mehta@college.edu", "h4", 0, ["karela", "soya"], ["Biryani", "Chinese", "North Indian"], 0.12, -9),
            ("ananya", "Ananya Iyer", "ananya.iyer@college.edu", "h2", 1, ["baingan", "kaddu", "upma"], ["South Indian", "Healthy"], 0.2, -6),
            ("rohan", "Rohan Das", "rohan.das@college.edu", "h1", 0, ["lauki", "arbi"], ["Bengali", "Biryani", "Rolls"], 0.15, -14),
            ("kavya", "Kavya Reddy", None, "h3", 1, [], [], 0.15, 0),
        ]
        for sid, name, email, hid, veg, dis, cui, skip, enr in personas:
            c.execute("INSERT INTO students(id, name, email, hostel_id, verified, is_demo, veg, budget_max, max_meals_per_week, dislikes, "
                      "cuisines, skip_propensity, enrolled_week, orders_last_month, onboarded, created_at) VALUES "
                      "(?,?,?,?,?,1,?,149,3,?,?,?,?,2,?,?)",
                      (sid, name, email, hid, int(sid != "kavya"), veg, json.dumps(dis), json.dumps(cui), skip,
                       W(enr).isoformat() if sid != "kavya" else None, int(sid != "kavya"), now.isoformat()))
        since = (now - timedelta(days=60)).isoformat()
        c.execute("UPDATE students SET partner_id = 'arjun', partner_since = ? WHERE id = 'riya'", (since,))
        c.execute("UPDATE students SET partner_id = 'riya', partner_since = ? WHERE id = 'arjun'", (since,))

        # Riya: weeks -7..-4 two Mess Shield meals; -3 one order + Proxy; -2 exams, one order;
        # -1 Backlog (new restaurant) + two orders; this week one order so far.
        for k, wk in enumerate(range(-7, -3)):
            _plan_meal(c, "riya", W(wk) + timedelta(days=1), "dinner", ["r106-1", "r108-1", "r102-2", "r105-1"][k], 0, rating=5)
            _plan_meal(c, "riya", W(wk) + timedelta(days=3), "lunch", ["r101-1", "r106-2", "r108-2", "r102-1"][k], 0, rating=4)
        _app_order(c, "riya", _dt(W(-3) + timedelta(days=2), 21), "r105", 230)
        c.execute("INSERT INTO proxies(week_start, borrower_id, lender_id, created_at) VALUES (?,?,?,?)",
                  (W(-3).isoformat(), "riya", "arjun", _dt(W(-3) + timedelta(days=6), 20)))
        _app_order(c, "riya", _dt(W(-2) + timedelta(days=4), 22), "r101", 210)
        _app_order(c, "riya", _dt(W(-1) + timedelta(days=1), 20), "r104", 185, purpose="backlog")
        c.execute("INSERT INTO backlogs(student_id, saves_week, method, ref, created_at) VALUES (?,?,?,?,?)",
                  ("riya", W(-2).isoformat(), "new_restaurant", "r104", _dt(W(-1) + timedelta(days=1), 20)))
        _app_order(c, "riya", _dt(W(-1) + timedelta(days=2), 13), "r106", 160)
        _app_order(c, "riya", _dt(W(-1) + timedelta(days=5), 21), "r102", 175)
        if now > datetime.combine(W0, datetime.min.time()) + timedelta(hours=10):
            _app_order(c, "riya", _dt(W0, 9) if now.weekday() == 0 else _dt(W0, 20), "r108", 165)

        # Arjun: 9 weeks; lent Riya one order in week -3, so he ordered 3 that week.
        for wk in range(-9, 0):
            n = 3 if wk == -3 else 2
            for j in range(n):
                _app_order(c, "arjun", _dt(W(wk) + timedelta(days=1 + 2 * j), 20), ["r103", "r104", "r110"][j], 220)
        if now.weekday() >= 1 or now.hour >= 21:
            _app_order(c, "arjun", _dt(W0, 20, 30), "r103", 240)
            _app_order(c, "arjun", _dt(W0, 21, 0), "r110", 190)
            _app_order(c, "arjun", _dt(W0, 21, 30), "r104", 175)  # a spare order he can lend Riya

        # Ananya: 5 good weeks then missed last week (1 order). Bronze, at risk now.
        for wk in range(-6, -1):
            for j in range(2):
                _app_order(c, "ananya", _dt(W(wk) + timedelta(days=2 + 3 * j), 13), ["r102", "r107"][j], 180)
        _app_order(c, "ananya", _dt(W(-1) + timedelta(days=3), 13), "r102", 170)

        # Rohan: 14 weeks of 2+ orders -> Gold.
        for wk in range(-14, 0):
            for j in range(2):
                _app_order(c, "rohan", _dt(W(wk) + timedelta(days=1 + 3 * j), 20), ["r110", "r103"][j], 200)

        for sid, amt in (("riya", 600), ("arjun", 400), ("ananya", 500), ("rohan", 800)):
            c.execute("INSERT INTO wallet_topups(student_id, amount_rs, created_at, note) VALUES (?,?,?,?)",
                      (sid, amt, (now - timedelta(days=50)).isoformat(), "Opening top-up (simulated UPI)"))
        # Riya's past Mess Shield meals were paid from the wallet: top up to cover them
        c.execute("INSERT INTO wallet_topups(student_id, amount_rs, created_at, note) VALUES (?,?,?,?)",
                  ("riya", 1000, (now - timedelta(days=52)).isoformat(), "Top-up (simulated UPI)"))

    # Badges earned before today are old news: issue them and mark them seen.
    from .services import attendance
    for sid in ("riya", "arjun", "ananya", "rohan"):
        attendance.register(sid)
        attendance.mark_rewards_seen(sid)
