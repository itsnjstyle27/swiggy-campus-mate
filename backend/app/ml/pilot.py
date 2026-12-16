"""Pilot measurement: does Mess Shield + Attendance create NEW orders at a
reward cost below ₹15 each?

Design (business model, "Pilot design"): 3 campuses, light users only, 1-2
hostels per campus without the programme as the comparison group.

Estimator: difference-in-differences on orders per student per week,
  DiD = (treated_post - treated_pre) - (comparison_post - comparison_pre)
with a 95% CI from a bootstrap that resamples students within each arm
(students are the unit that receives the programme). A pre-period trend check
guards the parallel-trends assumption DiD depends on.

The data here is SIMULATED until the pilot runs; `load_from_rows` accepts the
real export (student, hostel, arm, week, orders) with no code change.
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from ..domain import rules

PRE_WEEKS, POST_WEEKS = 4, 6
CAMPUSES = [("metro", "Metro campus"), ("non_metro", "Non-metro campus"), ("large", "Large hostel campus")]


@dataclass
class Panel:
    orders: np.ndarray      # students x weeks (PRE + POST)
    ms_meals: np.ndarray    # Mess Shield meals (subset of orders), treated only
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
                base = rng.gamma(2.0, 0.25)  # ~0.5 orders a week (2 a month), light users
                engaged = is_t and rng.random() < 0.62
                lam = np.full(PRE_WEEKS + POST_WEEKS, base) * (1 + time_shock)
                ms = np.zeros(PRE_WEEKS + POST_WEEKS)
                if engaged:
                    ramp = np.array([0.6, 0.85, 1.0, 1.0, 1.0, 1.0])
                    lift = campus_lift * ramp * rng.uniform(0.9, 1.5)
                    if rng.random() < 0.3:  # ~30% stop subscribing after the first two weeks
                        lift[2:] *= 0.15
                    ms[PRE_WEEKS:] = rng.poisson(lift * 1.45)
                    lam[PRE_WEEKS:] += lift * 0.2  # some lift spills into ordinary app orders
                orders = rng.poisson(np.clip(lam, 0, None)) + ms
                rows_o.append(orders)
                rows_m.append(ms)
                treated.append(is_t)
                campus.append(ci)
                hostel.append(f"{ckey}-H{h + 1}")
    return Panel(np.array(rows_o, float), np.array(rows_m, float), np.array(treated), np.array(campus), np.array(hostel))


def _did(o: np.ndarray, t: np.ndarray) -> float:
    pre, post = o[:, :PRE_WEEKS].mean(1), o[:, PRE_WEEKS:].mean(1)
    d = post - pre
    return float(d[t].mean() - d[~t].mean())


def did_with_ci(p: Panel, reps: int = 600, seed: int = 11) -> dict:
    rng = np.random.default_rng(seed)
    est = _did(p.orders, p.treated)
    ti, ci_ = np.where(p.treated)[0], np.where(~p.treated)[0]
    d = p.orders[:, PRE_WEEKS:].mean(1) - p.orders[:, :PRE_WEEKS].mean(1)
    boots = np.empty(reps)
    for r in range(reps):
        bt = rng.choice(ti, ti.size)
        bc = rng.choice(ci_, ci_.size)
        boots[r] = d[bt].mean() - d[bc].mean()
    lo, hi = np.percentile(boots, [2.5, 97.5])
    return {"per_week": round(est, 3), "ci95": [round(float(lo), 3), round(float(hi), 3)],
            "per_month": round(est * 4.33, 2), "ci95_month": [round(float(lo) * 4.33, 2), round(float(hi) * 4.33, 2)]}


def pre_trend(p: Panel) -> dict:
    """Slope of (treated - comparison) mean orders over pre weeks; should be ~0."""
    diff = p.orders[p.treated, :PRE_WEEKS].mean(0) - p.orders[~p.treated, :PRE_WEEKS].mean(0)
    slope = float(np.polyfit(np.arange(PRE_WEEKS), diff, 1)[0])
    return {"slope_per_week": round(slope, 4), "ok": abs(slope) < 0.05,
            "note": "Parallel pre-trends hold" if abs(slope) < 0.05 else "Pre-trends diverge: DiD may be biased"}


def report(seed: int = 7) -> dict:
    p = simulate(seed)
    did = did_with_ci(p)
    t = p.treated
    n_t = int(t.sum())

    # reaching Bronze within the 6 pilot weeks (4 consecutive met weeks)
    met = p.orders[t, PRE_WEEKS:] >= rules.WEEKLY_TARGET
    run = np.zeros(met.shape[0], int)
    reached = np.zeros(met.shape[0], bool)
    reached_week = np.full(met.shape[0], 99)
    for w in range(met.shape[1]):
        run = np.where(met[:, w], run + 1, 0)
        newly = (run >= 4) & ~reached
        reached_week[newly] = w + 1
        reached |= run >= 4
    bronze_cost = rules.BADGE_BY_KEY["bronze"].swiggy_cost_rs

    # cumulative reward cost per extra order, by pilot week (stop rule reads week 4)
    weekly = []
    d_t = p.orders[t, PRE_WEEKS:] - p.orders[t, :PRE_WEEKS].mean(1, keepdims=True)
    d_c = p.orders[~t, PRE_WEEKS:] - p.orders[~t, :PRE_WEEKS].mean(1, keepdims=True)
    for w in range(POST_WEEKS):
        extra = float((d_t[:, : w + 1].mean(0) - d_c[:, : w + 1].mean(0)).sum()) * n_t
        cost = float((reached_week <= w + 1).sum()) * bronze_cost
        weekly.append({
            "week": w + 1,
            "treated": round(float(p.orders[t, PRE_WEEKS + w].mean()), 3),
            "comparison": round(float(p.orders[~t, PRE_WEEKS + w].mean()), 3),
            "extra_orders_cum": round(extra, 1),
            "reward_cost_cum": round(cost, 0),
            "cost_per_extra_order": round(cost / extra, 2) if extra > 0 else None,
        })
    pre_series = [{"week": w - PRE_WEEKS + 1, "treated": round(float(p.orders[t, w].mean()), 3),
                   "comparison": round(float(p.orders[~t, w].mean()), 3)} for w in range(PRE_WEEKS)]

    wk4 = weekly[rules.STOP_RULE_CHECK_WEEK - 1]["cost_per_extra_order"] or 0.0
    final_cost = weekly[-1]["cost_per_extra_order"] or 0.0

    # Mess Shield operations
    ms = p.ms_meals[t, PRE_WEEKS:]
    subscribed = ms > 0
    renew = subscribed[:, :2].any(1)
    renewal = float(subscribed[renew, 2].mean()) if renew.any() else 0.0  # booked again in week 3
    rng = np.random.default_rng(seed + 1)
    meals_total = float(ms.sum())
    drops_per_hostel_week = 6  # 3 days x 2 slots carry most demand
    hostels_t = len(set(p.hostel[t]))
    orders_per_drop = meals_total / max(hostels_t * POST_WEEKS * drops_per_hostel_week, 1)
    rating = float(np.clip(rng.normal(4.22, 0.05), 1, 5))

    by_campus = []
    for ci, (_, label) in enumerate(CAMPUSES):
        m = p.campus == ci
        sub = Panel(p.orders[m], p.ms_meals[m], p.treated[m], p.campus[m], p.hostel[m])
        by_campus.append({"campus": label, **did_with_ci(sub, reps=300)})

    metrics = [
        {"key": "extra_orders_per_student_month", "label": "Extra orders per enrolled student vs comparison hostels",
         "value": did["per_month"], "target": rules.PILOT_TARGETS["extra_orders_per_student_month"], "direction": ">=",
         "unit": "a month", "ci": did["ci95_month"]},
        {"key": "reward_cost_per_extra_order_rs", "label": "Reward cost per extra order", "value": final_cost,
         "target": rules.PILOT_TARGETS["reward_cost_per_extra_order_rs"], "direction": "<", "unit": "₹"},
        {"key": "share_reaching_bronze", "label": "Enrolled students reaching Bronze", "value": round(float(reached.mean()), 3),
         "target": rules.PILOT_TARGETS["share_reaching_bronze"], "direction": ">=", "unit": "share"},
        {"key": "mess_shield_renewal_after_week2", "label": "Mess Shield plan renewal after week 2", "value": round(renewal, 3),
         "target": rules.PILOT_TARGETS["mess_shield_renewal_after_week2"], "direction": ">=", "unit": "share"},
        {"key": "orders_per_gate_drop", "label": "Orders per gate drop", "value": round(orders_per_drop, 1),
         "target": rules.PILOT_TARGETS["orders_per_gate_drop"], "direction": ">=", "unit": "orders"},
        {"key": "avg_meal_rating", "label": "Average Mess Shield meal rating", "value": round(rating, 2),
         "target": rules.PILOT_TARGETS["avg_meal_rating"], "direction": ">=", "unit": "of 5"},
    ]
    for m in metrics:
        m["met"] = m["value"] >= m["target"] if m["direction"] == ">=" else m["value"] < m["target"]

    return {
        "simulated": True,
        "design": {"campuses": len(CAMPUSES), "students_treated": n_t, "students_comparison": int((~t).sum()),
                   "pre_weeks": PRE_WEEKS, "pilot_weeks": POST_WEEKS, "eligibility": "Light users: 3 or fewer orders last month"},
        "did": did,
        "pre_trend": pre_trend(p),
        "by_campus": by_campus,
        "series": {"pre": pre_series, "pilot": weekly},
        "stop_rule": {"week": rules.STOP_RULE_CHECK_WEEK, "cost_per_extra_order": wk4,
                      "limit": rules.STOP_RULE_RS_PER_EXTRA_ORDER, "triggered": wk4 > rules.STOP_RULE_RS_PER_EXTRA_ORDER,
                      "action": "Cut the Gold bonus" if wk4 > rules.STOP_RULE_RS_PER_EXTRA_ORDER else "Keep all badge bonuses"},
        "metrics": metrics,
    }
