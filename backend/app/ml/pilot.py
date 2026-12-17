"""Pilot measurement: does the League create NEW orders at a reward cost below
what an order earns?

Design: 3 campuses, light users only, 1-2 hostels per campus without the
programme as the comparison group.

Estimator: difference-in-differences on orders per student per week,
  DiD = (treated_post - treated_pre) - (comparison_post - comparison_pre)
with a 95% CI from a bootstrap that resamples students within each arm
(students are the unit that receives the programme). A pre-period trend check
guards the parallel-trends assumption DiD depends on.

Reward cost comes from the real League engine: every simulated student's orders
are replayed through compute_streak and compute_run, then priced with the
redemption and co-funding assumptions in rules.py.

The data here is SIMULATED until the pilot runs. It shows the measurement works
and which numbers will be read; it is not evidence that the League works.
"""
from __future__ import annotations

from collections import Counter
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta

import numpy as np

from ..domain import league, rules

PRE_WEEKS, POST_WEEKS = 4, 6
CAMPUSES = [("metro", "Metro campus"), ("non_metro", "Non-metro campus"), ("large", "Large hostel campus")]
START = date(2027, 1, 4)  # any Monday: only used to lay simulated orders on a calendar


@dataclass
class Panel:
    orders: np.ndarray      # students x weeks (PRE + POST)
    tiffin: np.ndarray      # Tiffin meals (subset of orders), treated only
    treated: np.ndarray     # bool per student
    campus: np.ndarray      # campus index per student
    hostel: np.ndarray      # hostel label per student


def simulate(seed: int = 7, per_hostel: int = 120) -> Panel:
    rng = np.random.default_rng(seed)
    rows_o, rows_m, treated, campus, hostel = [], [], [], [], []
    time_shock = np.array([0, 0.03, -0.02, 0.01, 0.02, 0.0, -0.18, 0.0, 0.05, 0.02])  # exam dip in pilot week 3
    for ci, (ckey, _) in enumerate(CAMPUSES):
        campus_lift = [0.95, 0.75, 1.05][ci]
        for h in range(4):
            is_t = h < 2  # two programme hostels, two comparison hostels per campus
            for _ in range(per_hostel):
                base = rng.gamma(2.0, 0.25)  # about 0.5 orders a week (2 a month), light users
                engaged = is_t and rng.random() < 0.62
                lam = np.full(PRE_WEEKS + POST_WEEKS, base) * (1 + time_shock)
                meals = np.zeros(PRE_WEEKS + POST_WEEKS)
                if engaged:
                    lift = campus_lift * np.array([0.6, 0.85, 1.0, 1.0, 1.0, 1.0]) * rng.uniform(0.9, 1.5)
                    if rng.random() < 0.3:  # about 30% stop after the first two weeks
                        lift[2:] *= 0.15
                    meals[PRE_WEEKS:] = rng.poisson(lift * 1.45)
                    lam[PRE_WEEKS:] += lift * 0.2  # some lift spills into ordinary app orders
                rows_o.append(rng.poisson(np.clip(lam, 0, None)) + meals)
                rows_m.append(meals)
                treated.append(is_t)
                campus.append(ci)
                hostel.append(f"{ckey}-H{h + 1}")
    return Panel(np.array(rows_o, float), np.array(rows_m, float), np.array(treated), np.array(campus), np.array(hostel))


def did_with_ci(p: Panel, reps: int = 600, seed: int = 11) -> dict:
    rng = np.random.default_rng(seed)
    d = p.orders[:, PRE_WEEKS:].mean(1) - p.orders[:, :PRE_WEEKS].mean(1)
    dt, dc = d[p.treated], d[~p.treated]
    est = float(dt.mean() - dc.mean())
    boots = np.array([rng.choice(dt, dt.size).mean() - rng.choice(dc, dc.size).mean() for _ in range(reps)])
    lo, hi = np.percentile(boots, [2.5, 97.5])
    return {"per_week": round(est, 3), "ci95": [round(float(lo), 3), round(float(hi), 3)],
            "per_month": round(est * 4.33, 2), "ci95_month": [round(float(lo) * 4.33, 2), round(float(hi) * 4.33, 2)]}


def pre_trend(p: Panel) -> dict:
    """Slope of (treated - comparison) mean orders over the weeks before the pilot; should be about 0."""
    diff = p.orders[p.treated, :PRE_WEEKS].mean(0) - p.orders[~p.treated, :PRE_WEEKS].mean(0)
    slope = float(np.polyfit(np.arange(PRE_WEEKS), diff, 1)[0])
    ok = abs(slope) < 0.05
    return {"slope_per_week": round(slope, 4), "ok": ok,
            "note": "Both groups moved together before the pilot" if ok else "The groups were already drifting apart, so the estimate may be biased"}


def league_rewards(orders: np.ndarray, seed: int) -> tuple[np.ndarray, np.ndarray, Counter]:
    """Replay each student's pilot weeks through the League engine.

    Returns face value earned by week, the week each student reached Bronze (99 = never), and face value by reward type.
    """
    rng = np.random.default_rng(seed)
    by_week, bronze, by_kind = np.zeros(POST_WEEKS), np.full(orders.shape[0], 99), Counter()
    end = datetime.combine(START + timedelta(weeks=POST_WEEKS), time(0, 1))
    for s, row in enumerate(orders.astype(int)):
        st = league.compute_streak([league.WeekFacts(START + timedelta(weeks=w), int(n)) for w, n in enumerate(row)], end)
        for w, r in enumerate(st.weeks):
            by_week[w] += r.coupon_rs
            by_kind["Streak coupons"] += r.coupon_rs
        for key, ws in st.unlocked:
            w, value = (ws - START).days // 7, rules.BADGE_BY_KEY[key].bonus_value_rs
            by_week[w] += value
            by_kind["Badge rewards"] += value
            if key == "bronze":
                bronze[s] = w + 1
        days = {START + timedelta(weeks=w, days=int(d)) for w, n in enumerate(row) for d in rng.integers(0, 7, n)}
        for m in league.compute_run(days, end.date()).milestones:
            by_week[(m.reached_on - START).days // 7] += m.bonus.value_rs
            by_kind["Daily Run bonuses"] += m.bonus.value_rs
    return by_week, bronze, by_kind


def report(seed: int = 7) -> dict:
    p = simulate(seed)
    did = did_with_ci(p)
    t = p.treated
    n_t = int(t.sum())
    swiggy_share = rules.REWARD_REDEMPTION_PCT / 100 * (1 - rules.REWARD_COFUND_PCT / 100)
    face_by_week, bronze_week, by_kind = league_rewards(p.orders[t, PRE_WEEKS:], seed + 2)

    # cumulative reward cost per extra order, by pilot week (the stop rule reads week 4)
    d_t = p.orders[t, PRE_WEEKS:] - p.orders[t, :PRE_WEEKS].mean(1, keepdims=True)
    d_c = p.orders[~t, PRE_WEEKS:] - p.orders[~t, :PRE_WEEKS].mean(1, keepdims=True)
    weekly = []
    for w in range(POST_WEEKS):
        extra = float((d_t[:, : w + 1].mean(0) - d_c[:, : w + 1].mean(0)).sum()) * n_t
        cost = float(face_by_week[: w + 1].sum()) * swiggy_share
        weekly.append({"week": w + 1, "treated": round(float(p.orders[t, PRE_WEEKS + w].mean()), 3),
                       "comparison": round(float(p.orders[~t, PRE_WEEKS + w].mean()), 3), "extra_orders_cum": round(extra, 1),
                       "reward_cost_cum": round(cost), "cost_per_extra_order": round(cost / extra, 2) if extra > 0 else None})
    pre = [{"week": w - PRE_WEEKS + 1, "treated": round(float(p.orders[t, w].mean()), 3),
            "comparison": round(float(p.orders[~t, w].mean()), 3)} for w in range(PRE_WEEKS)]
    wk4 = weekly[rules.STOP_RULE_CHECK_WEEK - 1]["cost_per_extra_order"] or 0.0
    stop = wk4 > rules.STOP_RULE_RS_PER_EXTRA_ORDER

    # Tiffin operations
    meals = p.tiffin[t, PRE_WEEKS:]
    started = (meals > 0)[:, :2].any(1)
    renewal = float((meals > 0)[started, 2].mean()) if started.any() else 0.0  # booked again in week 3
    drops = len(set(p.hostel[t])) * POST_WEEKS * 6  # 3 days x 2 delivery times carry most demand
    rating = float(np.clip(np.random.default_rng(seed + 1).normal(4.22, 0.05), 1, 5))

    by_campus = []
    for ci, (_, label) in enumerate(CAMPUSES):
        m = p.campus == ci
        by_campus.append({"campus": label, **did_with_ci(Panel(p.orders[m], p.tiffin[m], p.treated[m], p.campus[m], p.hostel[m]), reps=300)})

    T = rules.PILOT_TARGETS
    metrics = [
        {"key": "extra_orders_per_student_month", "label": "Extra orders per student, against comparison hostels",
         "value": did["per_month"], "direction": ">=", "unit": "a month", "ci": did["ci95_month"]},
        {"key": "reward_cost_per_extra_order_rs", "label": "Reward cost per extra order",
         "value": weekly[-1]["cost_per_extra_order"] or 0.0, "direction": "<", "unit": "₹"},
        {"key": "share_reaching_bronze", "label": "Students reaching Bronze", "value": round(float((bronze_week < 99).mean()), 3),
         "direction": ">=", "unit": "share"},
        {"key": "tiffin_renewal_after_week2", "label": "Students booking Tiffin again after week 2", "value": round(renewal, 3),
         "direction": ">=", "unit": "share"},
        {"key": "orders_per_gate_drop", "label": "Meals per gate drop", "value": round(float(meals.sum()) / max(drops, 1), 1),
         "direction": ">=", "unit": "meals"},
        {"key": "avg_meal_rating", "label": "Average Tiffin meal rating", "value": round(rating, 2), "direction": ">=", "unit": "of 5"},
    ]
    for m in metrics:
        m["target"] = T[m["key"]]
        m["met"] = m["value"] >= m["target"] if m["direction"] == ">=" else m["value"] < m["target"]

    return {
        "simulated": True,
        "design": {"campuses": len(CAMPUSES), "students_treated": n_t, "students_comparison": int((~t).sum()),
                   "pre_weeks": PRE_WEEKS, "pilot_weeks": POST_WEEKS, "eligibility": "Light users: 3 or fewer orders last month"},
        "did": did, "pre_trend": pre_trend(p), "by_campus": by_campus, "series": {"pre": pre, "pilot": weekly},
        "rewards_face": [{"part": k, "rs": v} for k, v in by_kind.items()],
        "swiggy_share_pct": round(swiggy_share * 100),
        "stop_rule": {"week": rules.STOP_RULE_CHECK_WEEK, "cost_per_extra_order": wk4, "limit": rules.STOP_RULE_RS_PER_EXTRA_ORDER,
                      "triggered": stop, "action": "Cut the Daily Run bonuses first" if stop else "Keep every reward"},
        "metrics": metrics,
    }
