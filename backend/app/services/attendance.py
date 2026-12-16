"""Attendance register: builds weekly facts from the data store, runs the pure
streak engine, issues one-time badge bonuses, and handles Proxy, Backlog and
streak-partner actions with every rule enforced server-side.
"""
from __future__ import annotations

import json
import secrets
from datetime import date, datetime, timedelta

from .. import clock, db
from ..config import settings
from ..domain import attendance as engine
from ..domain import rules
from ..domain.timeutil import drop_time, week_end_exclusive, week_start
from ..ml import recommender
from . import students, swiggy
from .students import Invalid


# ------------------------------------------------------------------ facts
def _week_orders(sid: str, ws: date, now: datetime) -> list[dict]:
    """Everything that counts toward week `ws`, as display rows."""
    lo, hi = datetime.combine(ws, datetime.min.time()), min(week_end_exclusive(ws), now)
    rows = []
    for o in db.q("SELECT placed_at, restaurant_name, amount_rs, purpose FROM orders WHERE student_id = ? AND placed_at >= ? AND placed_at < ? "
                  "ORDER BY placed_at", (sid, lo.isoformat(), hi.isoformat())):
        counts = o["purpose"] == "regular" and o["amount_rs"] >= rules.QUALIFYING_MIN_ORDER_RS
        why = ("Backlog order: saves last week" if o["purpose"] == "backlog"
               else "" if counts else f"Under ₹{rules.QUALIFYING_MIN_ORDER_RS}: doesn't count")
        rows.append({"at": o["placed_at"], "kind": "order", "label": o["restaurant_name"], "amount_rs": o["amount_rs"],
                     "counts": counts, "note": why})
    for m in db.q("SELECT meal_date, slot, restaurant_name, item_name, price_rs FROM plan_meals WHERE student_id = ? AND skipped = 0 "
                  "AND meal_date >= ? AND meal_date < ?", (sid, ws.isoformat(), (ws + timedelta(days=7)).isoformat())):
        t = drop_time(date.fromisoformat(m["meal_date"]), m["slot"])
        if t <= now:
            rows.append({"at": t.isoformat(), "kind": "mess_shield", "label": f"{m['item_name']} · {m['restaurant_name']}",
                         "amount_rs": m["price_rs"], "counts": True, "note": "Mess Shield meal"})
    rows.sort(key=lambda r: r["at"])
    return rows


def _facts(sid: str, now: datetime) -> list[engine.WeekFacts]:
    s = db.one("SELECT enrolled_week FROM students WHERE id = ?", (sid,))
    if not s or not s["enrolled_week"]:
        return []
    ws, cur = date.fromisoformat(s["enrolled_week"]), week_start(now)
    proxies = db.q("SELECT week_start, borrower_id, lender_id FROM proxies WHERE borrower_id = ? OR lender_id = ?", (sid, sid))
    backlogs = db.q("SELECT saves_week, created_at FROM backlogs WHERE student_id = ?", (sid,))
    out = []
    while ws <= cur:
        counted = sum(1 for r in _week_orders(sid, ws, now) if r["counts"])
        pin = sum(1 for p in proxies if p["week_start"] == ws.isoformat() and p["borrower_id"] == sid)
        pout = sum(1 for p in proxies if p["week_start"] == ws.isoformat() and p["lender_id"] == sid)
        prev = (ws - timedelta(days=7)).isoformat()
        saves = sum(1 for b in backlogs if b["saves_week"] == prev
                    and ws.isoformat() <= b["created_at"][:10] < (ws + timedelta(days=7)).isoformat())
        out.append(engine.WeekFacts(ws, counted, pin, pout, saves))
        ws += timedelta(days=7)
    return out


def _state(sid: str, now: datetime) -> engine.AttendanceState:
    return engine.compute(_facts(sid, now), now)


def week_total(sid: str, ws: date, now: datetime) -> int:
    for f in _facts(sid, now):
        if f.week_start == ws:
            return f.total
    return 0


# ------------------------------------------------------------------ rewards
def _grant(sid: str, st: engine.AttendanceState) -> None:
    with db.tx() as c:
        for key in st.bonuses_earned:
            b = rules.BADGE_BY_KEY[key]
            code = ("IM" if b.bonus_channel == "instamart" else "DO") + secrets.token_hex(3).upper()
            c.execute("INSERT OR IGNORE INTO rewards(student_id, badge, label, value_rs, channel, code, granted_at) VALUES (?,?,?,?,?,?,?)",
                      (sid, key, b.bonus_label, b.bonus_value_rs, b.bonus_channel, code, clock.now().isoformat()))


def mark_rewards_seen(sid: str) -> None:
    with db.tx() as c:
        c.execute("UPDATE rewards SET seen = 1 WHERE student_id = ?", (sid,))


def badge_discount_pct(sid: str) -> int:
    st = _state(sid, clock.now())
    return rules.BADGE_BY_KEY[st.badge].mess_shield_extra_pct if st.badge else 0


# ------------------------------------------------------------------ register
def tried_restaurants(sid: str) -> set[str]:
    a = {r["restaurant_id"] for r in db.q("SELECT DISTINCT restaurant_id FROM orders WHERE student_id = ?", (sid,))}
    b = {r["restaurant_id"] for r in db.q("SELECT DISTINCT restaurant_id FROM plan_meals WHERE student_id = ?", (sid,))}
    return a | b


def register(sid: str) -> dict:
    now = clock.now()
    s = students.get(sid)
    if not s["onboarded"]:
        return {"enrolled": False}
    st = _state(sid, now)
    _grant(sid, st)
    cur = week_start(now)
    this_week_rows = _week_orders(sid, cur, now)
    badge = rules.BADGE_BY_KEY.get(st.badge) if st.badge else None
    nb = st.next_badge
    rewards = db.q("SELECT badge, label, value_rs, channel, code, granted_at, seen FROM rewards WHERE student_id = ? ORDER BY granted_at", (sid,))

    proxy = _proxy_status(sid, s, cur, now, st)
    at_risk = None
    if st.at_risk_week:
        at_risk = {"week_start": st.at_risk_week.isoformat(), "deadline": st.save_deadline.isoformat(),
                   "hours_left": max(0, int((st.save_deadline - now).total_seconds() // 3600)),
                   "backlogs_left": max(0, st.backlogs_allowed - st.backlogs_used)}

    return {
        "enrolled": True,
        "now": now.isoformat(),
        "streak": st.streak,
        "badge": _badge_json(badge),
        "next_badge": ({"key": nb.key, "name": nb.name, "weeks": nb.weeks, "weeks_to_go": nb.weeks - st.streak,
                        "perk_pct": nb.mess_shield_extra_pct, "bonus": nb.bonus_label} if nb else None),
        "badges": [_badge_json(b) | {"earned": any(r["badge"] == b.key for r in rewards), "held": badge is not None and b.weeks <= badge.weeks}
                   for b in rules.BADGES],
        "target": rules.WEEKLY_TARGET,
        "this_week": {"week_start": cur.isoformat(), "orders": st.current_orders,
                      "needed": max(0, rules.WEEKLY_TARGET - st.current_orders),
                      "closes_at": week_end_exclusive(cur).isoformat(),
                      "hours_left": int((week_end_exclusive(cur) - now).total_seconds() // 3600),
                      "items": this_week_rows + ([{"at": now.isoformat(), "kind": "proxy", "label": f"Proxy from {s['partner']['name']}",
                                                   "counts": True, "note": "Borrowed from your streak partner"}]
                                                 if proxy["used_this_week"] else [])
                               + ([{"at": now.isoformat(), "kind": "proxy_out", "label": f"Proxy lent to {s['partner']['name']}",
                                    "counts": False, "note": "One of your orders went to your partner"}]
                                  if proxy["lent_this_week"] else [])},
        "upcoming": [{"at": drop_time(date.fromisoformat(m["meal_date"]), m["slot"]).isoformat(), "label": f"{m['item_name']} · {m['restaurant_name']}",
                      "amount_rs": m["price_rs"]}
                     for m in db.q("SELECT meal_date, slot, item_name, restaurant_name, price_rs FROM plan_meals WHERE student_id = ? AND skipped = 0 "
                                   "AND meal_date >= ? AND meal_date < ? ORDER BY meal_date, slot",
                                   (sid, cur.isoformat(), (cur + timedelta(days=7)).isoformat()))
                     if drop_time(date.fromisoformat(m["meal_date"]), m["slot"]) > now],
        "register": [{"week_start": w.week_start.isoformat(), "orders": w.orders, "status": w.status,
                      "streak_after": w.streak_after, "badge_after": w.badge_after, "note": w.note} for w in reversed(st.weeks)],
        "at_risk": at_risk,
        "backlogs": {"used": st.backlogs_used, "allowed": st.backlogs_allowed},
        "proxy": proxy,
        "rewards": [{**r, "seen": bool(r["seen"])} for r in rewards],
        "mess_shield_discount_pct": badge.mess_shield_extra_pct if badge else 0,
        "events": st.events[-5:],
    }


def _badge_json(b: rules.Badge | None) -> dict | None:
    if not b:
        return None
    return {"key": b.key, "name": b.name, "weeks": b.weeks, "perk_pct": b.mess_shield_extra_pct, "bonus": b.bonus_label,
            "bonus_value_rs": b.bonus_value_rs, "extra_backlog": b.key == "gold", "first_pick": b.key == "gold"}


# ------------------------------------------------------------------ Proxy
def _proxy_status(sid: str, s: dict, cur: date, now: datetime, st: engine.AttendanceState) -> dict:
    partner = s.get("partner")
    used = bool(db.one("SELECT 1 AS x FROM proxies WHERE week_start = ? AND borrower_id = ?", (cur.isoformat(), sid)))
    lent = bool(db.one("SELECT 1 AS x FROM proxies WHERE week_start = ? AND lender_id = ?", (cur.isoformat(), sid)))
    out = {"partner": partner, "used_this_week": used, "lent_this_week": lent, "available": False, "reason": "",
           "partner_orders_this_week": None, "partner_would_drop_below_target": False}
    if not partner:
        out["reason"] = "Lock a streak partner to use Proxy."
        return out
    if not partner["verified"]:
        out["reason"] = f"{partner['name']} hasn't verified with Student Rewards yet."
        return out
    p_total = week_total(partner["id"], cur, now)
    out["partner_orders_this_week"] = p_total
    out["partner_would_drop_below_target"] = p_total - 1 < rules.WEEKLY_TARGET
    if used:
        out["reason"] = "You've used this week's Proxy."
    elif lent:
        out["reason"] = "You lent your partner an order this week."
    elif st.current_orders >= rules.WEEKLY_TARGET:
        out["reason"] = "You've already met this week. Save Proxy for a busy week."
    elif p_total < 1:
        out["reason"] = f"{partner['name']} has no order this week to lend yet."
    else:
        out["available"] = True
    return out


def use_proxy(sid: str) -> dict:
    now = clock.now()
    s = students.get(sid)
    cur = week_start(now)
    st = _state(sid, now)
    status = _proxy_status(sid, s, cur, now, st)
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
            raise Invalid(f"Your partner is locked. You can change in {days} days.")
    if partner_id:
        if partner_id == sid:
            raise Invalid("Pick someone other than yourself.")
        p = db.one("SELECT id, partner_id FROM students WHERE id = ? AND is_demo = 1", (partner_id,))
        if not p:
            raise Invalid("Student not found.")
        if p["partner_id"] and p["partner_id"] != sid:
            raise Invalid("They already have a streak partner.")
    elif invite_name and invite_email:
        # Picking an unverified friend signs them up (simulated Student Rewards invite).
        email = invite_email.strip().lower()
        if not students.EMAIL_RE.match(email):
            raise Invalid("Use their college email.")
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
def _require_at_risk(sid: str, now: datetime) -> engine.AttendanceState:
    st = _state(sid, now)
    if not st.at_risk_week:
        raise Invalid("There's no missed week to save.")
    if st.backlogs_used >= st.backlogs_allowed:
        raise Invalid("You've used all Backlogs for this streak.")
    return st


# Searches used to find restaurants for a Backlog order: the student's cuisines first, then broad ones.
BACKLOG_QUERIES = ("north indian", "south indian", "biryani", "chinese", "pizza", "momos", "street food", "fast food", "rolls")
MAX_BACKLOG_QUERIES = 10
MAX_BACKLOG_RESTAURANTS = 8


def backlog_restaurants(sid: str) -> list[dict]:
    """Never-tried restaurants with a qualifying dish, found through Swiggy Food MCP. Paid placements come first."""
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
                 if i.get("inStock", True) and float(i.get("price") or 0) >= rules.QUALIFYING_MIN_ORDER_RS
                 and (i.get("isVeg") or not s["veg"])]
        if not items:
            continue  # nothing here would save the week in one dish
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
    for q in recommender.queries_for(s["cuisines"], "dinner")[:LIVE_BACKLOG_QUERIES]:
        for d in swiggy.search_dishes(q, s["veg"]):
            rid = d["restaurantId"]
            if rid in tried or not d.get("inStock", 1) or (d["price"] or 0) < rules.QUALIFYING_MIN_ORDER_RS:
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


def refer_friend(sid: str, name: str, email: str) -> dict:
    now = clock.now()
    _require_at_risk(sid, now)
    email = email.strip().lower()
    if not students.EMAIL_RE.match(email):
        raise Invalid("Use your friend's college email.")
    if db.one("SELECT 1 AS x FROM students WHERE email = ?", (email,)):
        raise Invalid("That student is already on Student Rewards.")
    s = db.one("SELECT hostel_id FROM students WHERE id = ?", (sid,))
    fid = "s" + secrets.token_hex(4)
    with db.tx() as c:
        # Simulated: the friend joins, verifies and places a first order.
        c.execute("INSERT INTO students(id, name, email, hostel_id, verified, is_demo, onboarded, enrolled_week, created_at) VALUES (?,?,?,?,1,1,1,?,?)",
                  (fid, name.strip()[:60], email, s["hostel_id"], week_start(now).isoformat(), now.isoformat()))
        c.execute("INSERT INTO orders(student_id, placed_at, restaurant_id, restaurant_name, amount_rs, source, items) VALUES (?,?,?,?,?,?,?)",
                  (fid, now.isoformat(), "r108", "Rajma Chawal Co.", 180, "app", json.dumps([{"name": "Rajma Chawal (Large)", "quantity": 1}])))
        c.execute("INSERT INTO referrals(referrer_id, friend_name, friend_email, friend_student_id, created_at) VALUES (?,?,?,?,?)",
                  (sid, name.strip()[:60], email, fid, now.isoformat()))
    record_backlog(sid, "referral", fid)
    return register(sid)

