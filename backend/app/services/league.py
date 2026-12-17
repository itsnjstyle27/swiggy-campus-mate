"""Swiggy Attendance service: builds a student's facts from the data store, runs the pure
engine, issues rewards, and handles Proxy, Backlog and partner actions with every rule
enforced server-side.
"""
from __future__ import annotations

import json
import secrets
from collections import defaultdict
from datetime import date, datetime, time, timedelta

from .. import clock, db
from ..config import settings
from ..domain import league as engine
from ..domain import rules
from ..domain.timeutil import drop_time, week_end_exclusive, week_start
from ..ml import recommender
from . import students, swiggy
from .students import Invalid

CHANNEL_NAME = {"food": "Swiggy Food", "food_free": "Swiggy Food", "instamart": "Instamart", "dineout": "Dineout", "gift": "Gift card"}


# ------------------------------------------------------------------ facts
def _day(iso: str) -> date:
    return date.fromisoformat(iso[:10])


def _activity(sid: str, now: datetime) -> list[dict]:
    """Every order placed and Tiffin meal delivered so far, oldest first, as display rows."""
    rows = []
    for o in db.q("SELECT placed_at, restaurant_name, amount_rs, purpose FROM orders WHERE student_id = ? AND placed_at <= ?",
                  (sid, now.isoformat())):
        big_enough = o["amount_rs"] >= rules.QUALIFYING_MIN_ORDER_RS
        backlog = o["purpose"] == "backlog"
        rows.append({"at": o["placed_at"], "kind": "order", "label": o["restaurant_name"], "amount_rs": o["amount_rs"],
                     "counts": big_enough and not backlog, "run_day": big_enough,
                     "note": "Backlog order: counts for last week" if backlog
                     else "" if big_enough else f"Under ₹{rules.QUALIFYING_MIN_ORDER_RS}: doesn't count"})
    for m in db.q("SELECT meal_date, slot, restaurant_name, item_name, price_rs FROM plan_meals WHERE student_id = ? AND skipped = 0 "
                  "AND meal_date <= ?", (sid, now.date().isoformat())):
        t = drop_time(date.fromisoformat(m["meal_date"]), m["slot"])
        if t <= now:
            rows.append({"at": t.isoformat(), "kind": "tiffin", "label": f"{m['item_name']}, {m['restaurant_name']}",
                         "amount_rs": m["price_rs"], "counts": True, "run_day": True, "note": "Tiffin meal"})
    rows.sort(key=lambda r: r["at"])
    return rows


def _facts(sid: str, now: datetime, activity: list[dict]) -> list[engine.WeekFacts]:
    s = db.one("SELECT enrolled_week FROM students WHERE id = ?", (sid,))
    if not s or not s["enrolled_week"]:
        return []
    counted: dict[date, int] = defaultdict(int)
    for r in activity:
        if r["counts"]:
            counted[week_start(_day(r["at"]))] += 1
    pin: dict[str, int] = defaultdict(int)
    pout: dict[str, int] = defaultdict(int)
    for p in db.q("SELECT week_start, borrower_id FROM proxies WHERE borrower_id = ? OR lender_id = ?", (sid, sid)):
        (pin if p["borrower_id"] == sid else pout)[p["week_start"]] += 1
    saves: dict[date, int] = defaultdict(int)
    own: dict[date, int] = defaultdict(int)
    for b in db.q("SELECT saves_week, method FROM backlogs WHERE student_id = ?", (sid,)):
        made_in = date.fromisoformat(b["saves_week"]) + timedelta(days=7)   # the window is the week after the miss
        saves[made_in] += 1
        own[made_in] += b["method"] == "new_restaurant"
    ws, out = date.fromisoformat(s["enrolled_week"]), []
    while ws <= week_start(now):
        k = ws.isoformat()
        out.append(engine.WeekFacts(ws, counted[ws], pin[k], pout[k], saves[ws], own[ws]))
        ws += timedelta(days=7)
    return out


def _streak(sid: str, now: datetime, activity: list[dict] | None = None) -> engine.StreakState:
    return engine.compute_streak(_facts(sid, now, _activity(sid, now) if activity is None else activity), now)


def _run(activity: list[dict], now: datetime) -> engine.RunState:
    return engine.compute_run({_day(r["at"]) for r in activity if r["run_day"]}, now.date())


def badge_discount_pct(sid: str) -> int:
    badge = _streak(sid, clock.now()).badge
    return rules.BADGE_BY_KEY[badge].tiffin_pct if badge else 0


# ------------------------------------------------------------------ rewards
_PREFIX = {"streak": "WK", "badge": "BD", "run": "RUN"}


def _grant(sid: str, st: engine.StreakState, run: engine.RunState, now: datetime) -> None:
    """Issue every reward the facts have earned. Keys make it idempotent, so it can run on every read."""
    due = []
    for w in st.weeks:
        if w.coupon_rs:
            when = min(now, week_end_exclusive(w.week_start) - timedelta(minutes=1))
            due.append((f"streak:{w.week_start.isoformat()}", "streak", None, f"Streak week {w.streak_after}",
                        f"₹{w.coupon_rs} off your next order", w.coupon_rs, "food", when))
    for key, ws in st.unlocked:
        b = rules.BADGE_BY_KEY[key]
        when = min(now, week_end_exclusive(ws) - timedelta(minutes=1))
        due.append((f"badge:{key}", "badge", key, f"{b.name} badge", b.bonus_label, b.bonus_value_rs, b.bonus_channel, when))
    for m in run.milestones:
        when = min(now, datetime.combine(m.reached_on, time(23, 59)))
        due.append((m.key, "run", None, f"{m.bonus.days}-day Run", m.bonus.label, m.bonus.value_rs, m.bonus.channel, when))
    have = {r["key"] for r in db.q("SELECT key FROM rewards WHERE student_id = ?", (sid,))}
    new = [d for d in due if d[0] not in have]
    if not new:
        return
    with db.tx() as c:
        for key, kind, badge, title, label, value, channel, when in new:
            c.execute("INSERT OR IGNORE INTO rewards(student_id, key, kind, badge, title, label, value_rs, channel, code, granted_at) "
                      "VALUES (?,?,?,?,?,?,?,?,?,?)",
                      (sid, key, kind, badge, title, label, value, channel, _PREFIX[kind] + secrets.token_hex(3).upper(), when.isoformat()))


def rewards(sid: str) -> list[dict]:
    """Newest first."""
    rows = db.q("SELECT id, kind, badge, title, label, value_rs, channel, code, granted_at, seen, used_at FROM rewards "
                "WHERE student_id = ? ORDER BY granted_at DESC, id DESC", (sid,))
    return [{**r, "seen": bool(r["seen"]), "used": bool(r["used_at"]), "where": CHANNEL_NAME[r["channel"]]} for r in rows]


def mark_rewards_seen(sid: str) -> None:
    with db.tx() as c:
        c.execute("UPDATE rewards SET seen = 1 WHERE student_id = ?", (sid,))


def coupon_for_order(sid: str, reward_id: int, item_total: float, bill: float) -> tuple[dict, float]:
    """A Food coupon this student holds, and what it takes off this order.

    A coupon comes off the food. A free order covers the whole bill, taxes and delivery included, up to its value.
    """
    r = db.one("SELECT * FROM rewards WHERE id = ? AND student_id = ?", (reward_id, sid))
    if not r or r["channel"] not in ("food", "food_free"):
        raise Invalid("That coupon doesn't work on food orders.")
    if r["used_at"]:
        raise Invalid("You've already used that coupon.")
    return r, min(float(r["value_rs"]), bill if r["channel"] == "food_free" else item_total)


# ------------------------------------------------------------------ register
def tried_restaurants(sid: str) -> set[str]:
    a = {r["restaurant_id"] for r in db.q("SELECT DISTINCT restaurant_id FROM orders WHERE student_id = ?", (sid,))}
    b = {r["restaurant_id"] for r in db.q("SELECT DISTINCT restaurant_id FROM plan_meals WHERE student_id = ? AND skipped = 0", (sid,))}
    return a | b


def _badge_json(b: rules.Badge) -> dict:
    return {"key": b.key, "name": b.name, "orders": b.orders, "tiffin_pct": b.tiffin_pct, "bonus": b.bonus_label}


def _booked_ahead(sid: str, now: datetime) -> list[dict]:
    """Tiffin meals booked but not delivered yet."""
    out = []
    for m in db.q("SELECT meal_date, slot, item_name, restaurant_name, price_rs FROM plan_meals WHERE student_id = ? AND skipped = 0 "
                  "AND meal_date >= ? ORDER BY meal_date, slot", (sid, now.date().isoformat())):
        t = drop_time(date.fromisoformat(m["meal_date"]), m["slot"])
        if t > now:
            out.append({"at": t.isoformat(), "label": f"{m['item_name']}, {m['restaurant_name']}", "amount_rs": m["price_rs"]})
    return out


def register(sid: str) -> dict:
    """Everything the app shows about a student's League, after issuing any reward that has come due."""
    now = clock.now()
    s = students.get(sid)
    if not s["onboarded"]:
        return {"enrolled": False}
    activity = _activity(sid, now)
    st, run = _streak(sid, now, activity), _run(activity, now)
    _grant(sid, st, run, now)
    cur = week_start(now)
    badge = rules.BADGE_BY_KEY[st.badge] if st.badge else None
    nb = st.next_badge
    proxy = _proxy_status(sid, s, cur, now, st)
    got = rewards(sid)

    items = [{k: v for k, v in r.items() if k != "run_day"} for r in activity if week_start(_day(r["at"])) == cur]
    if proxy["used_this_week"]:
        items.append({"at": now.isoformat(), "kind": "proxy", "label": f"Proxy from {s['partner']['name']}", "amount_rs": None,
                      "counts": True, "note": "Borrowed. Doesn't count for the Daily Run"})
    if proxy["lent_this_week"]:
        items.append({"at": now.isoformat(), "kind": "proxy_out", "label": f"Lent to {s['partner']['name']}", "amount_rs": None,
                      "counts": False, "note": "Came off your week"})

    at_risk = None
    if st.at_risk_week:
        at_risk = {"week_start": st.at_risk_week.isoformat(), "deadline": st.save_deadline.isoformat(), "streak": st.streak,
                   "badge": badge.name if badge else None, "referral": _open_referral(sid, st.at_risk_week)}

    run_days = {_day(r["at"]) for r in activity if r["run_day"]}
    last_14 = [now.date() - timedelta(days=n) for n in range(13, -1, -1)]
    return {
        "enrolled": True,
        "now": now.isoformat(),
        "target": rules.WEEKLY_TARGET,
        "min_order_rs": rules.QUALIFYING_MIN_ORDER_RS,
        "streak": st.streak,
        "streak_orders": st.orders,
        "badge": _badge_json(badge) if badge else None,
        "tiffin_pct": badge.tiffin_pct if badge else 0,
        "next_badge": {**_badge_json(nb), "orders_to_go": nb.orders - st.orders} if nb else None,
        "badges": [{**_badge_json(b), "held": badge is not None and b.orders <= badge.orders} for b in rules.BADGES],
        "coupon_ladder": [{"week": w, "value_rs": rules.streak_coupon(w)} for w in range(2, 7)],
        "coupon": {"earned_rs": rules.streak_coupon(st.streak) if st.current_met else 0,   # already paid for this week
                   "next_rs": rules.streak_coupon(st.streak + 1), "next_week": st.streak + 1},
        "this_week": {"week_start": cur.isoformat(), "orders": st.current_orders, "met": st.current_met,
                      "needed": max(0, rules.WEEKLY_TARGET - st.current_orders),
                      "closes_at": week_end_exclusive(cur).isoformat(), "items": items},
        "upcoming": [m for m in _booked_ahead(sid, now) if week_start(_day(m["at"])) == cur],
        "run": {"days": run.days, "lap_day": run.lap_day, "best": run.best, "ordered_today": run.ordered_today,
                "next_bonus": {"days": run.next_bonus.days, "label": run.next_bonus.label}, "days_to_next": run.days_to_next,
                "bonuses": [{"days": b.days, "label": b.label, "reached": run.lap_day >= b.days} for b in rules.RUN_BONUSES],
                "recent": [{"date": d.isoformat(), "done": d in run_days} for d in last_14]},
        "register": [{"week_start": w.week_start.isoformat(), "orders": w.orders, "status": w.status, "streak_after": w.streak_after,
                      "orders_after": w.orders_after, "badge_after": w.badge_after, "coupon_rs": w.coupon_rs, "note": w.note}
                     for w in reversed(st.weeks)],
        "at_risk": at_risk,
        "backlogs": {"used": st.backlogs_used, "allowed": rules.BACKLOGS_PER_STREAK, "left": st.backlogs_left},
        "proxy": proxy,
        "rewards": got,
        "rewards_total_rs": sum(r["value_rs"] for r in got),
    }


# ------------------------------------------------------------------ what a Tiffin booking does for the League
def preview(sid: str, meal_dates: list[date]) -> dict:
    """Before booking: the weeks these meals complete, the Run days they cover and the badge they reach."""
    now = clock.now()
    st = _streak(sid, now)
    booked = [_day(m["at"]) for m in _booked_ahead(sid, now)]
    have: dict[date, int] = defaultdict(int)
    have[week_start(now)] = st.current_orders
    for d in booked:
        have[week_start(d)] += 1
    add: dict[date, int] = defaultdict(int)
    for d in meal_dates:
        add[week_start(d)] += 1
    done = sum(have[ws] < rules.WEEKLY_TARGET <= have[ws] + n for ws, n in add.items())
    base = st.orders + len(booked)
    old, new = rules.badge_for_orders(base), rules.badge_for_orders(base + len(meal_dates))
    return {"weeks_completed": done, "run_days": len(set(meal_dates)),
            "badge_reached": new.name if new and new != old and st.at_risk_week is None else None}


# ------------------------------------------------------------------ Proxy
def _proxy_status(sid: str, s: dict, cur: date, now: datetime, st: engine.StreakState) -> dict:
    partner = s.get("partner")
    used = bool(db.one("SELECT 1 AS x FROM proxies WHERE week_start = ? AND borrower_id = ?", (cur.isoformat(), sid)))
    lent = bool(db.one("SELECT 1 AS x FROM proxies WHERE week_start = ? AND lender_id = ?", (cur.isoformat(), sid)))
    out = {"partner": partner, "used_this_week": used, "lent_this_week": lent, "available": False, "reason": "",
           "partner_orders_this_week": None, "partner_would_drop_below_target": False}
    if not partner:
        return {**out, "reason": "Pick a verified friend as your partner to use Proxy."}
    if not partner["verified"]:
        return {**out, "reason": f"{partner['name']} hasn't verified with Student Rewards yet."}
    lendable = _streak(partner["id"], now).current_orders
    out["partner_orders_this_week"] = lendable
    out["partner_would_drop_below_target"] = lendable - 1 < rules.WEEKLY_TARGET
    if used:
        out["reason"] = "You've used this week's Proxy."
    elif lent:
        out["reason"] = "You lent your partner an order this week."
    elif st.current_orders >= rules.WEEKLY_TARGET:
        out["reason"] = "This week already has 2 orders. Save Proxy for a busy week."
    elif lendable < 1:
        out["reason"] = f"{partner['name']} has no order to lend this week yet."
    else:
        out["available"] = True
    return out


def use_proxy(sid: str) -> dict:
    now = clock.now()
    s = students.get(sid)
    cur = week_start(now)
    status = _proxy_status(sid, s, cur, now, _streak(sid, now))
    if not status["available"]:
        raise Invalid(status["reason"] or "Proxy isn't available right now.")
    with db.tx() as c:
        c.execute("INSERT INTO proxies(week_start, borrower_id, lender_id, created_at) VALUES (?,?,?,?)",
                  (cur.isoformat(), sid, s["partner"]["id"], now.isoformat()))
    return register(sid)


def set_partner(sid: str, *, partner_id: str | None = None, invite_name: str | None = None, invite_email: str | None = None) -> dict:
    now = clock.now()
    s = db.one("SELECT partner_id, partner_since, hostel_id FROM students WHERE id = ?", (sid,))
    if s["partner_since"] and s["partner_id"]:
        since = datetime.fromisoformat(s["partner_since"])
        if now - since < timedelta(days=rules.PARTNER_CHANGE_COOLDOWN_DAYS):
            days = rules.PARTNER_CHANGE_COOLDOWN_DAYS - (now - since).days
            raise Invalid(f"You can change your partner in {days} days.")
    if partner_id:
        if partner_id == sid:
            raise Invalid("Pick someone other than yourself.")
        p = db.one("SELECT id, partner_id FROM students WHERE id = ? AND is_demo = 1", (partner_id,))
        if not p:
            raise Invalid("Student not found.")
        if p["partner_id"] and p["partner_id"] != sid:
            raise Invalid("They already have a partner.")
    elif invite_name and invite_email:
        email = students.college_email(invite_email)
        if db.one("SELECT 1 AS x FROM students WHERE email = ?", (email,)):
            raise Invalid("That student is already on Student Rewards. Pick them from the list.")
        partner_id = "s" + secrets.token_hex(4)
        with db.tx() as c:
            c.execute("INSERT INTO students(id, name, email, hostel_id, verified, is_demo, onboarded, created_at) VALUES (?,?,?,?,0,1,0,?)",
                      (partner_id, invite_name.strip()[:60], email, s["hostel_id"], now.isoformat()))
    else:
        raise Invalid("Pick a verified student or invite a friend.")
    with db.tx() as c:
        c.execute("UPDATE students SET partner_id = NULL, partner_since = NULL WHERE partner_id = ?", (sid,))
        c.execute("UPDATE students SET partner_id = ?, partner_since = ? WHERE id = ?", (partner_id, now.isoformat(), sid))
        c.execute("UPDATE students SET partner_id = ?, partner_since = ? WHERE id = ?", (sid, now.isoformat(), partner_id))
    return students.get(sid)


def partner_candidates(sid: str) -> list[dict]:
    return db.q("SELECT id, name FROM students WHERE is_demo = 1 AND verified = 1 AND id != ? AND (partner_id IS NULL OR partner_id = ?) "
                "ORDER BY name", (sid, sid))


# ------------------------------------------------------------------ Backlog
def _require_at_risk(sid: str, now: datetime) -> engine.StreakState:
    st = _streak(sid, now)
    if not st.at_risk_week:
        raise Invalid("There's no missed week to revive.")
    return st


# Searches used to find restaurants for a Backlog order: the student's cuisines first, then broad ones.
BACKLOG_QUERIES = ("north indian", "south indian", "biryani", "chinese", "pizza", "momos", "street food", "fast food", "rolls")
MAX_BACKLOG_QUERIES = 10
MAX_BACKLOG_RESTAURANTS = 8
MIN_BACKLOG_PRICE_RS = max(1, rules.QUALIFYING_MIN_ORDER_RS)


def backlog_restaurants(sid: str) -> list[dict]:
    """Never-tried restaurants, found through Swiggy Food MCP. Paid placements come first."""
    s = students.get(sid)
    tried = tried_restaurants(sid)
    if settings.mcp_mode == "live":
        return _backlog_from_dish_search(s, tried)
    queries = list(dict.fromkeys([c.lower() for c in s["cuisines"]] + list(BACKLOG_QUERIES)))[:MAX_BACKLOG_QUERIES]
    found: dict[str, dict] = {}
    for q in queries:
        for r in swiggy.search_restaurants(q).get("restaurants", []):
            rid = r.get("id")
            if rid and rid not in tried and r.get("availabilityStatus", "OPEN") == "OPEN":
                found.setdefault(rid, r)
    ranked = sorted(found.values(), key=lambda r: (not swiggy.is_sponsored(r["id"]), -float(r.get("avgRating") or 0)))
    out = []
    for r in ranked:
        if len(out) >= MAX_BACKLOG_RESTAURANTS:
            break
        items = [i for i in swiggy.menu_items(swiggy.restaurant_menu(r["id"]))
                 if i.get("inStock", True) and float(i.get("price") or 0) >= MIN_BACKLOG_PRICE_RS and (i.get("isVeg") or not s["veg"])]
        if not items:
            continue
        items.sort(key=lambda i: float(i["price"]))
        out.append({"id": r["id"], "name": r.get("name", r["id"]), "cuisines": r.get("cuisines", []),
                    "rating": r.get("avgRating"), "distance_km": r.get("distanceKm"), "sponsored": swiggy.is_sponsored(r["id"]),
                    "items": [{"id": i["id"], "name": i["name"], "price": i["price"], "is_veg": bool(i.get("isVeg"))} for i in items[:3]]})
    return out


LIVE_BACKLOG_QUERIES = 3  # one Swiggy call each, saved for 6 hours


def _backlog_from_dish_search(s: dict, tried: set[str]) -> list[dict]:
    """Live mode: one dish search per query. Each dish names its restaurant, distance and rating,
    so no menu calls are needed (Swiggy rate-limits bursts)."""
    by_rest: dict[str, dict] = {}
    for q in recommender.queries_for(s["cuisines"])[:LIVE_BACKLOG_QUERIES]:
        for d in swiggy.search_dishes(q, s["veg"]):
            rid = d["restaurantId"]
            if rid in tried or not d.get("inStock", 1) or (d["price"] or 0) < MIN_BACKLOG_PRICE_RS:
                continue
            if s["veg"] and not d["isVeg"]:
                continue
            r = by_rest.setdefault(rid, {"id": rid, "name": d["restaurantName"] or rid, "cuisines": [], "rating": d["restaurantRating"],
                                         "distance_km": d["distanceKm"], "sponsored": swiggy.is_sponsored(rid), "items": {}})
            r["items"][d["id"]] = {"id": d["id"], "name": d["name"], "price": d["price"], "is_veg": d["isVeg"]}
    out = sorted(by_rest.values(), key=lambda r: (not r["sponsored"], -(r["rating"] or 0)))[:MAX_BACKLOG_RESTAURANTS]
    for r in out:
        r["items"] = sorted(r["items"].values(), key=lambda i: i["price"])[:3]
    return out


def record_backlog(sid: str, method: str, ref: str) -> None:
    now = clock.now()
    st = _require_at_risk(sid, now)
    with db.tx() as c:
        c.execute("INSERT INTO backlogs(student_id, saves_week, method, ref, created_at) VALUES (?,?,?,?,?)",
                  (sid, st.at_risk_week.isoformat(), method, ref, now.isoformat()))


def _open_referral(sid: str, ws: date) -> dict | None:
    return db.one("SELECT id, friend_name, friend_email FROM referrals WHERE referrer_id = ? AND saves_week = ? AND status = 'invited' "
                  "ORDER BY id DESC LIMIT 1", (sid, ws.isoformat()))


def refer_friend(sid: str, name: str, email: str) -> dict:
    """Invite a friend. The week is revived only once they join Student Rewards and order (see friend_ordered)."""
    now = clock.now()
    st = _require_at_risk(sid, now)
    email = students.college_email(email)
    if db.one("SELECT 1 AS x FROM students WHERE email = ?", (email,)):
        raise Invalid("That student is already on Student Rewards.")
    with db.tx() as c:
        c.execute("INSERT INTO referrals(referrer_id, friend_name, friend_email, saves_week, created_at) VALUES (?,?,?,?,?)",
                  (sid, name.strip()[:60], email, st.at_risk_week.isoformat(), now.isoformat()))
    return register(sid)


def friend_ordered(sid: str, referral_id: int) -> dict:
    """Demo control: the invited friend joins, verifies and places a first order. Production hears this from Student Rewards."""
    now = clock.now()
    st = _require_at_risk(sid, now)
    r = db.one("SELECT * FROM referrals WHERE id = ? AND referrer_id = ?", (referral_id, sid))
    if not r or r["status"] != "invited" or r["saves_week"] != st.at_risk_week.isoformat():
        raise Invalid("That invite can't revive this week.")
    hostel = db.one("SELECT hostel_id FROM students WHERE id = ?", (sid,))["hostel_id"]
    fid = "s" + secrets.token_hex(4)
    with db.tx() as c:
        c.execute("INSERT INTO students(id, name, email, hostel_id, verified, is_demo, onboarded, enrolled_week, created_at) "
                  "VALUES (?,?,?,?,1,1,1,?,?)", (fid, r["friend_name"], r["friend_email"], hostel, week_start(now).isoformat(), now.isoformat()))
        c.execute("INSERT INTO orders(student_id, placed_at, restaurant_id, restaurant_name, amount_rs, items) VALUES (?,?,?,?,?,?)",
                  (fid, now.isoformat(), "r108", "Rajma Chawal Co.", 180, json.dumps([{"name": "Rajma Chawal (Large)", "quantity": 1}])))
        c.execute("UPDATE referrals SET status = 'ordered', friend_student_id = ? WHERE id = ?", (fid, referral_id))
    record_backlog(sid, "referral", fid)
    return register(sid)
