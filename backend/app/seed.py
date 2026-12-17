"""Demo world: one pilot campus with four hostels, a PG lane and a day-scholar
pick-up point, five named students and a simulated population of 1,400.

The campus clock starts on a Tuesday at 6 pm, so the demo is the same every time.
Each named student is written to show one part of the League:

  Riya    hostel. 14 orders, 4-week streak, 9-day Run. Her next order completes
          streak week 5, the Silver badge and Run day 10 together.
  Dev     PG resident with no mess: Full Tiffin.
  Ananya  hostel. Missed last week and has one Backlog left.
  Rohan   hostel. Gold. Proxy can fill the week, but not the Run.
  Kavya   brand new: sign-up and Student Rewards verification.
"""
from __future__ import annotations

import hashlib
import json
import math
import random
from datetime import date, datetime, time, timedelta
from pathlib import Path

import numpy as np

from . import clock, db
from .config import settings
from .domain import rules
from .domain.timeutil import week_start
from .mcp import catalog
from .ml import recommender, synth
from .ml.dishes import normalize

DROP_POINTS = [  # id, name, gate, kind, residents
    ("h1", "Hostel 1", "Gate A", "hostel", 300), ("h2", "Hostel 2", "Gate B", "hostel", 300),
    ("h3", "Hostel 3", "Gate C", "hostel", 300), ("h4", "Hostel 4", "Gate D", "hostel", 300),
    ("pg1", "College Road PGs", "PG lane", "pg", 120), ("day1", "Day scholars", "Main Gate", "day", 80),
]
TABLES = ("mcp_calls", "wallet_topups", "plan_meals", "tiffin_plans", "dish_ratings", "menu_edits", "mess_menus", "rewards",
          "referrals", "backlogs", "proxies", "orders", "students", "hostels")


def demo_start() -> datetime:
    """Tuesday 6 pm of the current real week."""
    return datetime.combine(week_start(clock.real_now_ist()) + timedelta(days=1), time(18, 0))


def _version() -> str:
    """Changes with the reward values or the demo campus, so a demo built on old rules is rebuilt at the next start."""
    rewards = [rules.STREAK_COUPONS_RS, rules.STREAK_COUPON_CAP_RS, rules.BADGES, rules.RUN_BONUSES]
    return hashlib.sha256((repr(rewards) + Path(__file__).read_text(encoding="utf-8")).encode()).hexdigest()[:12]


def is_seeded() -> bool:
    return bool(db.one("SELECT 1 AS x FROM students LIMIT 1")) and db.kv_get("seed_version") == _version()


def _dt(d: date, h: int, m: int = 0) -> str:
    return datetime(d.year, d.month, d.day, h, m).isoformat()


def _write_menu(c, hostel_id: str, ws: date, menu: list[dict], by: str) -> None:
    for day, meals in enumerate(menu):
        for meal, dishes in meals.items():
            c.execute("INSERT INTO mess_menus(hostel_id, week_start, day, meal, dishes, updated_by, updated_at) VALUES (?,?,?,?,?,?,?)",
                      (hostel_id, ws.isoformat(), day, meal, json.dumps(dishes), by, _dt(ws, 9)))


def _order(c, sid: str, d: date, rid: str, hour: int = 20, purpose: str = "regular") -> None:
    item = next(i for i in catalog.ITEMS if i["restaurantId"] == rid)
    paid = round(item["price"] * 1.05 + (0 if item["price"] >= 149 else 25), 2)        # taxes and delivery, as the simulator charges
    c.execute("INSERT INTO orders(student_id, placed_at, restaurant_id, restaurant_name, amount_rs, items, purpose, paid_rs) VALUES (?,?,?,?,?,?,?,?)",
              (sid, _dt(d, hour, 15), rid, item["restaurantName"], item["price"],
               json.dumps([{"id": item["id"], "name": item["name"], "quantity": 1, "price": item["price"], "veg": item["isVeg"]}]), purpose, paid))


def _tiffin(c, sid: str, mode: str, meals: list[dict], badge_pct: int = 0, rate: float | None = None) -> None:
    """One booking. meals: [{date, meal, item, instead_of?, rating?, skipped?}]"""
    if not meals:
        return
    rows = []
    for m in meals:
        it = catalog.ITEM_BY_ID[m["item"]]
        price = rate if rate is not None else recommender.price_for(it["price"], badge_pct)[1]
        rows.append((m, it, price))
    lo, hi = min(m["date"] for m in meals), max(m["date"] for m in meals)
    made = _dt(lo - timedelta(days=1), 19)
    full = mode == "full"
    pid = c.execute("INSERT INTO tiffin_plans(student_id, mode, period, restaurant_id, restaurant_name, starts, ends, meals, rate_rs, total_rs, "
                    "badge_pct, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                    (sid, mode, "week" if full else None, rows[0][1]["restaurantId"] if full else None, rows[0][1]["restaurantName"] if full else None,
                     lo.isoformat(), hi.isoformat(), len(rows), rate, sum(r[2] for r in rows), badge_pct, made)).lastrowid
    for m, it, price in rows:
        c.execute("INSERT OR IGNORE INTO plan_meals(plan_id, student_id, mode, instead_of, meal_date, meal, slot, restaurant_id, restaurant_name, "
                  "item_id, item_name, is_veg, menu_price, price_rs, badge_pct, rating, skipped, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                  (pid, sid, mode, json.dumps(m.get("instead_of", [])), m["date"].isoformat(), m["meal"],
                   m.get("slot") or rules.DEFAULT_SLOT_FOR_MEAL[m["meal"]], it["restaurantId"], it["restaurantName"], it["id"], it["name"],
                   int(it["isVeg"]), it["price"], price, badge_pct, m.get("rating"), int(m.get("skipped", False)), made))


def _pull(dishes: list[str]) -> float:
    """How strongly a mess meal pushes students to take leave: the worse its weakest main, the stronger."""
    mains = [d for d in dishes if normalize(d) not in synth.STAPLES] or dishes
    return math.exp(1.6 * (3.4 - min(synth.DISH_QUALITY.get(normalize(d), 3.3) for d in mains)))


def _population(c, W, now: datetime) -> None:
    """1,400 simulated students and their Tiffin bookings for last week, this week and next."""
    rng, pyr = np.random.default_rng(settings.seed), random.Random(settings.seed)
    dishes = [i for i in catalog.ITEMS if i["restaurantId"] in catalog.PARTNER_IDS and recommender.in_band(i["price"])]
    by_partner = {rid: [i for i in dishes if i["restaurantId"] == rid] for rid in catalog.PARTNER_IDS}
    sample = iter(synth.sample_students(rng, sum(p[4] for p in DROP_POINTS)))
    n = 0
    for hi, (hid, _, _, kind, residents) in enumerate(DROP_POINTS):
        slots = {}
        for wk in (-1, 0, 1):
            menu = synth.hostel_menu(hi, wk % 2)
            opts = [(d, m, menu[d][m]) for d in range(7) for m in rules.TIFFIN_MEALS]
            slots[wk] = (opts, [_pull(x[2]) for x in opts])
        for _ in range(residents):
            s, sid = next(sample), f"p{n:04d}"
            n += 1
            c.execute("INSERT INTO students(id, name, hostel_id, verified, is_demo, veg, dislikes, cuisines, skip_propensity, enrolled_week, "
                      "orders_last_month, onboarded, created_at) VALUES (?,?,?,1,0,?,?,?,?,?,?,1,?)",
                      (sid, f"Student {n}", hid, int(s["veg"]), json.dumps(s["dislikes"]), json.dumps(s["cuisines"]), s["skip_propensity"],
                       W(-4).isoformat(), s["orders_last_month"], now.isoformat()))
            if kind == "hostel":
                if pyr.random() > 0.24:            # about a quarter of residents take Meal Leave
                    continue
                for wk in (-1, 0, 1):
                    opts, weights = slots[wk]
                    picks = {(d, m): mess for d, m, mess in pyr.choices(opts, weights, k=pyr.choice([1, 2, 2, 3] if wk < 1 else [0, 1, 1]))}
                    mine = [i for i in dishes if i["isVeg"]] if s["veg"] else dishes
                    _tiffin(c, sid, "leave", [{"date": W(wk) + timedelta(days=d), "meal": m, "item": pyr.choice(mine)["id"], "instead_of": mess,
                                               "rating": pyr.choice([3, 4, 4, 4, 5, 5]) if W(wk) + timedelta(days=d) < now.date() else None,
                                               "skipped": pyr.random() < 0.07} for (d, m), mess in sorted(picks.items())])
            elif pyr.random() < 0.35:              # no mess: a weekly Full Tiffin plan with one partner
                rid = pyr.choice(catalog.PARTNER_IDS)
                mine = [i for i in by_partner[rid] if i["isVeg"] or not s["veg"]]
                if len(mine) < rules.FULL_TIFFIN_MIN_DISHES:
                    continue
                rate = round(sum(recommender.price_for(i["price"], 0)[0] for i in by_partner[rid]) / len(by_partner[rid]))
                which = pyr.choice([("dinner",), ("lunch", "dinner")])
                for wk in (-1, 0):
                    _tiffin(c, sid, "full", [{"date": W(wk) + timedelta(days=d), "meal": m, "item": mine[(d + (m == "dinner")) % len(mine)]["id"],
                                              "rating": pyr.choice([3, 4, 4, 4, 5, 5]) if W(wk) + timedelta(days=d) < now.date() else None,
                                              "skipped": pyr.random() < 0.07} for d in range(7) for m in which], rate=rate)


def _named_students(c, W, now: datetime) -> None:
    def day(week: int, weekday: int) -> date:
        return W(week) + timedelta(days=weekday)

    people = [  # id, name, drop point, veg, dislikes, cuisines, skip propensity, enrolled week, opening wallet
        ("riya", "Riya Sharma", "h4", 0, ["lauki", "karela", "tinda"], ["North Indian", "South Indian", "Rolls"], 0.18, -4, 1000),
        ("dev", "Dev Malhotra", "pg1", 0, ["baingan"], ["North Indian", "Biryani", "Thali"], 0.15, -1, 2000),
        ("ananya", "Ananya Iyer", "h2", 1, ["baingan", "kaddu", "upma"], ["South Indian", "Healthy"], 0.2, -8, 500),
        ("rohan", "Rohan Das", "h1", 0, ["lauki", "arbi"], ["Bengali", "Biryani", "Rolls"], 0.15, -9, 800),
        ("kavya", "Kavya Reddy", "h3", 1, [], [], 0.15, None, 0),
        ("arjun", "Arjun Mehta", "h4", 0, ["karela", "soya"], ["Biryani", "Chinese", "North Indian"], 0.12, -6, 400),
        ("sara", "Sara Khan", "h1", 0, ["tinda"], ["North Indian", "Rolls"], 0.12, -6, 400),
    ]
    for sid, name, hid, veg, dis, cui, skip, enrolled, money in people:
        new = enrolled is None
        c.execute("INSERT INTO students(id, name, email, hostel_id, verified, is_demo, veg, dislikes, cuisines, skip_propensity, enrolled_week, "
                  "orders_last_month, onboarded, created_at) VALUES (?,?,?,?,?,1,?,?,?,?,?,2,?,?)",
                  (sid, name, None if new else f"{name.lower().replace(' ', '.')}@college.ac.in", hid, int(not new), veg, json.dumps(dis),
                   json.dumps(cui), skip, None if new else W(enrolled).isoformat(), int(not new), now.isoformat()))
        if money:
            c.execute("INSERT INTO wallet_topups(student_id, amount_rs, created_at, note) VALUES (?,?,?,?)",
                      (sid, money, _dt(W(enrolled), 9), "Added (simulated UPI)"))
    since = (now - timedelta(days=60)).isoformat()
    for a, b in (("riya", "arjun"), ("rohan", "sara")):
        c.execute("UPDATE students SET partner_id = ?, partner_since = ? WHERE id = ?", (b, since, a))
        c.execute("UPDATE students SET partner_id = ?, partner_since = ? WHERE id = ?", (a, since, b))

    # Riya: 2 + 2 + 2 + 7 orders, then Monday's. The 9-day Run starts on the Sunday of week -2.
    for wk in (-4, -3):
        _order(c, "riya", day(wk, 2), "r105")
        _order(c, "riya", day(wk, 5), "r101")
    _order(c, "riya", day(-2, 2), "r106")
    _order(c, "riya", day(-2, 6), "r108")
    for d, rid in ((0, "r105"), (1, "r102"), (4, "r101"), (5, "r110"), (6, "r106")):
        _order(c, "riya", day(-1, d), rid)
    menu = synth.hostel_menu(3, 1)                  # Hostel 4's menu last week
    _tiffin(c, "riya", "leave", [
        {"date": day(-1, 2), "meal": "dinner", "item": "r106-2", "instead_of": menu[2]["dinner"], "rating": 5},
        {"date": day(-1, 3), "meal": "lunch", "item": "r108-2", "instead_of": menu[3]["lunch"], "rating": 4}],
        badge_pct=rules.BADGE_BY_KEY["bronze"].tiffin_pct)
    _order(c, "riya", day(0, 0), "r108")

    # Dev: joined last week.
    _order(c, "dev", day(-1, 3), "r103")
    _order(c, "dev", day(-1, 5), "r101")

    # Ananya: missed week -5 and revived it with a Backlog, then missed last week. Silver is at stake.
    for wk in (-8, -7, -6, -4, -3, -2):
        _order(c, "ananya", day(wk, 2), "r102", 13)
        _order(c, "ananya", day(wk, 5), "r107", 13)
    _order(c, "ananya", day(-2, 6), "r102", 13)
    _order(c, "ananya", day(-5, 3), "r102", 13)
    _order(c, "ananya", day(-4, 1), "r109", 20, purpose="backlog")
    c.execute("INSERT INTO backlogs(student_id, saves_week, method, ref, created_at) VALUES (?,?,?,?,?)",
              ("ananya", W(-5).isoformat(), "new_restaurant", "r109", _dt(day(-4, 1), 20, 15)))
    _order(c, "ananya", day(-1, 3), "r107", 13)
    _order(c, "ananya", day(0, 0), "r102", 13)

    # Rohan: Gold, with a 19-day Run from the Thursday of week -3.
    rota = ["r110", "r103", "r105", "r101"]
    for wk in range(-9, -3):
        _order(c, "rohan", day(wk, 1), rota[wk % 4])
        _order(c, "rohan", day(wk, 4), rota[(wk + 1) % 4])
    for n in range(19):
        _order(c, "rohan", day(0, 0) - timedelta(days=n), rota[n % 4])

    # Partners with orders to lend this week.
    for sid, rests in (("arjun", ["r103", "r104", "r110"]), ("sara", ["r101", "r105", "r106"])):
        for wk in range(-6, 0):
            _order(c, sid, day(wk, 1), rests[0])
            _order(c, sid, day(wk, 4), rests[1])
        for n, rid in enumerate(rests):
            _order(c, sid, day(0, n // 2), rid, 13 + 3 * (n % 2))


def reset() -> None:
    """Back to Tuesday 6 pm. Copies the fresh campus back from memory when this process has one, otherwise rebuilds it."""
    if settings.mcp_mode != "live" and db.restore_snapshot() and is_seeded() and clock.now() == demo_start():
        return                                      # live mode rebuilds instead: a copy would drop the Swiggy sign-in
    seed(force=True)


def seed(force: bool = False) -> None:
    if is_seeded() and not force:
        return
    now = clock.set_now(demo_start())
    w0 = week_start(now)

    def W(n: int) -> date:
        return w0 + timedelta(weeks=n)

    with db.tx() as c:
        for t in TABLES:
            c.execute(f"DELETE FROM {t}")
        for hi, (hid, name, gate, kind, residents) in enumerate(DROP_POINTS):
            c.execute("INSERT INTO hostels(id, name, gate, kind, residents) VALUES (?,?,?,?,?)", (hid, name, gate, kind, residents))
            if kind != "hostel":
                continue
            for dish, (n, mean) in synth.dish_ratings(np.random.default_rng(settings.seed + hi)).items():
                c.execute("INSERT INTO dish_ratings(hostel_id, dish, n, mean) VALUES (?,?,?,?)", (hid, dish, n, mean))
            # Last week and this week are up. Next week waits for a student to add it.
            for wk in (-1, 0):
                _write_menu(c, hid, W(wk), synth.hostel_menu(hi, wk % 2), by={"h4": "arjun", "h1": "sara"}.get(hid, "resident"))
        _population(c, W, now)
        _named_students(c, W, now)

    # Rewards earned before today: issue them, mark them seen, and mark the older coupons as spent.
    from .services import league
    for s in db.q("SELECT id FROM students WHERE is_demo = 1 AND onboarded = 1"):
        sid = s["id"]
        league.register(sid)
        league.mark_rewards_seen(sid)
        with db.tx() as c:
            c.execute("UPDATE rewards SET used_at = granted_at WHERE student_id = ? AND channel = 'food' AND id NOT IN "
                      "(SELECT id FROM rewards WHERE student_id = ? AND channel = 'food' ORDER BY granted_at DESC, id DESC LIMIT 1)", (sid, sid))
    db.kv_set("seed_version", _version())
    db.take_snapshot()
