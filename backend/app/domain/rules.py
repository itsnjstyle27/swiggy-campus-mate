"""Business rules of Swiggy Campus League.

Every number the product depends on lives here, so the deck, the app, the ops
console and the tests all read the same values. Where the idea leaves a gap,
the choice made is written next to the constant and marked ASSUMPTION.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import time

# ---------------------------------------------------------------- How big rewards are
# One extra order brings Swiggy about ₹17 (₹225 at a 7.7% margin, see Economics below). The whole ladder is sized
# against that: at 70% use, a 2-a-week student, a 3-a-week student and a 30-day Run each cost less than their extra
# orders bring in, with no partner money. A badge never takes more off a Tiffin meal than Swiggy earns on it.

# ------------------------------------------------------- Attendance: Weekly Streak
WEEKLY_TARGET = 2                 # orders a week; the target never rises
QUALIFYING_MIN_ORDER_RS = 0       # ASSUMPTION: the idea sets no minimum, so every order counts.
#                                   Raise it (for example to 149) and the engine, API and tests follow.
STREAK_COUPONS_RS = {2: 15, 3: 20, 4: 25, 5: 30}  # streak week -> coupon
STREAK_COUPON_CAP_RS = 35         # week 6 onwards, every week


def streak_coupon(week: int) -> int:
    """Coupon earned when a streak reaches `week`. Week 1 earns nothing."""
    if week < 2:
        return 0
    return STREAK_COUPONS_RS.get(week, STREAK_COUPON_CAP_RS)


# ---------------------------------------------------------------- Saving a streak
PROXY_PER_WEEK = 1                # borrow at most one order a week from your partner
PARTNER_CHANGE_COOLDOWN_DAYS = 28  # ASSUMPTION: one partner at a time, changeable once every 4 weeks
BACKLOGS_PER_STREAK = 2           # a third miss restarts the streak
BACKLOG_WINDOW_DAYS = 7           # ASSUMPTION: a missed week can be revived until the next week closes


# --------------------------------------------------------- Attendance: badges
@dataclass(frozen=True)
class Badge:
    key: str
    name: str
    orders: int          # total orders in the current streak that earn it
    tiffin_pct: int      # ongoing Tiffin discount while held
    bonus_label: str     # unlock reward. ASSUMPTION: paid once per student, so a lost badge can't be farmed
    bonus_value_rs: int
    bonus_channel: str   # instamart | dineout


BADGES: tuple[Badge, ...] = (
    Badge("bronze", "Bronze", 5, 3, "₹30 Instamart coupon", 30, "instamart"),
    Badge("silver", "Silver", 15, 5, "₹60 Instamart coupon", 60, "instamart"),
    Badge("gold", "Gold", 25, 7, "₹120 Dineout cash", 120, "dineout"),
)
BADGE_BY_KEY = {b.key: b for b in BADGES}


def badge_for_orders(orders: int) -> Badge | None:
    held = None
    for b in BADGES:
        if orders >= b.orders:
            held = b
    return held


# ------------------------------------------------------------ Attendance: Daily Run
@dataclass(frozen=True)
class RunBonus:
    days: int
    label: str
    value_rs: int
    channel: str   # food | food_free | gift


RUN_BONUSES: tuple[RunBonus, ...] = (
    RunBonus(10, "₹50 special coupon", 50, "food"),
    RunBonus(20, "Free order up to ₹120", 120, "food_free"),
    RunBonus(30, "₹200 gift card", 200, "gift"),
)
RUN_LAP_DAYS = 30                 # ASSUMPTION: day 31 starts a new lap, so nobody gains by breaking a Run

# ------------------------------------------------------------------------ Tiffin
PARTNER_DISCOUNT_PCT = 10         # ASSUMPTION: restaurant-funded, for orders known the night before
TIFFIN_PRICE_MIN_RS = 99          # a Tiffin dish after the partner discount, before the badge discount
TIFFIN_PRICE_MAX_RS = 149
PARTNER_RADIUS_KM = 3.0
TIFFIN_MEALS = ("lunch", "dinner")
FULL_TIFFIN_MIN_DISHES = 3        # a partner needs this many dishes that suit the student
PERIOD_WEEKS = {"week": 1, "month": 4}


@dataclass(frozen=True)
class Slot:
    key: str
    label: str
    drop_time: time
    meal: str


SLOTS: tuple[Slot, ...] = (
    Slot("lunch_1pm", "1:00 pm", time(13, 0), "lunch"),
    Slot("lunch_2pm", "2:00 pm", time(14, 0), "lunch"),
    Slot("dinner_8pm", "8:00 pm", time(20, 0), "dinner"),
    Slot("dinner_10pm", "10:00 pm", time(22, 0), "dinner"),
)
SLOT_BY_KEY = {s.key: s for s in SLOTS}
DEFAULT_SLOT_FOR_MEAL = {"lunch": "lunch_1pm", "dinner": "dinner_8pm"}

NIGHT_BEFORE_CUTOFF = time(21, 0)  # ASSUMPTION on the hour: 9 pm the night before, for every meal

RIDER_CAPACITY_PER_DROP = 15       # ASSUMPTION: one rider carries about 15 bagged meals
TARGET_ORDERS_PER_GATE_DROP = 15

# --------------------------------------------------------------------- Economics
MESS_COST_PER_DAY_RS = 161         # ABV-IIITM: ₹20,000 a semester
TYPICAL_ORDER_RS = 225             # average delivery order runs ₹220-230
TYPICAL_TIFFIN_MEAL_RS = 115
CONTRIBUTION_MARGIN_PCT = 7.7      # of order value; carried over from the earlier business model, confirm the source
BASELINE_ORDERS_PER_WEEK = 0.5     # ASSUMPTION: a light user today, about 2 orders a month
LIGHT_USER_MAX_ORDERS_LAST_MONTH = 3
REWARD_REDEMPTION_PCT = 70        # ASSUMPTION: share of issued reward value that is used
REWARD_COFUND_PCT = 0             # ASSUMPTION: nobody else pays. Any restaurant or brand funding is upside
STOP_RULE_CHECK_WEEK = 4
# A reward that costs more than the contribution an order brings loses money, so that is the limit.
STOP_RULE_RS_PER_EXTRA_ORDER = round(TYPICAL_ORDER_RS * CONTRIBUTION_MARGIN_PCT / 100, 1)

PILOT_TARGETS = {
    "extra_orders_per_student_month": 3.0,
    "reward_cost_per_extra_order_rs": STOP_RULE_RS_PER_EXTRA_ORDER,  # under
    "share_reaching_bronze": 0.30,
    "tiffin_renewal_after_week2": 0.60,
    "orders_per_gate_drop": 15.0,
    "avg_meal_rating": 4.0,
}
