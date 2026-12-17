"""Swiggy Attendance: the Weekly Streak and the Daily Run.

Two pure functions over a student's facts. Nothing is stored as "the current
streak": it is recomputed from orders, Tiffin deliveries, proxies and backlogs
every time, so the result is reproducible, auditable and cannot drift.

Weekly Streak
  * A week is Monday to Sunday and needs 2 orders. The week counts the moment
    the second order lands, and pays that streak week's coupon.
  * Badges reward the total orders in the streak: Bronze 5, Silver 15, Gold 25.
  * A missed week can be revived by a Backlog, twice per streak. Not revived in
    time, or missed again after two Backlogs: the streak restarts at zero and
    the badges are lost.

Daily Run
  * Days in a row with an order or a delivered Tiffin meal. Bonuses at 10, 20
    and 30 days. A missed day restarts only the Run. Proxy and Backlog can't
    fill a gap.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime, timedelta

from . import rules
from .timeutil import week_end_exclusive


# ------------------------------------------------------------------ Weekly Streak
@dataclass
class WeekFacts:
    week_start: date
    counted_orders: int      # own orders and delivered Tiffin meals
    proxy_in: int = 0        # orders borrowed from the partner this week
    proxy_out: int = 0       # orders lent to the partner this week
    backlogs: int = 0        # Backlogs made this week; each revives the previous week
    backlog_orders: int = 0  # of those, the student's own orders (a referral is the friend's order)

    @property
    def total(self) -> int:
        return max(0, self.counted_orders + self.proxy_in - self.proxy_out)


@dataclass
class WeekResult:
    week_start: date
    orders: int
    status: str            # met | saved | missed | at_risk | in_progress
    streak_after: int
    orders_after: int      # total orders in the streak, what badges are measured on
    badge_after: str | None
    coupon_rs: int = 0
    note: str = ""


@dataclass
class StreakState:
    streak: int = 0        # weeks in the streak, including this week once it has 2 orders
    orders: int = 0        # total orders in the streak
    badge: str | None = None
    backlogs_used: int = 0
    weeks: list[WeekResult] = field(default_factory=list)
    unlocked: list[tuple[str, date]] = field(default_factory=list)      # (badge, week it was reached in)
    at_risk_week: date | None = None      # a missed week that can still be revived
    save_deadline: datetime | None = None
    current_orders: int = 0
    current_met: bool = False

    @property
    def backlogs_left(self) -> int:
        return max(0, rules.BACKLOGS_PER_STREAK - self.backlogs_used)

    @property
    def next_badge(self) -> rules.Badge | None:
        return next((b for b in rules.BADGES if self.orders < b.orders), None)


def _badge_key(orders: int) -> str | None:
    b = rules.badge_for_orders(orders)
    return b.key if b else None


def compute_streak(weeks: list[WeekFacts], now: datetime) -> StreakState:
    """Replay weeks in order. `weeks` must be contiguous from enrolment to the current week."""
    st = StreakState()
    pending: WeekResult | None = None   # a missed week still waiting for a Backlog

    def stamp(r: WeekResult) -> None:
        r.streak_after, r.orders_after, r.badge_after = st.streak, st.orders, _badge_key(st.orders)
        for b in rules.BADGES:
            if st.orders >= b.orders and all(k != b.key for k, _ in st.unlocked):
                st.unlocked.append((b.key, r.week_start))

    def restart(r: WeekResult, why: str) -> None:
        lost = _badge_key(st.orders)
        st.streak = st.orders = st.backlogs_used = 0
        r.status, r.note = "missed", why + (f". {rules.BADGE_BY_KEY[lost].name} lost" if lost else "")
        stamp(r)

    for w in weeks:
        closed = week_end_exclusive(w.week_start) <= now
        this = WeekResult(w.week_start, w.total, "in_progress", 0, 0, None)

        # 1. Last week was missed: a Backlog made this week revives it, or the streak restarts when this week closes.
        if pending is not None:
            if w.backlogs > 0:
                st.backlogs_used += 1
                st.streak += 1
                st.orders += min(w.backlogs, w.backlog_orders)
                pending.status = "saved"
                pending.note = f"Revived with Backlog {st.backlogs_used} of {rules.BACKLOGS_PER_STREAK}"
                pending.coupon_rs = rules.streak_coupon(st.streak)
                stamp(pending)
                pending = None
            elif closed:
                restart(pending, "Not revived in time")
                pending = None

        if not closed:
            st.current_orders = w.total

        # 2. This week.
        if pending is not None:
            # The streak is on hold until last week is revived, so this week's orders wait too.
            this.note = "On hold until last week is revived"
            stamp(this)
        elif w.total >= rules.WEEKLY_TARGET:
            st.streak += 1
            st.orders += w.total
            st.current_met = not closed
            this.status = "met"
            this.coupon_rs = rules.streak_coupon(st.streak)
            this.note = "Met with Proxy" if w.proxy_in and w.total - w.proxy_in < rules.WEEKLY_TARGET else ""
            stamp(this)
        elif not closed:
            st.orders += w.total          # badges move with every order, not only when the week closes
            stamp(this)
        elif st.streak == 0:
            st.orders = 0
            this.status, this.note = "missed", "No streak to lose yet"
            stamp(this)
        elif st.backlogs_used >= rules.BACKLOGS_PER_STREAK:
            restart(this, "Both Backlogs used")
        else:
            st.orders += w.total          # still part of the streak unless it is lost
            this.status = "at_risk"
            this.note = f"{w.total} of {rules.WEEKLY_TARGET} orders"
            stamp(this)
            pending = this
        st.weeks.append(this)

    if pending is not None:
        st.at_risk_week = pending.week_start
        st.save_deadline = week_end_exclusive(pending.week_start) + timedelta(days=rules.BACKLOG_WINDOW_DAYS)
    st.badge = _badge_key(st.orders)
    return st


# ---------------------------------------------------------------------- Daily Run
@dataclass
class RunMilestone:
    key: str            # unique per Run and lap
    bonus: rules.RunBonus
    reached_on: date


@dataclass
class RunState:
    days: int = 0                  # length of the live Run
    started_on: date | None = None
    ordered_today: bool = False
    best: int = 0
    milestones: list[RunMilestone] = field(default_factory=list)  # every bonus ever earned, oldest first

    @property
    def lap_day(self) -> int:
        """Position in the current 30-day lap (1 to 30), 0 with no Run."""
        return (self.days - 1) % rules.RUN_LAP_DAYS + 1 if self.days else 0

    @property
    def next_bonus(self) -> rules.RunBonus:
        done = self.lap_day % rules.RUN_LAP_DAYS   # a finished lap points at the next lap's first bonus
        return next(b for b in rules.RUN_BONUSES if b.days > done)

    @property
    def days_to_next(self) -> int:
        return self.next_bonus.days - self.lap_day % rules.RUN_LAP_DAYS


def compute_run(days: set[date], today: date) -> RunState:
    """`days` are the dates with an order placed or a Tiffin meal delivered."""
    st = RunState(ordered_today=today in days)
    start: date | None = None
    length = 0
    prev: date | None = None
    by_day = {b.days: b for b in rules.RUN_BONUSES}
    for d in sorted(x for x in days if x <= today):
        if prev is not None and d == prev + timedelta(days=1):
            length += 1
        else:
            start, length = d, 1
        prev = d
        st.best = max(st.best, length)
        bonus = by_day.get((length - 1) % rules.RUN_LAP_DAYS + 1)
        if bonus:
            st.milestones.append(RunMilestone(f"run:{start.isoformat()}:{length}", bonus, d))
    # Yesterday's Run is still alive until today ends.
    if prev is not None and prev >= today - timedelta(days=1):
        st.days, st.started_on = length, start
    return st
