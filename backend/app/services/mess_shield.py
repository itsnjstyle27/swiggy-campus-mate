"""Mess Shield: read the hostel's mess menu, flag this student's bad meals,
fetch replacements through Swiggy Food MCP, and book them for a gate-drop slot.

Meal lifecycle is derived from the clock, never from a background job:
  scheduled (before cut-off: change or skip freely, not charged)
  -> locked (after cut-off: charged from the wallet, partner cooks)
  -> delivered (after the slot time: counts toward Attendance, can be rated)
  skipped (before cut-off: never charged; balance carries over)
"""
from __future__ import annotations

import json
import threading
from datetime import date, datetime, timedelta

from .. import clock, db
from ..config import settings
from ..domain import rules
from ..domain.timeutil import DAY_NAMES, cutoff_for, drop_time, week_start
from ..mcp import catalog
from ..ml import recommender
from ..ml.meal_model import FLAG_THRESHOLD, get_model
from . import attendance, students, swiggy
from .students import Invalid

MEALS_SHOWN = ("breakfast", "lunch", "snacks", "dinner")
_cache_lock = threading.Lock()
_candidates: dict[tuple[str, str], dict[str, dict]] = {}


# ------------------------------------------------------------------ helpers
def resolve_week(which: str) -> date:
    cur = week_start(clock.now())
    if which in ("this", "", None):
        return cur
    if which == "next":
        return cur + timedelta(days=7)
    try:
        ws = week_start(date.fromisoformat(which))
    except ValueError as e:
        raise Invalid("Week must be 'this', 'next' or a date.") from e
    if ws < cur - timedelta(days=28) or ws > cur + timedelta(days=7):
        raise Invalid("Only recent weeks and next week can be viewed.")
    return ws


def ratings_for(hostel_id: str) -> tuple[dict[str, tuple[int, float]], float]:
    rows = db.q("SELECT dish, n, mean FROM dish_ratings WHERE hostel_id = ?", (hostel_id,))
    ratings = {r["dish"]: (r["n"], r["mean"]) for r in rows}
    total = sum(n for n, _ in ratings.values()) or 1
    prior = sum(n * m for n, m in ratings.values()) / total if ratings else 3.3
    return ratings, prior


def get_menu(hostel_id: str, ws: date) -> list[dict[str, list[str]]] | None:
    rows = db.q("SELECT day, meal, dishes, updated_by, updated_at FROM mess_menus WHERE hostel_id = ? AND week_start = ?",
                (hostel_id, ws.isoformat()))
    if not rows:
        return None
    menu: list[dict[str, list[str]]] = [{} for _ in range(7)]
    for r in rows:
        menu[r["day"]][r["meal"]] = json.loads(r["dishes"])
    return menu


def meal_status(m: dict, now: datetime) -> str:
    if m["skipped"]:
        return "skipped"
    d = date.fromisoformat(m["meal_date"])
    if now < cutoff_for(d, m["slot"]):
        return "scheduled"
    if now < drop_time(d, m["slot"]):
        return "locked"
    return "delivered"


def _meal_json(m: dict, now: datetime) -> dict:
    d = date.fromisoformat(m["meal_date"])
    return {
        "id": m["id"], "date": m["meal_date"], "day": d.weekday(), "day_name": DAY_NAMES[d.weekday()], "meal": m["meal"],
        "slot": m["slot"], "slot_label": rules.SLOT_BY_KEY[m["slot"]].label, "restaurant_id": m["restaurant_id"],
        "restaurant_name": m["restaurant_name"], "item_id": m["item_id"], "item_name": m["item_name"], "is_veg": bool(m["is_veg"]),
        "menu_price": m["menu_price"], "price_rs": m["price_rs"], "badge_pct": m["badge_pct"],
        "status": meal_status(m, now), "cutoff": cutoff_for(d, m["slot"]).isoformat(),
        "drop_at": drop_time(d, m["slot"]).isoformat(), "rating": m["rating"], "reasons": json.loads(m["reasons"] or "[]"),
    }


def _plannable(ws: date, day: int, meal: str, now: datetime) -> bool:
    d = ws + timedelta(days=day)
    return now < cutoff_for(d, rules.DEFAULT_SLOT_FOR_MEAL[meal])


# ------------------------------------------------------------------ week view
def week_view(sid: str, which: str = "this") -> dict:
    now = clock.now()
    ws = resolve_week(which)
    s = students.get(sid)
    menu = get_menu(s["hostel_id"], ws)
    plan_rows = db.q("SELECT * FROM plan_meals WHERE student_id = ? AND meal_date >= ? AND meal_date < ? ORDER BY meal_date, slot",
                     (sid, ws.isoformat(), (ws + timedelta(days=7)).isoformat()))
    plan = [_meal_json(m, now) for m in plan_rows]
    badge_pct = attendance.badge_discount_pct(sid)
    base = {"week_start": ws.isoformat(), "which": which, "now": now.isoformat(), "hostel": s["hostel_name"],
            "plan": plan, "badge_pct": badge_pct, "threshold": FLAG_THRESHOLD, "max_meals": rules.MAX_SHIELDED_MEALS_PER_WEEK,
            "student_max_meals": s["max_meals_per_week"], "slots": [{"key": x.key, "label": x.label, "meal": x.meal} for x in rules.SLOTS]}
    if menu is None:
        prev = get_menu(s["hostel_id"], ws - timedelta(days=7))
        return base | {"menu_status": "missing", "can_copy_last_week": prev is not None, "days": []}

    model = get_model()
    ratings, prior = ratings_for(s["hostel_id"])
    skip_hist = float(db.one("SELECT skip_propensity FROM students WHERE id = ?", (sid,))["skip_propensity"])
    planned = {(m["day"], m["meal"]): m for m in plan}
    scored = []
    days = []
    for day in range(7):
        meals = []
        for meal in MEALS_SHOWN:
            dishes = menu[day].get(meal, [])
            entry = {"key": f"{day}-{meal}", "meal": meal, "dishes": dishes, "shieldable": meal in rules.SHIELDABLE_MEALS}
            if meal in rules.SHIELDABLE_MEALS and dishes:
                sc = model.score(dishes, meal, day, s["dislikes"], skip_hist, ratings, prior)
                plannable = _plannable(ws, day, meal, now)
                entry |= {"p_skip": sc.p_skip, "reasons": sc.reasons, "disliked": sc.disliked, "plannable": plannable,
                          "cutoff": cutoff_for(ws + timedelta(days=day), rules.DEFAULT_SLOT_FOR_MEAL[meal]).isoformat(),
                          "planned": planned.get((day, meal))}
                scored.append(entry)
            meals.append(entry)
        days.append({"day": day, "day_name": DAY_NAMES[day], "date": (ws + timedelta(days=day)).isoformat(), "meals": meals})

    cap = min(s["max_meals_per_week"], rules.MAX_SHIELDED_MEALS_PER_WEEK)
    open_bad = sorted([e for e in scored if e["plannable"] and e["p_skip"] >= FLAG_THRESHOLD and not e["planned"]],
                      key=lambda e: -e["p_skip"])
    remaining = max(0, cap - sum(1 for m in plan if m["status"] != "skipped"))
    flagged = {e["key"] for e in open_bad[:remaining]}
    for e in scored:
        e["flagged"] = e["key"] in flagged
    edited = db.one("SELECT updated_by, updated_at FROM mess_menus WHERE hostel_id = ? AND week_start = ? ORDER BY updated_at DESC LIMIT 1",
                    (s["hostel_id"], ws.isoformat()))
    return base | {"menu_status": "ready", "days": days, "flagged": sorted(flagged),
                   "menu_updated_by": edited["updated_by"] if edited else None,
                   "menu_updated_at": edited["updated_at"] if edited else None,
                   "bad_meals_this_week": sum(1 for e in scored if e["p_skip"] >= FLAG_THRESHOLD)}


# ------------------------------------------------------------------ suggestions (Food MCP)
LIVE_SUGGEST_QUERIES = 4


def _is_partner(rid: str, rest: dict) -> bool:
    if settings.mcp_mode == "live":
        return float(rest.get("distanceKm", 99)) <= rules.PARTNER_RADIUS_KM
    return rid in catalog.PARTNER_IDS


def _confirm_dish(c: dict, badge_pct: float) -> tuple[float, float, bool]:
    """Put the dish in a Swiggy cart before any money moves: it must still be on the menu and in stock.

    Returns (menu price as Swiggy prices it now, final price for the student, confirmed by Swiggy).
    When Swiggy is busy the saved price is used and the meal is re-checked before its cut-off (confirmed=False).
    """
    view = swiggy.price_cart(c["restaurant_id"], [{"menu_item_id": c["item_id"], "quantity": 1}])
    line = swiggy.cart_line(view, c["item_id"])
    if not line or line.get("in_stock") is False:
        raise Invalid(f"{c['name']} from {c['restaurant_name']} isn't available right now. Refresh suggestions and pick again.")
    menu_price = swiggy.line_price(line, view)
    if menu_price <= 0:
        raise Invalid(f"Swiggy couldn't price {c['name']}. Try another dish.")
    after_partner, price = recommender.price_for(menu_price, badge_pct)
    if not rules.MESS_SHIELD_PRICE_MIN_RS <= after_partner <= rules.MESS_SHIELD_PRICE_MAX_RS:
        raise Invalid(f"{c['name']} now costs ₹{menu_price:g} on Swiggy, outside Mess Shield's "
                      f"₹{rules.MESS_SHIELD_PRICE_MIN_RS}–{rules.MESS_SHIELD_PRICE_MAX_RS}. Pick another dish.")
    return menu_price, price, not view.get("estimated")


def suggest(sid: str, which: str, meal_keys: list[str] | None = None) -> dict:
    now = clock.now()
    ws = resolve_week(which)
    view = week_view(sid, which)
    if view["menu_status"] != "ready":
        raise Invalid("Add this week's mess menu first.")
    s = students.get(sid)
    by_key = {m["key"]: m for d in view["days"] for m in d["meals"] if m.get("shieldable") and m.get("dishes")}
    keys = meal_keys or view["flagged"]
    keys = [k for k in keys if k in by_key]
    if not keys:
        return {"week_start": ws.isoformat(), "meals": [], "mcp_calls": 0, "note": "No meals to replace."}
    bad = [k for k in keys if not by_key[k]["plannable"]]
    if bad:
        raise Invalid("The cut-off has passed for " + ", ".join(bad) + ".")

    queries = recommender.queries_for(s["cuisines"], "dinner")
    restaurants: dict[str, dict] = {}
    dishes: dict[str, dict] = {}
    calls = 0
    if settings.mcp_mode == "live":
        queries = queries[:LIVE_SUGGEST_QUERIES]  # each is one Swiggy call; saved for 6 hours after
    for q in queries:
        if settings.mcp_mode == "live":
            # Swiggy's restaurant search returns no dishes; its dish search carries each dish's restaurant,
            # distance and rating, so one call per query is enough (and keeps under the rate limit).
            found = swiggy.search_dishes(q, s["veg"])
            calls += 1
        else:
            data = swiggy.search_restaurants(q)
            calls += 1
            for r in data.get("restaurants", []):
                restaurants[r["id"]] = r
            found = data.get("dishes") or []
        for d in found:
            dishes[d["id"]] = d

    badge_pct = attendance.badge_discount_pct(sid)
    pool: list[recommender.Candidate] = []
    rejected: dict[str, int] = {}
    for d in dishes.values():
        rid = d.get("restaurantId")
        rest = restaurants.get(rid) or {"id": rid, "name": d.get("restaurantName", ""), "avgRating": d.get("restaurantRating"),
                                        "distanceKm": d["distanceKm"] if d.get("distanceKm") is not None else 99}
        if not _is_partner(rid, rest):
            rejected["not a Mess Shield partner"] = rejected.get("not a Mess Shield partner", 0) + 1
            continue
        item = {**d, "menu_item_id": d["id"], "restaurant_id": rid, "restaurant_name": d.get("restaurantName", rest.get("name", ""))}
        ok, why = recommender.eligible(item, rest, veg=s["veg"], dislikes=s["dislikes"], budget_max=s["budget_max"])
        if not ok:
            rejected[why] = rejected.get(why, 0) + 1
            continue
        pool.append(recommender.score(item, rest, s["cuisines"], badge_pct))

    # Restaurants already used by this week's active plan are off-limits (one restaurant per meal, all week).
    taken = {m["restaurant_id"] for m in view["plan"] if m["status"] != "skipped"}
    pool = [c for c in pool if c.restaurant_id not in taken]
    meals = [{"key": k, "p_skip": by_key[k]["p_skip"]} for k in keys]
    assigned = recommender.assign(meals, pool)
    with _cache_lock:
        _candidates[(sid, ws.isoformat())] = {c.item_id: c.as_dict() for c in pool}
    out = []
    for a in assigned:
        m = by_key[a["key"]]
        day, meal = a["key"].split("-")
        out.append({"key": a["key"], "day": int(day), "day_name": DAY_NAMES[int(day)], "meal": meal, "dishes": m["dishes"],
                    "p_skip": m["p_skip"], "reasons": m["reasons"], "pick": a["pick"], "alternatives": a["alternatives"],
                    "default_slot": rules.DEFAULT_SLOT_FOR_MEAL[meal],
                    "slot_options": [x.key for x in rules.SLOTS if x.meal == meal]})
    return {"week_start": ws.isoformat(), "meals": out, "mcp_calls": calls, "mode": settings.mcp_mode,
            "candidates_considered": len(dishes), "eligible": len(pool), "rejected": rejected, "badge_pct": badge_pct,
            "now": now.isoformat()}


# ------------------------------------------------------------------ wallet
def wallet(sid: str) -> dict:
    now = clock.now()
    topups = db.q("SELECT amount_rs, created_at, note FROM wallet_topups WHERE student_id = ? ORDER BY created_at", (sid,))
    meals = [_meal_json(m, now) for m in db.q("SELECT * FROM plan_meals WHERE student_id = ? ORDER BY meal_date", (sid,))]
    charged = [m for m in meals if m["status"] in ("locked", "delivered")]
    reserved = [m for m in meals if m["status"] == "scheduled"]
    skipped = [m for m in meals if m["status"] == "skipped"]
    balance = sum(t["amount_rs"] for t in topups) - sum(m["price_rs"] for m in charged)
    ledger = [{"at": t["created_at"], "kind": "topup", "label": t["note"] or "Top-up", "amount_rs": t["amount_rs"]} for t in topups]
    ledger += [{"at": m["cutoff"], "kind": "charge", "label": f"{m['item_name']} · {m['day_name']} {m['meal']}", "amount_rs": -m["price_rs"]}
               for m in charged]
    ledger.sort(key=lambda e: e["at"], reverse=True)
    return {"balance_rs": round(balance, 2), "reserved_rs": round(sum(m["price_rs"] for m in reserved), 2),
            "available_rs": round(balance - sum(m["price_rs"] for m in reserved), 2),
            "saved_by_skipping_rs": round(sum(m["price_rs"] for m in skipped), 2), "ledger": ledger[:40]}


def topup(sid: str, amount: float) -> dict:
    if not 50 <= amount <= 2000:
        raise Invalid("Top up between ₹50 and ₹2,000.")
    with db.tx() as c:
        c.execute("INSERT INTO wallet_topups(student_id, amount_rs, created_at, note) VALUES (?,?,?,?)",
                  (sid, round(amount, 2), clock.now().isoformat(), "Top-up (simulated UPI)"))
    return wallet(sid)


# ------------------------------------------------------------------ subscribe / change
def subscribe(sid: str, which: str, selections: list[dict]) -> dict:
    now = clock.now()
    ws = resolve_week(which)
    s = students.get(sid)
    if not s["onboarded"]:
        raise Invalid("Finish setting up first.")
    if not selections:
        raise Invalid("Pick at least one meal.")
    view = week_view(sid, which)
    by_key = {m["key"]: m for d in view["days"] for m in d["meals"] if m.get("shieldable") and m.get("dishes")}
    with _cache_lock:
        cands = dict(_candidates.get((sid, ws.isoformat()), {}))
    if not cands:
        suggest(sid, which, [x.get("key") for x in selections])
        with _cache_lock:
            cands = dict(_candidates.get((sid, ws.isoformat()), {}))

    active = [m for m in view["plan"] if m["status"] != "skipped"]
    used_rest = {m["restaurant_id"] for m in active}
    if len(active) + len(selections) > rules.MAX_SHIELDED_MEALS_PER_WEEK:
        raise Invalid(f"Mess Shield replaces up to {rules.MAX_SHIELDED_MEALS_PER_WEEK} meals a week.")
    badge_pct = attendance.badge_discount_pct(sid)
    rows, total = [], 0.0
    n_confirmed = 0
    for sel in selections:
        key, item_id = sel.get("key"), sel.get("item_id")
        m = by_key.get(key)
        if not m:
            raise Invalid(f"Unknown meal {key}.")
        if not m["plannable"]:
            raise Invalid(f"The cut-off has passed for {DAY_NAMES[int(key.split('-')[0])]} {m['meal']}.")
        if m.get("planned"):
            raise Invalid(f"{DAY_NAMES[int(key.split('-')[0])]} {m['meal']} is already in your plan.")
        c = cands.get(item_id)
        if not c:
            raise Invalid("That dish is no longer available. Refresh suggestions.")
        if c["restaurant_id"] in used_rest:
            raise Invalid(f"{c['restaurant_name']} is already in this week's plan. Pick a different restaurant.")
        used_rest.add(c["restaurant_id"])
        slot = sel.get("slot") or rules.DEFAULT_SLOT_FOR_MEAL[m["meal"]]
        if slot not in rules.SLOT_BY_KEY or rules.SLOT_BY_KEY[slot].meal != m["meal"]:
            raise Invalid("Pick a valid drop slot.")
        menu_price, price, confirmed = _confirm_dish(c, badge_pct)
        n_confirmed += confirmed
        total += price
        day = int(key.split("-")[0])
        rows.append((ws + timedelta(days=day), m["meal"], slot, c, menu_price, price, m.get("reasons", [])))

    w = wallet(sid)
    if w["available_rs"] < total:
        raise Invalid(f"Add ₹{int(total - w['available_rs'] + 0.999)} to your wallet to subscribe.")

    with db.tx() as conn:
        conn.execute("INSERT OR IGNORE INTO plans(student_id, week_start, created_at) VALUES (?,?,?)", (sid, ws.isoformat(), now.isoformat()))
        pid = conn.execute("SELECT id FROM plans WHERE student_id = ? AND week_start = ?", (sid, ws.isoformat())).fetchone()["id"]
        for d, meal, slot, c, menu_price, price, reasons in rows:
            conn.execute("DELETE FROM plan_meals WHERE student_id = ? AND meal_date = ? AND meal = ? AND skipped = 1", (sid, d.isoformat(), meal))
            conn.execute("INSERT INTO plan_meals(plan_id, student_id, meal_date, meal, slot, restaurant_id, restaurant_name, item_id, item_name, "
                         "is_veg, menu_price, price_rs, badge_pct, reasons, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                         (pid, sid, d.isoformat(), meal, slot, c["restaurant_id"], c["restaurant_name"], c["item_id"], c["name"],
                          int(c["is_veg"]), menu_price, price, badge_pct, json.dumps(reasons), now.isoformat()))
    return {"week": week_view(sid, which), "wallet": wallet(sid), "booked": len(rows), "total_rs": total,
            "confirmed_with_swiggy": n_confirmed}


def _own_meal(sid: str, meal_id: int) -> dict:
    m = db.one("SELECT * FROM plan_meals WHERE id = ? AND student_id = ?", (meal_id, sid))
    if not m:
        raise Invalid("Meal not found.")
    return m


def change_meal(sid: str, meal_id: int, action: str, item_id: str | None = None, slot: str | None = None) -> dict:
    now = clock.now()
    m = _own_meal(sid, meal_id)
    status = meal_status(m, now)
    if action == "rate":
        raise Invalid("Use the rating endpoint.")
    if status not in ("scheduled", "skipped"):
        raise Invalid("The cut-off has passed. This meal is already being prepared.")
    d = date.fromisoformat(m["meal_date"])
    swap_to = None
    if action == "swap":
        with _cache_lock:
            swap_to = _candidates.get((sid, week_start(d).isoformat()), {}).get(item_id or "")
        if not swap_to:
            raise Invalid("Refresh suggestions and pick again.")
        swap_menu_price, swap_price, _ = _confirm_dish(swap_to, m["badge_pct"])
    if action == "unskip" and status == "skipped" and wallet(sid)["available_rs"] < m["price_rs"]:
        raise Invalid(f"Add ₹{int(m['price_rs'] - wallet(sid)['available_rs'] + 0.999)} to your wallet to bring this meal back.")
    with db.tx() as c:
        if action == "skip":
            c.execute("UPDATE plan_meals SET skipped = 1 WHERE id = ?", (meal_id,))
        elif action == "unskip":
            if now >= cutoff_for(d, m["slot"]):
                raise Invalid("The cut-off has passed.")
            other = c.execute("SELECT 1 FROM plan_meals WHERE student_id = ? AND meal_date >= ? AND meal_date < ? AND skipped = 0 "
                              "AND restaurant_id = ? AND id != ?", (sid, week_start(d).isoformat(),
                                                                    (week_start(d) + timedelta(days=7)).isoformat(),
                                                                    m["restaurant_id"], meal_id)).fetchone()
            if other:
                raise Invalid("That restaurant is already in this week's plan.")
            c.execute("UPDATE plan_meals SET skipped = 0 WHERE id = ?", (meal_id,))
        elif action == "slot":
            if slot not in rules.SLOT_BY_KEY or rules.SLOT_BY_KEY[slot].meal != m["meal"]:
                raise Invalid("Pick a valid drop slot.")
            if now >= cutoff_for(d, slot):
                raise Invalid("Too late for that slot.")
            c.execute("UPDATE plan_meals SET slot = ? WHERE id = ?", (slot, meal_id))
        elif action == "swap":
            cand = swap_to
            clash = c.execute("SELECT 1 FROM plan_meals WHERE student_id = ? AND meal_date >= ? AND meal_date < ? AND skipped = 0 "
                              "AND restaurant_id = ? AND id != ?", (sid, week_start(d).isoformat(),
                                                                    (week_start(d) + timedelta(days=7)).isoformat(),
                                                                    cand["restaurant_id"], meal_id)).fetchone()
            if clash:
                raise Invalid(f"{cand['restaurant_name']} is already in this week's plan.")
            c.execute("UPDATE plan_meals SET restaurant_id = ?, restaurant_name = ?, item_id = ?, item_name = ?, is_veg = ?, "
                      "menu_price = ?, price_rs = ? WHERE id = ?", (cand["restaurant_id"], cand["restaurant_name"], cand["item_id"],
                                                                     cand["name"], int(cand["is_veg"]), swap_menu_price, swap_price, meal_id))
        else:
            raise Invalid("Unknown action.")
    return {"meal": _meal_json(_own_meal(sid, meal_id), now), "wallet": wallet(sid)}


def rate_meal(sid: str, meal_id: int, stars: int) -> dict:
    now = clock.now()
    m = _own_meal(sid, meal_id)
    if meal_status(m, now) != "delivered":
        raise Invalid("You can rate a meal after it's delivered.")
    if not 1 <= stars <= 5:
        raise Invalid("Rate from 1 to 5 stars.")
    with db.tx() as c:
        c.execute("UPDATE plan_meals SET rating = ? WHERE id = ?", (stars, meal_id))
    return _meal_json(_own_meal(sid, meal_id), now)


def upcoming(sid: str) -> list[dict]:
    now = clock.now()
    rows = db.q("SELECT * FROM plan_meals WHERE student_id = ? AND meal_date >= ? ORDER BY meal_date, slot",
                (sid, (now.date() - timedelta(days=1)).isoformat()))
    out = [_meal_json(m, now) for m in rows]
    # keep recent deliveries that still need a rating
    return [m for m in out if m["status"] != "delivered"
            or (m["rating"] is None and datetime.fromisoformat(m["drop_at"]) > now - timedelta(hours=72))]
