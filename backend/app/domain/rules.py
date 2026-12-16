"""Business rules from "Swiggy Attendance — FFT 2.0 Business Model".

Every number the product depends on lives here, so the deck, the app and the
tests all read the same values. Where the business model leaves a gap, the
choice we made is written next to the constant and marked ASSUMPTION.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import time

# ---------------------------------------------------------------- Attendance
WEEKLY_TARGET = 2                 # orders a week; fixed, does not rise with badge
QUALIFYING_MIN_ORDER_RS = 149     # app orders below this do not count
MESS_SHIELD_MEAL_COUNTS_AS = 1    # each delivered Mess Shield meal = 1 order, any price
BACKLOG_WINDOW_DAYS = 7           # a missed week can be saved within 7 days
BACKLOGS_PER_STREAK = 2
BACKLOGS_PER_STREAK_GOLD = 3
PROXY_PER_WEEK = 1                # borrow at most one order a week from your partner
PARTNER_CHANGE_COOLDOWN_DAYS = 28  # ASSUMPTION: "locked" partner, changeable once a month


@dataclass(frozen=True)
class Badge:
    key: str
    name: str
    weeks: int                 # streak length that earns it
    mess_shield_extra_pct: int  # ongoing perk while held
    bonus_label: str           # one-time bonus
    bonus_value_rs: int
    bonus_channel: str         # instamart | dineout
    swiggy_cost_rs: float      # Swiggy's share of the bonus (rest is restaurant co-funded)


BADGES: tuple[Badge, ...] = (
    Badge("bronze", "Bronze", 4, 5, "₹50 Instamart coupon", 50, "instamart", 50.0),
    Badge("silver", "Silver", 8, 10, "₹100 Dineout cash", 100, "dineout", 50.0),
    Badge("gold", "Gold", 12, 15, "₹150 Dineout cash", 150, "dineout", 75.0),
)
BADGE_BY_KEY = {b.key: b for b in BADGES}


def badge_for_streak(streak: int) -> Badge | None:
    held = None
    for b in BADGES:
        if streak >= b.weeks:
            held = b
    return held


def drop_one_level(streak: int) -> int:
    """Missed and not saved: drop one badge level, never back to zero.

    Gold -> Silver at 8, Silver -> Bronze at 4. ASSUMPTION: a Bronze holder
    drops to no badge (streak 0), and so does someone with no badge yet; the
    "never back to zero" promise protects Silver and Gold progress.
    """
    current = badge_for_streak(streak)
    if current is None:
        return 0
    idx = BADGES.index(current)
    return BADGES[idx - 1].weeks if idx > 0 else 0


# --------------------------------------------------------------- Mess Shield
PARTNER_DISCOUNT_PCT = 10          # restaurant-funded, for orders known a day ahead
MESS_SHIELD_PRICE_MIN_RS = 99      # price after the partner discount, before badge perk
MESS_SHIELD_PRICE_MAX_RS = 149
PARTNER_RADIUS_KM = 3.0
PARTNER_POOL_SIZE = (8, 10)
MAX_SHIELDED_MEALS_PER_WEEK = 3    # "typically 2-3"; student can lower it
SHIELDABLE_MEALS = ("lunch", "dinner")  # gate drops exist only for these


@dataclass(frozen=True)
class Slot:
    key: str
    label: str
    drop_time: time
    meal: str


SLOTS: tuple[Slot, ...] = (
    Slot("lunch_1pm", "1:00 pm", time(13, 0), "lunch"),
    Slot("dinner_8pm", "8:00 pm", time(20, 0), "dinner"),
    Slot("late_10pm", "10:00 pm", time(22, 0), "dinner"),
)
SLOT_BY_KEY = {s.key: s for s in SLOTS}
DEFAULT_SLOT_FOR_MEAL = {"lunch": "lunch_1pm", "dinner": "dinner_8pm"}

# Cut-offs: lunch by 9 pm the night before; dinner (8 pm and 10 pm) by 2 pm same day.
LUNCH_CUTOFF = time(21, 0)   # previous day
DINNER_CUTOFF = time(14, 0)  # same day

RIDER_CAPACITY_PER_DROP = 15       # ASSUMPTION: one rider carries ~15 bagged meals
TARGET_ORDERS_PER_GATE_DROP = 15   # pilot success metric

# --------------------------------------------------------------- Economics
CONTRIBUTION_MARGIN_PCT = 7.7      # of GOV, Swiggy Q2 FY27 letter
TYPICAL_ORDER_RS = 250
TYPICAL_MESS_SHIELD_MEAL_RS = 130
DINEOUT_COFUND_PCT = 50            # ASSUMPTION to confirm with partners
STOP_RULE_RS_PER_EXTRA_ORDER = 15  # if reward cost per extra order exceeds this by week 4,
STOP_RULE_CHECK_WEEK = 4           # cut the Gold bonus
LIGHT_USER_MAX_ORDERS_LAST_MONTH = 3  # enrolment rule

# --------------------------------------------------------------- Pilot targets
PILOT_TARGETS = {
    "extra_orders_per_student_month": 3.0,
    "reward_cost_per_extra_order_rs": 15.0,   # under
    "share_reaching_bronze": 0.30,
    "mess_shield_renewal_after_week2": 0.60,
    "orders_per_gate_drop": 15.0,
    "avg_meal_rating": 4.0,
}
