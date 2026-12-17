"""Swiggy Tiffin: good, planned meals at a clear price.

Meal Leave   hostel students keep the mess and replace only its bad meals. The
             hostel shares one mess menu; a student taps the meals they want
             leave from, picks replacements and books them together.
Full Tiffin  PG residents, day scholars and students without a mess pick one
             partner, a menu and a delivery time for a week or a month. Every
             meal costs the same, so the plan has one price.

Meal lifecycle is derived from the clock, never from a background job:
  scheduled  before 9 pm the night before: change or skip freely, not charged
  locked     after the cut-off: charged, and the mess and restaurants have the count
  delivered  after the drop time: counts for Attendance, can be rated
  skipped    before the cut-off: never charged, the money stays in the wallet
"""
from __future__ import annotations

import json
import threading
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta

from .. import clock, db
from ..config import settings
from ..domain import rules
from ..domain.timeutil import DAY_NAMES, cutoff_for, drop_time, first_open_date, week_start
from ..mcp import catalog
from ..ml import recommender
from ..ml.meal_model import FLAG_THRESHOLD, get_model
from . import league, students, swiggy
from .students import Invalid

MEALS_SHOWN = ("breakfast", "lunch", "snacks", "dinner")
LIVE_QUERIES = 4  # each is one Swiggy call, saved for 6 hours after
_lock = threading.Lock()
_offered: dict[tuple[str, str], dict[str, dict]] = defaultdict(dict)  # (student, week) -> dishes shown for Meal Leave


# ------------------------------------------------------------------ shared helpers
def resolve_week(which: str) -> date:
    cur = week_start(clock.now())
    if which in ("this", "", None):
        return cur
    if which == "next":
        return cur + timedelta(days=7)
    raise Invalid("Week must be 'this' or 'next'.")


def ratings_for(hostel_id: str) -> tuple[dict[str, tuple[int, float]], float]:
    rows = db.q("SELECT dish, n, mean FROM dish_ratings WHERE hostel_id = ?", (hostel_id,))
    ratings = {r["dish"]: (r["n"], r["mean"]) for r in rows}
    total = sum(n for n, _ in ratings.values()) or 1
    prior = sum(n * m for n, m in ratings.values()) / total if ratings else 3.3
    return ratings, prior


def get_menu(hostel_id: str, ws: date) -> list[dict[str, list[str]]] | None:
    rows = db.q("SELECT day, meal, dishes FROM mess_menus WHERE hostel_id = ? AND week_start = ?", (hostel_id, ws.isoformat()))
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
    if now < cutoff_for(d):
        return "scheduled"
    return "locked" if now < drop_time(d, m["slot"]) else "delivered"


def _meal_json(m: dict, now: datetime) -> dict:
    d = date.fromisoformat(m["meal_date"])
    return {"id": m["id"], "mode": m["mode"], "date": m["meal_date"], "day": d.weekday(), "day_name": DAY_NAMES[d.weekday()],
            "meal": m["meal"], "slot": m["slot"], "slot_label": rules.SLOT_BY_KEY[m["slot"]].label,
            "restaurant_id": m["restaurant_id"], "restaurant_name": m["restaurant_name"], "item_id": m["item_id"],
            "item_name": m["item_name"], "is_veg": bool(m["is_veg"]), "price_rs": m["price_rs"], "status": meal_status(m, now),
            "open": now < cutoff_for(d), "cutoff": cutoff_for(d).isoformat(), "drop_at": drop_time(d, m["slot"]).isoformat(),
            "rating": m["rating"], "instead_of": json.loads(m["instead_of"])}


def _meals(sid: str, lo: date, hi: date) -> list[dict]:
    return db.q("SELECT * FROM plan_meals WHERE student_id = ? AND meal_date >= ? AND meal_date <= ? ORDER BY meal_date, meal DESC",
                (sid, lo.isoformat(), hi.isoformat()))


def _valid_slot(slot: str | None, meal: str) -> str:
    slot = slot or rules.DEFAULT_SLOT_FOR_MEAL[meal]
    if slot not in rules.SLOT_BY_KEY or rules.SLOT_BY_KEY[slot].meal != meal:
        raise Invalid("Pick a valid delivery time.")
    return slot


def _is_partner(rid: str, distance_km: float | None) -> bool:
    if settings.mcp_mode == "live":
        return distance_km is not None and distance_km <= rules.PARTNER_RADIUS_KM
    return rid in catalog.PARTNER_IDS


def _need_money(sid: str, total: float) -> None:
    have = wallet(sid)["available_rs"]
    if have < total:
        raise Invalid(f"Add ₹{int(total - have + 0.999)} to your Tiffin wallet to book this.")


def _insert_meals(c, plan_id: int, sid: str, mode: str, rows: list[dict], now: datetime) -> None:
    for r in rows:
        # A meal skipped earlier can be booked again; a live booking for the same meal is refused before we get here.
        c.execute("DELETE FROM plan_meals WHERE student_id = ? AND meal_date = ? AND meal = ? AND skipped = 1",
                  (sid, r["date"].isoformat(), r["meal"]))
        c.execute("INSERT INTO plan_meals(plan_id, student_id, mode, instead_of, meal_date, meal, slot, restaurant_id, restaurant_name, item_id, "
                  "item_name, is_veg, menu_price, price_rs, badge_pct, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                  (plan_id, sid, mode, json.dumps(r.get("instead_of", [])), r["date"].isoformat(), r["meal"], r["slot"], r["restaurant_id"],
                   r["restaurant_name"], r["item_id"], r["item_name"], int(r["is_veg"]), r["menu_price"], r["price_rs"], r["badge_pct"],
                   now.isoformat()))


# ------------------------------------------------------------------ Meal Leave: the shared mess menu
def leave_counts(hostel_id: str, lo: date, hi: date) -> dict[tuple[str, str], int]:
    """(date, meal) -> students of this hostel who have taken leave from the mess."""
    rows = db.q("SELECT pm.meal_date, pm.meal, COUNT(*) AS n FROM plan_meals pm JOIN students s ON s.id = pm.student_id "
                "WHERE s.hostel_id = ? AND pm.skipped = 0 AND pm.meal_date >= ? AND pm.meal_date <= ? GROUP BY pm.meal_date, pm.meal",
                (hostel_id, lo.isoformat(), hi.isoformat()))
    return {(r["meal_date"], r["meal"]): r["n"] for r in rows}


def leave_week(sid: str, which: str = "this") -> dict:
    now = clock.now()
    ws = resolve_week(which)
    s = students.get(sid)
    end = ws + timedelta(days=6)
    booked = [_meal_json(m, now) for m in _meals(sid, ws, end)]
    base = {"week_start": ws.isoformat(), "which": which, "now": now.isoformat(), "hostel": s["hostel_name"], "meals": booked,
            "badge_pct": league.badge_discount_pct(sid), "budget_max": s["budget_max"], "days": [], "suggested": [],
            "slots": [{"key": x.key, "label": x.label, "meal": x.meal} for x in rules.SLOTS]}
    if s["living"] != "hostel":
        return {**base, "menu_status": "no_mess"}
    menu = get_menu(s["hostel_id"], ws)
    if menu is None:
        return {**base, "menu_status": "missing", "can_copy_last_week": get_menu(s["hostel_id"], ws - timedelta(days=7)) is not None}

    model = get_model()
    ratings, prior = ratings_for(s["hostel_id"])
    skip_hist = float(db.one("SELECT skip_propensity FROM students WHERE id = ?", (sid,))["skip_propensity"])
    mine = {(m["day"], m["meal"]): m for m in booked if m["status"] != "skipped"}
    away = leave_counts(s["hostel_id"], ws, end)
    days = []
    for day in range(7):
        d = ws + timedelta(days=day)
        meals = []
        for meal in MEALS_SHOWN:
            dishes = menu[day].get(meal, [])
            entry = {"key": f"{day}-{meal}", "meal": meal, "dishes": dishes, "can_leave": meal in rules.TIFFIN_MEALS and bool(dishes)}
            if entry["can_leave"]:
                sc = model.score(dishes, meal, day, s["dislikes"], skip_hist, ratings, prior)
                entry |= {"p_skip": sc.p_skip, "likely_skip": sc.p_skip >= FLAG_THRESHOLD, "reasons": sc.reasons, "disliked": sc.disliked,
                          "open": now < cutoff_for(d), "cutoff": cutoff_for(d).isoformat(), "booked": mine.get((day, meal)),
                          "on_leave": away.get((d.isoformat(), meal), 0)}
            meals.append(entry)
        days.append({"day": day, "day_name": DAY_NAMES[day], "date": d.isoformat(), "meals": meals})
    suggested = [m["key"] for x in days for m in x["meals"] if m.get("likely_skip") and m["open"] and not m["booked"]]
    edited = db.one("SELECT m.updated_at, st.name FROM mess_menus m LEFT JOIN students st ON st.id = m.updated_by "
                    "WHERE m.hostel_id = ? AND m.week_start = ? ORDER BY m.updated_at DESC LIMIT 1", (s["hostel_id"], ws.isoformat()))
    return {**base, "menu_status": "ready", "days": days, "suggested": suggested,
            "menu_by": edited["name"] if edited else None, "menu_updated_at": edited["updated_at"] if edited else None}


def impact(sid: str) -> dict:
    """This week's Meal Leave in numbers: plates each hostel's mess won't cook, and what students are leaving."""
    ws = week_start(clock.now())
    mine = students.get(sid)["hostel_id"]
    rows = db.q("SELECT s.hostel_id, pm.instead_of, pm.student_id FROM plan_meals pm JOIN students s ON s.id = pm.student_id "
                "WHERE pm.mode = 'leave' AND pm.skipped = 0 AND pm.meal_date >= ? AND pm.meal_date < ?",
                (ws.isoformat(), (ws + timedelta(days=7)).isoformat()))
    plates = Counter(r["hostel_id"] for r in rows)
    left = Counter(json.loads(r["instead_of"])[0] for r in rows if r["hostel_id"] == mine and json.loads(r["instead_of"]))
    board = [{"id": h["id"], "name": h["name"], "plates": plates[h["id"]], "mine": h["id"] == mine}
             for h in db.q("SELECT id, name FROM hostels WHERE kind = 'hostel' ORDER BY id")]
    board.sort(key=lambda h: -h["plates"])
    return {"hostels": board, "total": sum(plates.values()), "most_left": [{"dish": d, "times": n} for d, n in left.most_common(3)],
            "students": len({r["student_id"] for r in rows if r["hostel_id"] == mine})}


# ------------------------------------------------------------------ Meal Leave: replacements
def _find_dishes(s: dict) -> tuple[dict[str, dict], int]:
    """Dishes near the student through Swiggy Food MCP, tagged when they match the student's cuisines."""
    queries = recommender.queries_for(s["cuisines"])
    if settings.mcp_mode == "live":
        queries = queries[:LIVE_QUERIES]
    liked = recommender.cuisine_queries(s["cuisines"])
    found: dict[str, dict] = {}
    for q in queries:
        for d in swiggy.search_dishes(q, s["veg"]):
            hit = found.setdefault(d["id"], {**d, "matches_cuisine": False})
            hit["matches_cuisine"] |= q in liked
    return found, len(queries)


def leave_options(sid: str, which: str, meal_keys: list[str], budget: int | None = None) -> dict:
    """Replacement dishes for the meals a student is taking leave from, within their budget per meal."""
    ws = resolve_week(which)
    week = leave_week(sid, which)
    if week["menu_status"] != "ready":
        raise Invalid("Add the week's mess menu first.")
    s = students.get(sid)
    budget = budget or s["budget_max"]
    if not rules.TIFFIN_PRICE_MIN_RS <= budget <= rules.TIFFIN_PRICE_MAX_RS:
        raise Invalid(f"Budget must be between ₹{rules.TIFFIN_PRICE_MIN_RS} and ₹{rules.TIFFIN_PRICE_MAX_RS} a meal.")
    by_key = {m["key"]: {**m, "day": d["day"], "day_name": d["day_name"]} for d in week["days"] for m in d["meals"] if m["can_leave"]}
    keys = [k for k in dict.fromkeys(meal_keys) if k in by_key]
    if not keys:
        raise Invalid("Pick at least one meal to take leave from.")
    late = [k for k in keys if not by_key[k]["open"]]
    if late:
        raise Invalid("Leave has closed for " + ", ".join(f"{by_key[k]['day_name']} {by_key[k]['meal']}" for k in late) + ".")

    dishes, calls = _find_dishes(s)
    badge_pct = week["badge_pct"]
    pool: list[recommender.Candidate] = []
    rejected: Counter[str] = Counter()
    for d in dishes.values():
        if not _is_partner(d["restaurantId"], d["distanceKm"]):
            rejected["not a Tiffin partner"] += 1
            continue
        ok, why = recommender.eligible(d, veg=s["veg"], dislikes=s["dislikes"], budget_max=budget)
        if ok:
            pool.append(recommender.score(d, badge_pct))
        else:
            rejected[why] += 1
    assigned = recommender.assign([{"key": k, "p_skip": by_key[k]["p_skip"]} for k in keys], pool)
    with _lock:
        _offered[(sid, ws.isoformat())].update({c.item_id: c.as_dict() for c in pool})
    out = [{"key": a["key"], "day_name": by_key[a["key"]]["day_name"], "meal": by_key[a["key"]]["meal"], "dishes": by_key[a["key"]]["dishes"],
            "pick": a["pick"], "alternatives": a["alternatives"], "default_slot": rules.DEFAULT_SLOT_FOR_MEAL[by_key[a["key"]]["meal"]]}
           for a in assigned]
    return {"meals": out, "budget": budget, "badge_pct": badge_pct, "mode": settings.mcp_mode, "mcp_calls": calls,
            "dishes_checked": len(dishes), "eligible": len(pool), "rejected": dict(rejected)}


def _confirm(dishes: list[dict]) -> tuple[dict[str, float], bool]:
    """Put the dishes in a Swiggy cart (one per restaurant) before any money moves: on the menu, in stock, at what price.

    Returns item id -> menu price now, and whether Swiggy itself confirmed every one. When Swiggy is busy the last
    saved price is used and the second value is False.
    """
    carts: dict[str, Counter[str]] = defaultdict(Counter)
    for d in dishes:
        carts[d["restaurant_id"]][d["item_id"]] += 1
    names = {d["item_id"]: f"{d['name']} from {d['restaurant_name']}" for d in dishes}
    prices: dict[str, float] = {}
    sure = True
    for rid, wanted in carts.items():
        view = swiggy.price_cart(rid, [{"menu_item_id": i, "quantity": n} for i, n in wanted.items()])
        sure = sure and not view.get("estimated")
        for item_id, n in wanted.items():
            line = swiggy.cart_line(view, item_id)
            if not line or line.get("in_stock") is False:
                raise Invalid(f"{names[item_id]} isn't available right now. Pick another dish.")
            price = swiggy.line_price(line, view) / n
            if price <= 0:
                raise Invalid(f"Swiggy couldn't price {names[item_id]}. Pick another dish.")
            prices[item_id] = price
    return prices, sure


def _leave_price(name: str, menu_price: float, badge_pct: int) -> float:
    after_partner, price = recommender.price_for(menu_price, badge_pct)
    if not rules.TIFFIN_PRICE_MIN_RS <= after_partner <= rules.TIFFIN_PRICE_MAX_RS:
        raise Invalid(f"{name} now costs ₹{menu_price:g} on Swiggy, outside Tiffin's "
                      f"₹{rules.TIFFIN_PRICE_MIN_RS}-{rules.TIFFIN_PRICE_MAX_RS} range. Pick another dish.")
    return price


def leave_book(sid: str, which: str, selections: list[dict]) -> dict:
    """Book replacements for several mess meals together."""
    now = clock.now()
    ws = resolve_week(which)
    week = leave_week(sid, which)
    if week["menu_status"] != "ready":
        raise Invalid("Add the week's mess menu first.")
    if not selections:
        raise Invalid("Pick at least one meal.")
    if len({x["key"] for x in selections}) != len(selections):
        raise Invalid("Pick one dish for each meal.")
    by_key = {m["key"]: {**m, "day": d["day"], "day_name": d["day_name"]} for d in week["days"] for m in d["meals"] if m["can_leave"]}
    with _lock:
        offered = dict(_offered.get((sid, ws.isoformat()), {}))
    chosen = []
    for x in selections:
        m = by_key.get(x["key"])
        if not m:
            raise Invalid("That meal isn't on the mess menu.")
        label = f"{m['day_name']} {m['meal']}"
        if not m["open"]:
            raise Invalid(f"Leave for {label} closed at 9 pm the night before.")
        if m["booked"]:
            raise Invalid(f"You already have a Tiffin meal for {label}.")
        c = offered.get(x["item_id"])
        if not c:
            raise Invalid("Those dishes have expired. Look for replacements again.")
        chosen.append((m, c, _valid_slot(x.get("slot"), m["meal"])))

    prices, sure = _confirm([c for _, c, _ in chosen])
    badge_pct = week["badge_pct"]
    rows = [{"date": ws + timedelta(days=m["day"]), "meal": m["meal"], "slot": slot, "restaurant_id": c["restaurant_id"],
             "restaurant_name": c["restaurant_name"], "item_id": c["item_id"], "item_name": c["name"], "is_veg": c["is_veg"],
             "menu_price": prices[c["item_id"]], "price_rs": _leave_price(c["name"], prices[c["item_id"]], badge_pct), "badge_pct": badge_pct,
             "instead_of": m["dishes"]} for m, c, slot in chosen]
    total = sum(r["price_rs"] for r in rows)
    _need_money(sid, total)
    dates = [r["date"] for r in rows]
    effect = league.preview(sid, dates)
    with db.tx() as c:
        pid = c.execute("INSERT INTO tiffin_plans(student_id, mode, starts, ends, meals, total_rs, badge_pct, created_at) VALUES (?,?,?,?,?,?,?,?)",
                        (sid, "leave", min(dates).isoformat(), max(dates).isoformat(), len(rows), total, badge_pct, now.isoformat())).lastrowid
        _insert_meals(c, pid, sid, "leave", rows, now)
    return {"booked": len(rows), "total_rs": total, "confirmed": sure, "league": effect, "hostel": week["hostel"],
            "restaurants": len({r["restaurant_id"] for r in rows})}


# ------------------------------------------------------------------ Full Tiffin: partners and one clear price
PARTNER_QUERIES = ("north indian", "south indian", "biryani", "chinese", "rolls", "thali", "healthy", "bengali")


def _partner_menus(s: dict) -> list[dict]:
    """Partner restaurants within 3 km with their dishes, through Swiggy Food MCP."""
    out: dict[str, dict] = {}
    if settings.mcp_mode == "live":
        # Dish search carries each dish's restaurant, distance and rating, so it costs far fewer calls than reading menus.
        for d in _find_dishes(s)[0].values():
            if _is_partner(d["restaurantId"], d["distanceKm"]):
                r = out.setdefault(d["restaurantId"], {"id": d["restaurantId"], "name": d["restaurantName"], "rating": d["restaurantRating"],
                                                       "distance_km": d["distanceKm"], "cuisines": [], "items": []})
                r["items"].append(d)
        return list(out.values())
    for q in PARTNER_QUERIES:
        for r in swiggy.search_restaurants(q).get("restaurants", []):
            if r["id"] not in out and _is_partner(r["id"], r.get("distanceKm")) and r.get("availabilityStatus", "OPEN") == "OPEN":
                out[r["id"]] = {"id": r["id"], "name": r["name"], "rating": r["avgRating"], "distance_km": r["distanceKm"],
                                "cuisines": r["cuisines"], "items": []}
    for r in out.values():
        r["items"] = [{**i, "restaurantId": r["id"], "restaurantName": r["name"], "restaurantRating": r["rating"], "distanceKm": r["distance_km"]}
                      for i in swiggy.menu_items(swiggy.restaurant_menu(r["id"]))]
    return list(out.values())


def tiffin_rate(items: list[dict]) -> int | None:
    """One price for every meal from a partner: the average of its Tiffin dishes after the partner discount."""
    prices = [recommender.price_for(float(i["price"]), 0)[0] for i in items if recommender.in_band(float(i["price"]))]
    return round(sum(prices) / len(prices)) if prices else None


def full_partners(sid: str) -> dict:
    s = students.get(sid)
    pct = league.badge_discount_pct(sid)
    now = clock.now()
    out = []
    for r in _partner_menus(s):
        rate = tiffin_rate(r["items"])
        dishes = [i for i in r["items"] if recommender.eligible(i, veg=s["veg"], dislikes=s["dislikes"], budget_max=rules.TIFFIN_PRICE_MAX_RS)[0]]
        if rate is None or len(dishes) < rules.FULL_TIFFIN_MIN_DISHES:
            continue
        dishes.sort(key=lambda i: (not i.get("isBestseller"), -(swiggy.num(i.get("rating"), 0) or 0)))
        out.append({"id": r["id"], "name": r["name"], "rating": r["rating"], "distance_km": r["distance_km"], "cuisines": r["cuisines"],
                    "list_rate_rs": rate, "rate_rs": round(rate * (1 - pct / 100)), "match": bool(set(r["cuisines"]) & set(s["cuisines"])),
                    "dishes": [{"id": i["id"], "name": i["name"], "is_veg": bool(i.get("isVeg")), "rating": swiggy.num(i.get("rating")),
                                "bestseller": bool(i.get("isBestseller")), "menu_price": i["price"]} for i in dishes]})
    out.sort(key=lambda p: (not p["match"], -(p["rating"] or 0)))
    return {"partners": out, "badge_pct": pct, "starts": first_open_date(now).isoformat(), "now": now.isoformat(), "living": s["living"],
            "slots": [{"key": x.key, "label": x.label, "meal": x.meal} for x in rules.SLOTS], "mode": settings.mcp_mode}


def _default_dish(dishes: list[dict], day: int, meal: str) -> dict:
    """Rotate the partner's dishes so lunch and dinner differ and the week doesn't repeat sooner than it has to."""
    return dishes[(day + (len(dishes) // 2 if meal == "dinner" else 0)) % len(dishes)]


def _plan(sid: str, req: dict) -> tuple[dict, list[dict]]:
    """Turn a student's choices into a priced plan: the quote they see and the meals it would book."""
    if req["period"] not in rules.PERIOD_WEEKS:
        raise Invalid("Pick a weekly or monthly plan.")
    pattern = {m: sorted({d for d in (req.get(f"{m}_days") or []) if 0 <= d <= 6}) for m in rules.TIFFIN_MEALS}
    if not any(pattern.values()):
        raise Invalid("Pick at least one meal a week.")
    offer = full_partners(sid)
    p = next((x for x in offer["partners"] if x["id"] == req["restaurant_id"]), None)
    if not p:
        raise Invalid("That restaurant isn't taking Tiffin plans right now.")
    slots = {m: _valid_slot(req.get(f"{m}_slot"), m) for m in rules.TIFFIN_MEALS}
    by_id = {d["id"]: d for d in p["dishes"]}
    chosen = req.get("menu") or {}
    start = date.fromisoformat(offer["starts"])
    end = start + timedelta(days=7 * rules.PERIOD_WEEKS[req["period"]] - 1)
    taken = {(m["meal_date"], m["meal"]) for m in _meals(sid, start, end) if not m["skipped"]}

    menu, rows, clashes = [], [], 0
    for n in range(7):                           # the week in the order it will be delivered
        day = (start + timedelta(days=n)).weekday()
        for meal in rules.TIFFIN_MEALS:
            if day not in pattern[meal]:
                continue
            key = f"{day}-{meal}"
            dish = by_id.get(chosen.get(key)) or _default_dish(p["dishes"], day, meal)
            menu.append({"key": key, "day": day, "day_name": DAY_NAMES[day], "meal": meal, "item_id": dish["id"], "item_name": dish["name"],
                         "is_veg": dish["is_veg"]})
            d = start + timedelta(days=n)
            while d <= end:
                if (d.isoformat(), meal) in taken:
                    clashes += 1
                else:
                    rows.append({"date": d, "meal": meal, "slot": slots[meal], "restaurant_id": p["id"], "restaurant_name": p["name"],
                                 "item_id": dish["id"], "item_name": dish["name"], "is_veg": dish["is_veg"], "menu_price": dish["menu_price"],
                                 "price_rs": p["rate_rs"], "badge_pct": offer["badge_pct"]})
                d += timedelta(days=7)
    if not rows:
        raise Invalid("You already have Tiffin meals for all of these.")
    rows.sort(key=lambda r: (r["date"], r["slot"]))
    total = len(rows) * p["rate_rs"]
    money = wallet(sid)["available_rs"]
    quote = {"restaurant_id": p["id"], "restaurant_name": p["name"], "period": req["period"], "starts": rows[0]["date"].isoformat(),
             "ends": rows[-1]["date"].isoformat(), "meals": len(rows), "rate_rs": p["rate_rs"], "list_rate_rs": p["list_rate_rs"],
             "badge_pct": offer["badge_pct"], "badge_saves_rs": len(rows) * (p["list_rate_rs"] - p["rate_rs"]), "total_rs": total,
             "typical_order_rs": rules.TYPICAL_ORDER_RS, "saves_vs_orders_rs": len(rows) * (rules.TYPICAL_ORDER_RS - p["rate_rs"]),
             "menu": menu, "already_booked": clashes, "first_cutoff": cutoff_for(rows[0]["date"]).isoformat(),
             "league": league.preview(sid, [r["date"] for r in rows]), "wallet_rs": money, "short_rs": max(0, int(total - money + 0.999))}
    return quote, rows


def full_quote(sid: str, req: dict) -> dict:
    return _plan(sid, req)[0]


def full_book(sid: str, req: dict) -> dict:
    now = clock.now()
    quote, rows = _plan(sid, req)
    _need_money(sid, quote["total_rs"])
    # One cart with each dish on the menu: in stock today. The plan's price is fixed, so a dish's menu price can't change it.
    seen = {r["item_id"]: {"item_id": r["item_id"], "name": r["item_name"], "restaurant_id": r["restaurant_id"],
                           "restaurant_name": r["restaurant_name"]} for r in rows}
    _, sure = _confirm(list(seen.values()))
    with db.tx() as c:
        pid = c.execute("INSERT INTO tiffin_plans(student_id, mode, period, restaurant_id, restaurant_name, starts, ends, meals, rate_rs, total_rs, "
                        "badge_pct, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                        (sid, "full", quote["period"], quote["restaurant_id"], quote["restaurant_name"], quote["starts"], quote["ends"],
                         quote["meals"], quote["rate_rs"], quote["total_rs"], quote["badge_pct"], now.isoformat())).lastrowid
        _insert_meals(c, pid, sid, "full", rows, now)
    return {"booked": quote["meals"], "confirmed": sure, "quote": quote}


def current(sid: str) -> dict:
    """The student's live plans and the meals still ahead (plus recent deliveries waiting for a rating)."""
    now = clock.now()
    today = now.date()
    plans = []
    for p in db.q("SELECT * FROM tiffin_plans WHERE student_id = ? AND mode = 'full' AND ends >= ? ORDER BY starts", (sid, today.isoformat())):
        ms = [_meal_json(m, now) for m in db.q("SELECT * FROM plan_meals WHERE plan_id = ? ORDER BY meal_date, meal DESC", (p["id"],))]
        kept = [m for m in ms if m["status"] != "skipped"]
        plans.append({"id": p["id"], "restaurant_name": p["restaurant_name"], "period": p["period"], "starts": p["starts"], "ends": p["ends"],
                      "rate_rs": p["rate_rs"], "total_rs": p["total_rs"], "badge_pct": p["badge_pct"], "meals": len(ms), "kept": len(kept),
                      "delivered": sum(m["status"] == "delivered" for m in ms), "skipped": len(ms) - len(kept),
                      "pay_rs": sum(m["price_rs"] for m in kept)})
    ahead, to_rate = [], []
    for m in (_meal_json(m, now) for m in _meals(sid, today - timedelta(days=3), today + timedelta(days=35))):
        if m["status"] == "delivered":
            if m["rating"] is None:
                to_rate.append(m)
        elif m["status"] != "skipped" or m["open"]:
            ahead.append(m)
    return {"now": now.isoformat(), "plans": plans, "ahead": ahead, "to_rate": to_rate[-3:]}


# ------------------------------------------------------------------ change a booked meal
def _own_meal(sid: str, meal_id: int) -> dict:
    m = db.one("SELECT * FROM plan_meals WHERE id = ? AND student_id = ?", (meal_id, sid))
    if not m:
        raise Invalid("Meal not found.")
    return m


def swap_options(sid: str, meal_id: int) -> dict:
    """Other dishes for a booked meal. Full Tiffin stays with its partner at the same price."""
    m = _own_meal(sid, meal_id)
    d = date.fromisoformat(m["meal_date"])
    if m["mode"] == "full":
        p = next((x for x in full_partners(sid)["partners"] if x["id"] == m["restaurant_id"]), None)
        return {"same_price": True, "options": [{"item_id": x["id"], "name": x["name"], "is_veg": x["is_veg"], "rating": x["rating"],
                                                 "restaurant_name": m["restaurant_name"], "price_rs": m["price_rs"]}
                                                for x in (p["dishes"] if p else []) if x["id"] != m["item_id"]]}
    which = "this" if week_start(d) == week_start(clock.now()) else "next"
    got = leave_options(sid, which, [f"{d.weekday()}-{m['meal']}"])["meals"][0]
    return {"same_price": False, "options": [x for x in [got["pick"], *got["alternatives"]] if x and x["item_id"] != m["item_id"]]}


def change_meal(sid: str, meal_id: int, action: str, item_id: str | None = None, slot: str | None = None) -> dict:
    now = clock.now()
    m = _own_meal(sid, meal_id)
    d = date.fromisoformat(m["meal_date"])
    if now >= cutoff_for(d):
        raise Invalid("The 9 pm cut-off has passed. The restaurant already has the count for this meal.")
    if action == "skip":
        sql, args = "UPDATE plan_meals SET skipped = 1 WHERE id = ?", (meal_id,)
    elif action == "unskip":
        if m["skipped"]:
            _need_money(sid, m["price_rs"])
        sql, args = "UPDATE plan_meals SET skipped = 0 WHERE id = ?", (meal_id,)
    elif action == "slot":
        sql, args = "UPDATE plan_meals SET slot = ? WHERE id = ?", (_valid_slot(slot, m["meal"]), meal_id)
    elif action == "swap":
        if m["skipped"]:
            raise Invalid("Bring this meal back before changing the dish.")
        new = next((x for x in swap_options(sid, meal_id)["options"] if x["item_id"] == item_id), None)
        if not new:
            raise Invalid("That dish isn't available. Pick another.")
        rid = m["restaurant_id"] if m["mode"] == "full" else new["restaurant_id"]
        prices, _ = _confirm([{"item_id": new["item_id"], "name": new["name"], "restaurant_id": rid, "restaurant_name": new["restaurant_name"]}])
        menu_price = prices[new["item_id"]]
        price = m["price_rs"] if m["mode"] == "full" else _leave_price(new["name"], menu_price, m["badge_pct"])
        _need_money(sid, price - m["price_rs"])
        sql = ("UPDATE plan_meals SET restaurant_id = ?, restaurant_name = ?, item_id = ?, item_name = ?, is_veg = ?, menu_price = ?, "
               "price_rs = ? WHERE id = ?")
        args = (rid, new["restaurant_name"], new["item_id"], new["name"], int(new["is_veg"]), menu_price, price, meal_id)
    else:
        raise Invalid("Unknown action.")
    with db.tx() as c:
        c.execute(sql, args)
    return {"meal": _meal_json(_own_meal(sid, meal_id), now), "wallet": wallet(sid)}


def rate_meal(sid: str, meal_id: int, stars: int) -> dict:
    now = clock.now()
    if meal_status(_own_meal(sid, meal_id), now) != "delivered":
        raise Invalid("You can rate a meal after it's delivered.")
    if not 1 <= stars <= 5:
        raise Invalid("Rate from 1 to 5 stars.")
    with db.tx() as c:
        c.execute("UPDATE plan_meals SET rating = ? WHERE id = ?", (stars, meal_id))
    return _meal_json(_own_meal(sid, meal_id), now)


# ------------------------------------------------------------------ Tiffin wallet
MAX_TOPUP_RS = 6000  # covers a month of Full Tiffin


def wallet(sid: str) -> dict:
    now = clock.now()
    topups = db.q("SELECT amount_rs, created_at, note FROM wallet_topups WHERE student_id = ? ORDER BY created_at", (sid,))
    meals = [_meal_json(m, now) for m in db.q("SELECT * FROM plan_meals WHERE student_id = ? ORDER BY meal_date", (sid,))]
    charged = [m for m in meals if m["status"] in ("locked", "delivered")]
    held = sum(m["price_rs"] for m in meals if m["status"] == "scheduled")
    balance = sum(t["amount_rs"] for t in topups) - sum(m["price_rs"] for m in charged)
    ledger = [{"at": t["created_at"], "kind": "topup", "label": t["note"] or "Top-up", "amount_rs": t["amount_rs"]} for t in topups]
    ledger += [{"at": m["cutoff"], "kind": "charge", "label": f"{m['day_name']} {m['meal']}: {m['item_name']}", "amount_rs": -m["price_rs"]}
               for m in charged]
    ledger.sort(key=lambda e: e["at"], reverse=True)
    return {"balance_rs": round(balance, 2), "held_rs": round(held, 2), "available_rs": round(balance - held, 2),
            "kept_by_skipping_rs": round(sum(m["price_rs"] for m in meals if m["status"] == "skipped"), 2), "ledger": ledger[:40]}


def topup(sid: str, amount: float) -> dict:
    if not 1 <= amount <= MAX_TOPUP_RS:
        raise Invalid(f"Add between ₹1 and ₹{MAX_TOPUP_RS:,}.")
    with db.tx() as c:
        c.execute("INSERT INTO wallet_topups(student_id, amount_rs, created_at, note) VALUES (?,?,?,?)",
                  (sid, round(amount, 2), clock.now().isoformat(), "Added (simulated UPI)"))
    return wallet(sid)
