"""Swiggy-side views: night-before counts, demand forecast, gate drops, partner
quality, unit economics and the MCP call log."""
from __future__ import annotations

import json
import math
import threading
import time
from collections import defaultdict
from datetime import date, timedelta

import numpy as np

from .. import clock, db
from ..domain import rules
from ..domain.timeutil import DAY_NAMES, cutoff_for, week_start
from ..mcp import catalog
from ..ml import forecast
from ..ml.meal_model import FEATURES, FLAG_THRESHOLD, features_for, get_model, meal_static
from .tiffin import get_menu, leave_counts, meal_status, ratings_for

P_BOOK_GIVEN_FLAGGED = 0.12  # ASSUMPTION until the pilot: share of flagged residents who book Meal Leave
_cache: dict[tuple, tuple[float, dict]] = {}
_lock = threading.Lock()


# ------------------------------------------------------------------ night-before counts
def night_before(day: str | None = None) -> dict:
    """What the mess and each restaurant get at 9 pm: plates to cook, and dishes to cook by delivery time."""
    now = clock.now()
    d = date.fromisoformat(day) if day else now.date() + timedelta(days=1)
    cutoff = cutoff_for(d)
    away = leave_counts_all(d)
    messes = []
    for h in db.q("SELECT id, name, residents FROM hostels WHERE kind = 'hostel' ORDER BY id"):
        menu = get_menu(h["id"], week_start(d))
        meals = [{"meal": m, "dishes": menu[d.weekday()].get(m, []) if menu else [], "on_leave": away.get((h["id"], m), 0),
                  "plates": h["residents"] - away.get((h["id"], m), 0)} for m in rules.TIFFIN_MEALS]
        messes.append({"hostel": h["name"], "residents": h["residents"], "meals": meals})
    tickets: dict[str, dict] = {}
    for r in db.q("SELECT restaurant_id, restaurant_name, item_name, slot, COUNT(*) AS n FROM plan_meals WHERE meal_date = ? AND skipped = 0 "
                  "GROUP BY restaurant_id, item_name, slot ORDER BY slot, n DESC", (d.isoformat(),)):
        t = tickets.setdefault(r["restaurant_id"], {"id": r["restaurant_id"], "name": r["restaurant_name"], "total": 0, "lines": []})
        t["total"] += r["n"]
        t["lines"].append({"item": r["item_name"], "slot_label": rules.SLOT_BY_KEY[r["slot"]].label, "count": r["n"]})
    restaurants = sorted(tickets.values(), key=lambda t: -t["total"])
    return {"date": d.isoformat(), "day_name": DAY_NAMES[d.weekday()], "final": now >= cutoff, "cutoff": cutoff.isoformat(), "messes": messes,
            "restaurants": restaurants, "plates_not_cooked": sum(m["on_leave"] for x in messes for m in x["meals"]),
            "tiffin_meals": sum(t["total"] for t in restaurants)}


def leave_counts_all(d: date) -> dict[tuple[str, str], int]:
    out = {}
    for h in db.q("SELECT id FROM hostels WHERE kind = 'hostel'"):
        for (_, meal), n in leave_counts(h["id"], d, d).items():
            out[(h["id"], meal)] = n
    return out


# ------------------------------------------------------------------ demand forecast
def _skip_rate() -> float:
    now = clock.now()
    done = [r for r in db.q("SELECT meal_date, skipped FROM plan_meals WHERE meal_date <= ?", ((now.date() + timedelta(days=1)).isoformat(),))
            if cutoff_for(date.fromisoformat(r["meal_date"])) <= now]
    return forecast.skip_rate(sum(r["skipped"] for r in done), len(done))


def _expected_new(hostel_id: str, ws: date) -> dict[tuple[int, str], float]:
    """Expected extra bookings per (day, meal) from residents who haven't booked, using the mess menu."""
    key = ("expected", hostel_id, ws.isoformat(), clock.now().strftime("%Y-%m-%dT%H"))
    with _lock:
        hit = _cache.get(key)
        if hit and time.time() - hit[0] < 300:
            return hit[1]
    menu = get_menu(hostel_id, ws)
    out: dict[tuple[int, str], float] = {}
    if menu is None:
        return out
    model = get_model()
    ratings, prior = ratings_for(hostel_id)
    residents = [{**r, "dislikes": json.loads(r["dislikes"])} for r in
                 db.q("SELECT id, dislikes, skip_propensity FROM students WHERE hostel_id = ? AND onboarded = 1", (hostel_id,))]
    booked = {(r["student_id"], r["meal_date"], r["meal"]) for r in
              db.q("SELECT student_id, meal_date, meal FROM plan_meals WHERE meal_date >= ? AND meal_date < ? AND skipped = 0",
                   (ws.isoformat(), (ws + timedelta(days=7)).isoformat()))}
    for day in range(7):
        for meal in rules.TIFFIN_MEALS:
            dishes = menu[day].get(meal, [])
            if not dishes:
                continue
            d = (ws + timedelta(days=day)).isoformat()
            st = meal_static(dishes, meal, day, ratings, prior)
            X = [[f[k] for k in FEATURES] for f in (features_for(st, r["dislikes"], r["skip_propensity"])
                                                    for r in residents if (r["id"], d, meal) not in booked)]
            if not X:
                continue
            p = model.pipeline.predict_proba(np.array(X))[:, 1]
            out[(day, meal)] = float((p * (p >= FLAG_THRESHOLD)).sum() * P_BOOK_GIVEN_FLAGGED)
    with _lock:
        _cache[key] = (time.time(), out)
    return out


def forecast_week(which: str = "this") -> dict:
    now = clock.now()
    ws = week_start(now) + (timedelta(days=7) if which == "next" else timedelta(0))
    p_skip = _skip_rate()
    places = db.q("SELECT id, name, gate, kind FROM hostels ORDER BY kind = 'hostel' DESC, id")
    by_cell: dict[tuple, list[float]] = defaultdict(list)
    by_partner: dict[tuple, list[float]] = defaultdict(list)
    for m in db.q("SELECT pm.*, s.hostel_id FROM plan_meals pm JOIN students s ON s.id = pm.student_id WHERE pm.meal_date >= ? AND pm.meal_date < ?",
                  (ws.isoformat(), (ws + timedelta(days=7)).isoformat())):
        st = meal_status(m, now)
        if st == "skipped":
            continue
        p = 1.0 if st in ("locked", "delivered") else 1 - p_skip
        day = date.fromisoformat(m["meal_date"]).weekday()
        by_cell[(m["hostel_id"], day, m["meal"])].append(p)
        by_partner[(m["restaurant_id"], day, m["slot"])].append(p)

    grid, headline = [], None
    for h in places:
        exp = _expected_new(h["id"], ws) if h["kind"] == "hostel" else {}
        rows = []
        for day in range(7):
            for meal in rules.TIFFIN_MEALS:
                ps = by_cell.get((h["id"], day, meal), [])
                pb = forecast.poisson_binomial(ps)
                still_open = now < cutoff_for(ws + timedelta(days=day))
                extra = exp.get((day, meal), 0.0) if still_open else 0.0
                total = pb["mean"] + extra
                sd = math.sqrt(pb["sd"] ** 2 + extra)  # new bookings ~ Poisson
                cell = {"day": day, "day_name": DAY_NAMES[day], "meal": meal, "booked": len(ps), "new_expected": round(extra, 1),
                        "total": round(total, 1), "low": max(0, math.floor(total - forecast.Z80 * sd)),
                        "high": math.ceil(total + forecast.Z80 * sd), "final": not still_open}
                rows.append(cell)
                if still_open and (headline is None or cell["total"] > headline["total"]):
                    headline = {**cell, "hostel": h["name"]}
        grid.append({"hostel_id": h["id"], "hostel": h["name"], "gate": h["gate"], "kind": h["kind"], "cells": rows})

    partners = []
    for rid in catalog.PARTNER_IDS:
        cells = []
        for day in range(7):
            for slot in rules.SLOTS:
                pb = forecast.poisson_binomial(by_partner.get((rid, day, slot.key), []))
                if pb["mean"] > 0:
                    cells.append({"day": day, "day_name": DAY_NAMES[day], "slot": slot.key, "slot_label": slot.label, **pb})
        partners.append({"id": rid, "name": catalog.RESTAURANT_BY_ID[rid]["name"], "week_total": round(sum(c["mean"] for c in cells), 1),
                         "cells": cells})
    partners.sort(key=lambda p: -p["week_total"])
    return {"week_start": ws.isoformat(), "plan_skip_rate": round(p_skip, 3), "p_book_given_flagged": P_BOOK_GIVEN_FLAGGED,
            "hostels": grid, "partners": partners, "headline": headline}


# ------------------------------------------------------------------ gate drops
def gate_drops(day: str | None = None) -> dict:
    now = clock.now()
    d = date.fromisoformat(day) if day else now.date()
    drops: dict[tuple, dict] = {}
    for m in db.q("SELECT pm.*, h.name AS hostel, h.gate FROM plan_meals pm JOIN students s ON s.id = pm.student_id JOIN hostels h ON h.id = s.hostel_id "
                  "WHERE pm.meal_date = ? AND pm.skipped = 0", (d.isoformat(),)):
        e = drops.setdefault((m["hostel"], m["slot"]), {"hostel": m["hostel"], "gate": m["gate"], "slot": m["slot"],
                                                        "slot_label": rules.SLOT_BY_KEY[m["slot"]].label, "orders": 0,
                                                        "restaurants": defaultdict(int), "status": meal_status(m, now)})
        e["orders"] += 1
        e["restaurants"][m["restaurant_name"]] += 1
    out = []
    order = {s.key: n for n, s in enumerate(rules.SLOTS)}
    for e in sorted(drops.values(), key=lambda e: (order[e["slot"]], e["hostel"])):
        e["riders"] = max(1, math.ceil(e["orders"] / rules.RIDER_CAPACITY_PER_DROP))
        e["pickups"] = len(e["restaurants"])
        e["restaurants"] = sorted(({"name": k, "orders": v} for k, v in e["restaurants"].items()), key=lambda x: -x["orders"])
        e["meets_target"] = e["orders"] >= rules.TARGET_ORDERS_PER_GATE_DROP
        out.append(e)
    total = sum(e["orders"] for e in out)
    return {"date": d.isoformat(), "drops": out, "orders": total, "avg_orders_per_drop": round(total / len(out), 1) if out else 0,
            "target": rules.TARGET_ORDERS_PER_GATE_DROP, "rider_capacity": rules.RIDER_CAPACITY_PER_DROP}


# ------------------------------------------------------------------ partner quality
def partner_quality() -> dict:
    since = (clock.now().date() - timedelta(days=28)).isoformat()
    rows = db.q("SELECT restaurant_id, rating FROM plan_meals WHERE rating IS NOT NULL AND meal_date >= ?", (since,))
    agg: dict[str, list[int]] = defaultdict(list)
    for r in rows:
        agg[r["restaurant_id"]].append(r["rating"])
    out = []
    for rid in catalog.PARTNER_IDS:
        rs = agg.get(rid, [])
        # Bayesian average so a partner with 3 ratings can't top or bottom the table by luck
        bayes = (sum(rs) + 4.0 * 10) / (len(rs) + 10)
        out.append({"id": rid, "name": catalog.RESTAURANT_BY_ID[rid]["name"], "ratings": len(rs),
                    "avg": round(sum(rs) / len(rs), 2) if rs else None, "score": round(bayes, 2),
                    "distance_km": catalog.RESTAURANT_BY_ID[rid]["distanceKm"]})
    out.sort(key=lambda r: -r["score"])
    eligible = [r for r in out if r["ratings"] >= 10]
    if eligible:
        eligible[-1]["replace"] = True
    return {"partners": out, "window_days": 28, "rule": "Each week, the lowest-rated partner with 10 or more ratings is reviewed.",
            "avg_rating": round(sum(r["rating"] for r in rows) / len(rows), 2) if rows else None}


# ------------------------------------------------------------------ unit economics of the reward ladder
def ladder_rewards(orders_by_week: list[int], run_days: int) -> list[dict]:
    """Face value of everything a student earns over a spell of good weeks, straight from rules.py."""
    streak = sum(rules.streak_coupon(w) for w in range(1, len(orders_by_week) + 1))
    total = sum(orders_by_week)
    badges = sum(b.bonus_value_rs for b in rules.BADGES if total >= b.orders)
    run = sum(b.value_rs for b in rules.RUN_BONUSES if run_days >= b.days)
    return [{"part": "Streak coupons", "rs": streak}, {"part": "Badge rewards", "rs": badges}, {"part": "Daily Run bonuses", "rs": run}]


PATTERNS = (
    {"key": "steady", "name": "Steady: 2 orders a week, 10 weeks", "weeks": [2] * 10, "run_days": 0},
    {"key": "regular", "name": "Regular: 3 orders a week, 10 weeks", "weeks": [3] * 10, "run_days": 0},
    {"key": "run", "name": "Daily Run: every day for 4 weeks and 2 days", "weeks": [7] * 4 + [2], "run_days": 30},
)


def economics(margin_pct: float = rules.CONTRIBUTION_MARGIN_PCT, order_rs: float = rules.TYPICAL_ORDER_RS,
              redemption_pct: float = rules.REWARD_REDEMPTION_PCT, cofund_pct: float = rules.REWARD_COFUND_PCT,
              baseline_per_week: float = rules.BASELINE_ORDERS_PER_WEEK) -> dict:
    """Does the ladder pay for itself? Reward cost against the contribution of orders that would not have happened."""
    m_order = order_rs * margin_pct / 100
    share = redemption_pct / 100 * (1 - cofund_pct / 100)
    out = []
    for p in PATTERNS:
        parts = ladder_rewards(p["weeks"], p["run_days"])
        face = sum(x["rs"] for x in parts)
        orders = sum(p["weeks"])
        extra = max(0.0, orders - baseline_per_week * len(p["weeks"]))
        earned, cost = extra * m_order, face * share
        out.append({"key": p["key"], "name": p["name"], "orders": orders, "extra_orders": round(extra, 1), "parts": parts, "face_rs": face,
                    "contribution_rs": round(earned), "cost_rs": round(cost), "net_rs": round(earned) - round(cost),
                    "full_cost_net_rs": round(earned) - face,       # every reward used and paid by Swiggy alone
                    "cost_per_extra_order_rs": round(cost / extra, 1) if extra else None, "pays": earned >= cost,
                    # the largest share of face value Swiggy can carry before the pattern loses money
                    "breakeven_share_pct": round(min(1.0, earned / face) * 100) if face else 100})
    meal = rules.TYPICAL_TIFFIN_MEAL_RS
    tiffin = [{"badge": b.name, "pct": b.tiffin_pct, "discount_rs": round(meal * b.tiffin_pct / 100, 1),
               "contribution_rs": round(meal * margin_pct / 100, 1)} for b in rules.BADGES]
    return {"margin_per_order_rs": round(m_order, 1), "swiggy_share_pct": round(share * 100), "patterns": out, "tiffin": tiffin, "tiffin_meal_rs": meal,
            "inputs": {"margin_pct": margin_pct, "order_rs": order_rs, "redemption_pct": redemption_pct, "cofund_pct": cofund_pct,
                       "baseline_per_week": baseline_per_week},
            "stop_rule": f"If rewards cost more than ₹{rules.STOP_RULE_RS_PER_EXTRA_ORDER:g} per extra order by week "
                         f"{rules.STOP_RULE_CHECK_WEEK}, cut the Daily Run bonuses first."}


# ------------------------------------------------------------------ overview and MCP log
def mcp_log(limit: int = 50) -> list[dict]:
    rows = db.q("SELECT * FROM mcp_calls ORDER BY id DESC LIMIT ?", (min(limit, 200),))
    return [{**r, "args": json.loads(r["args"]), "ok": bool(r["ok"])} for r in rows]


def overview() -> dict:
    now = clock.now()
    ws = week_start(now)
    one = lambda sql, *a: db.one(sql, a)["n"]  # noqa: E731
    week = db.q("SELECT student_id, mode, skipped, price_rs FROM plan_meals WHERE meal_date >= ? AND meal_date < ?",
                (ws.isoformat(), (ws + timedelta(days=7)).isoformat()))
    active = [m for m in week if not m["skipped"]]
    return {"now": now.isoformat(), "enrolled": one("SELECT COUNT(*) AS n FROM students WHERE onboarded = 1"),
            "light_users": one("SELECT COUNT(*) AS n FROM students WHERE onboarded = 1 AND orders_last_month <= ?",
                               rules.LIGHT_USER_MAX_ORDERS_LAST_MONTH),
            "tiffin_meals": len(active), "tiffin_students": len({m["student_id"] for m in active}),
            "leave_meals": sum(m["mode"] == "leave" for m in active), "full_meals": sum(m["mode"] == "full" for m in active),
            "skipped": len(week) - len(active), "tiffin_value_rs": round(sum(m["price_rs"] for m in active)),
            "tomorrow": {k: v for k, v in night_before().items() if k in ("date", "day_name", "final", "cutoff", "plates_not_cooked", "tiffin_meals")}}
