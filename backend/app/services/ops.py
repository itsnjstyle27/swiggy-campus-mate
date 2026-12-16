"""Swiggy-side views: partner demand forecast, gate-drop batching, partner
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
from .mess_shield import get_menu, meal_status, ratings_for

P_SUBSCRIBE_GIVEN_FLAGGED = 0.12  # ASSUMPTION until the concept test: share of flagged residents who book
_cache: dict[tuple, tuple[float, dict]] = {}
_lock = threading.Lock()


def _skip_rate() -> float:
    now = clock.now()
    rows = db.q("SELECT meal_date, slot, skipped FROM plan_meals WHERE meal_date <= ?", (now.date().isoformat(),))
    done = [r for r in rows if cutoff_for(date.fromisoformat(r["meal_date"]), r["slot"]) <= now]
    return forecast.skip_rate(sum(r["skipped"] for r in done), len(done))


def _expected_new(hostel_id: str, ws: date) -> dict[tuple[int, str], float]:
    """Expected extra bookings per (day, meal) from residents who haven't booked, using the menu."""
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
        for meal in rules.SHIELDABLE_MEALS:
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
            out[(day, meal)] = float((p * (p >= FLAG_THRESHOLD)).sum() * P_SUBSCRIBE_GIVEN_FLAGGED)
    with _lock:
        _cache[key] = (time.time(), out)
    return out


def forecast_week(which: str = "next") -> dict:
    now = clock.now()
    ws = week_start(now) + (timedelta(days=7) if which == "next" else timedelta(0))
    p_skip = _skip_rate()
    hostels = db.q("SELECT id, name, gate FROM hostels ORDER BY id")
    meals = db.q("SELECT * FROM plan_meals WHERE meal_date >= ? AND meal_date < ?", (ws.isoformat(), (ws + timedelta(days=7)).isoformat()))
    by_cell: dict[tuple, list[float]] = defaultdict(list)
    by_partner: dict[tuple, list[float]] = defaultdict(list)
    host_of = {r["id"]: r["hostel_id"] for r in db.q("SELECT id, hostel_id FROM students")}
    rest_share: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))
    for m in meals:
        st = meal_status(m, now)
        if st == "skipped":
            continue
        p = 1.0 if st in ("locked", "delivered") else 1 - p_skip
        day = date.fromisoformat(m["meal_date"]).weekday()
        h = host_of.get(m["student_id"], "?")
        by_cell[(h, day, m["meal"])].append(p)
        by_partner[(m["restaurant_id"], day, m["slot"])].append(p)
        rest_share[h][m["restaurant_id"]] += 1

    grid = []
    headline = None
    for h in hostels:
        exp = _expected_new(h["id"], ws)
        rows = []
        for day in range(7):
            for meal in rules.SHIELDABLE_MEALS:
                pb = forecast.poisson_binomial(by_cell.get((h["id"], day, meal), []))
                extra = exp.get((day, meal), 0.0) if now < cutoff_for(ws + timedelta(days=day), rules.DEFAULT_SLOT_FOR_MEAL[meal]) else 0.0
                total = pb["mean"] + extra
                sd = math.sqrt(pb["sd"] ** 2 + extra)  # new bookings ~ Poisson
                cell = {"day": day, "day_name": DAY_NAMES[day], "meal": meal, "booked": len(by_cell.get((h["id"], day, meal), [])),
                        "booked_expected": pb["mean"], "new_expected": round(extra, 1), "total": round(total, 1),
                        "low": max(0, math.floor(total - forecast.Z80 * sd)), "high": math.ceil(total + forecast.Z80 * sd)}
                rows.append(cell)
                if headline is None or cell["total"] > headline["total"]:
                    headline = {**cell, "hostel": h["name"]}
        grid.append({"hostel_id": h["id"], "hostel": h["name"], "gate": h["gate"], "cells": rows})

    partners = []
    for rid in catalog.PARTNER_IDS:
        r = catalog.RESTAURANT_BY_ID[rid]
        cells = []
        for day in range(7):
            for slot in rules.SLOTS:
                pb = forecast.poisson_binomial(by_partner.get((rid, day, slot.key), []))
                if pb["mean"] > 0:
                    cells.append({"day": day, "day_name": DAY_NAMES[day], "slot": slot.key, "slot_label": slot.label, **pb})
        partners.append({"id": rid, "name": r["name"], "week_total": round(sum(c["mean"] for c in cells), 1), "cells": cells})
    partners.sort(key=lambda p: -p["week_total"])
    return {"week_start": ws.isoformat(), "plan_skip_rate": round(p_skip, 3), "p_subscribe_given_flagged": P_SUBSCRIBE_GIVEN_FLAGGED,
            "hostels": grid, "partners": partners, "headline": headline,
            "method": "Booked meals: Poisson-binomial with Beta-smoothed skip rate. New bookings: menu model P(skip) x P(book | flagged). 80% intervals."}


def gate_drops(day: str | None = None) -> dict:
    now = clock.now()
    d = date.fromisoformat(day) if day else now.date()
    rows = db.q("SELECT pm.*, s.hostel_id FROM plan_meals pm JOIN students s ON s.id = pm.student_id WHERE pm.meal_date = ? AND pm.skipped = 0", (d.isoformat(),))
    hostels = {h["id"]: h for h in db.q("SELECT id, name, gate FROM hostels")}
    drops: dict[tuple, dict] = {}
    for m in rows:
        k = (m["hostel_id"], m["slot"])
        e = drops.setdefault(k, {"hostel": hostels[m["hostel_id"]]["name"], "gate": hostels[m["hostel_id"]]["gate"], "slot": m["slot"],
                                 "slot_label": rules.SLOT_BY_KEY[m["slot"]].label, "orders": 0, "restaurants": defaultdict(int),
                                 "status": meal_status(m, now), "cutoff": cutoff_for(d, m["slot"]).isoformat()})
        e["orders"] += 1
        e["restaurants"][m["restaurant_name"]] += 1
    out = []
    for e in drops.values():
        e["riders"] = max(1, math.ceil(e["orders"] / rules.RIDER_CAPACITY_PER_DROP))
        e["pickups"] = len(e["restaurants"])
        e["restaurants"] = sorted(({"name": k, "orders": v} for k, v in e["restaurants"].items()), key=lambda x: -x["orders"])
        e["meets_target"] = e["orders"] >= rules.TARGET_ORDERS_PER_GATE_DROP
        out.append(e)
    out.sort(key=lambda e: (e["slot"], e["hostel"]))
    total = sum(e["orders"] for e in out)
    return {"date": d.isoformat(), "drops": out, "orders": total,
            "avg_orders_per_drop": round(total / len(out), 1) if out else 0, "target": rules.TARGET_ORDERS_PER_GATE_DROP,
            "rider_capacity": rules.RIDER_CAPACITY_PER_DROP}


def partner_quality() -> dict:
    now = clock.now()
    since = (now.date() - timedelta(days=28)).isoformat()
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
    return {"partners": out, "window_days": 28, "rule": "Weekly: the lowest-rated partner (10+ ratings) is replaced.",
            "avg_rating": round(sum(r["rating"] for r in rows) / len(rows), 2) if rows else None}


def economics(margin_pct: float = rules.CONTRIBUTION_MARGIN_PCT, order_rs: float = rules.TYPICAL_ORDER_RS,
              meal_rs: float = rules.TYPICAL_MESS_SHIELD_MEAL_RS, cofund_pct: float = rules.DINEOUT_COFUND_PCT) -> dict:
    m_order = order_rs * margin_pct / 100
    m_meal = meal_rs * margin_pct / 100
    out = []
    for b in rules.BADGES:
        cost = b.bonus_value_rs if b.bonus_channel == "instamart" else b.bonus_value_rs * (1 - cofund_pct / 100)
        out.append({"badge": b.name, "swiggy_cost_rs": round(cost, 1),
                    "extra_orders_needed_order": math.ceil(cost / m_order) if m_order > 0 else None,
                    "extra_orders_needed_meal": math.ceil(cost / m_meal) if m_meal > 0 else None,
                    "extra_orders_streak_holder_4_weeks": "Up to 6",
                    "clears_if_half_new": (6 * 0.5) >= math.ceil(cost / m_order) if m_order > 0 else False})
    return {"margin_per_order_rs": round(m_order, 2), "margin_per_meal_rs": round(m_meal, 2), "badges": out,
            "inputs": {"margin_pct": margin_pct, "order_rs": order_rs, "meal_rs": meal_rs, "cofund_pct": cofund_pct},
            "stop_rule": f"If reward cost per extra order exceeds ₹{rules.STOP_RULE_RS_PER_EXTRA_ORDER} by week {rules.STOP_RULE_CHECK_WEEK}, cut the Gold bonus."}


def mcp_log(limit: int = 50) -> list[dict]:
    rows = db.q("SELECT * FROM mcp_calls ORDER BY id DESC LIMIT ?", (min(limit, 200),))
    return [{**r, "args": json.loads(r["args"]), "ok": bool(r["ok"])} for r in rows]


def overview() -> dict:
    now = clock.now()
    ws = week_start(now)
    enrolled = db.one("SELECT COUNT(*) AS n FROM students WHERE onboarded = 1")["n"]
    light = db.one("SELECT COUNT(*) AS n FROM students WHERE onboarded = 1 AND orders_last_month <= ?", (rules.LIGHT_USER_MAX_ORDERS_LAST_MONTH,))["n"]
    week_meals = db.q("SELECT * FROM plan_meals WHERE meal_date >= ? AND meal_date < ?", (ws.isoformat(), (ws + timedelta(days=7)).isoformat()))
    active = [m for m in week_meals if not m["skipped"]]
    subs = len({m["student_id"] for m in active})
    return {"now": now.isoformat(), "enrolled": enrolled, "light_users": light, "meals_this_week": len(active),
            "subscribers_this_week": subs, "skipped_this_week": len(week_meals) - len(active),
            "gmv_this_week_rs": round(sum(m["price_rs"] for m in active), 0)}

