"""Swiggy Attendance streak engine.

A pure function over a student's weekly facts. Nothing is stored as "the
current streak": it is recomputed from orders, proxies and backlog saves every
time, so the result is reproducible, auditable and cannot drift.

Rules (business model, "Swiggy Attendance"):
  * Week = Monday to Sunday. Target is 2 counted orders.
  * A missed week can be saved within 7 days by a Backlog (order from a
    never-tried restaurant, or a referral who joins and orders). 2 Backlogs per
    streak, 3 while Gold. A saved week counts toward the streak.
  * Missed and not saved: drop one badge level, never back to zero
    (Gold -> Silver at 8, Silver -> Bronze at 4).
  * Badges: Bronze 4, Silver 8, Gold 12. One-time bonuses are granted once per
    student, ever, so dropping and re-climbing cannot farm them.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime, timedelta

from . import rules
from .timeutil import week_end_exclusive


@dataclass
class WeekFacts:
    week_start: date
    counted_orders: int          # own counted orders (₹149+ app orders and Mess Shield meals)
    proxy_in: int = 0            # orders borrowed from the partner this week
    proxy_out: int = 0           # orders lent to the partner this week
    backlog_saves_prev: int = 0  # Backlog actions in this week that save the previous week

    @property
    def total(self) -> int:
        return self.counted_orders + self.proxy_in - self.proxy_out


@dataclass
class WeekResult:
    week_start: date
    orders: int
    status: str        # met | saved | missed | at_risk | in_progress | pending_save
    streak_after: int
    badge_after: str | None
    note: str = ""


@dataclass
class AttendanceState:
    streak: int = 0
    badge: str | None = None
    backlogs_used: int = 0
    backlogs_allowed: int = rules.BACKLOGS_PER_STREAK
    bonuses_earned: list[str] = field(default_factory=list)
    weeks: list[WeekResult] = field(default_factory=list)
    at_risk_week: date | None = None       # a missed week that can still be saved
    save_deadline: datetime | None = None
    current_week: date | None = None
    current_orders: int = 0
    events: list[dict] = field(default_factory=list)

    @property
    def next_badge(self) -> rules.Badge | None:
        for b in rules.BADGES:
            if self.streak < b.weeks:
                return b
        return None


def _badge_key(streak: int) -> str | None:
    b = rules.badge_for_streak(streak)
    return b.key if b else None


def compute(weeks: list[WeekFacts], now: datetime, already_granted: set[str] | None = None) -> AttendanceState:
    """Replay weeks in order. `weeks` must be contiguous from enrolment to the current week."""
    st = AttendanceState()
    granted = set(already_granted or ())
    pending_idx: int | None = None  # index of a missed week waiting for a save

    def allowed() -> int:
        return rules.BACKLOGS_PER_STREAK_GOLD if _badge_key(st.streak) == "gold" else rules.BACKLOGS_PER_STREAK

    def on_streak_change(week: date) -> None:
        b = _badge_key(st.streak)
        if b and b not in granted:
            granted.add(b)
            st.bonuses_earned.append(b)
            st.events.append({"type": "badge_unlocked", "badge": b, "week": week.isoformat()})

    def new_run(week: date, reason: str) -> None:
        st.backlogs_used = 0
        st.events.append({"type": "streak_dropped", "week": week.isoformat(), "reason": reason, "streak": st.streak})

    for i, w in enumerate(weeks):
        closed = week_end_exclusive(w.week_start) <= now

        # 1. Resolve a missed previous week: saved by a Backlog made in this week, or dropped.
        if pending_idx is not None and pending_idx == i - 1:
            prev = st.weeks[pending_idx]
            if w.backlog_saves_prev > 0 and st.backlogs_used < allowed():
                st.backlogs_used += 1
                st.streak += 1
                prev.status, prev.note = "saved", f"Saved with Backlog {st.backlogs_used} of {allowed()}"
                prev.streak_after, prev.badge_after = st.streak, _badge_key(st.streak)
                on_streak_change(prev.week_start)
                pending_idx = None
            elif closed:
                before = _badge_key(st.streak)
                st.streak = rules.drop_one_level(st.streak)
                prev.status = "missed"
                prev.note = f"Not saved: {(before or 'no badge').title()} → {(_badge_key(st.streak) or 'no badge').title()}"
                prev.streak_after, prev.badge_after = st.streak, _badge_key(st.streak)
                new_run(prev.week_start, "not_saved")
                pending_idx = None
            # else: still inside the save window; stays at_risk below

        # 2. This week's own result.
        orders = max(0, w.total)
        if not closed:
            st.current_week, st.current_orders = w.week_start, orders
            st.weeks.append(WeekResult(w.week_start, orders, "in_progress", st.streak, _badge_key(st.streak)))
            continue
        if orders >= rules.WEEKLY_TARGET:
            st.streak += 1
            note = "Met with Proxy" if w.proxy_in else ""
            st.weeks.append(WeekResult(w.week_start, orders, "met", st.streak, _badge_key(st.streak), note))
            on_streak_change(w.week_start)
        else:
            st.weeks.append(WeekResult(w.week_start, orders, "at_risk", st.streak, _badge_key(st.streak),
                                       f"{orders} of {rules.WEEKLY_TARGET}; 7 days to save it"))
            pending_idx = i

    if pending_idx is not None:
        ws = st.weeks[pending_idx].week_start
        st.at_risk_week = ws
        st.save_deadline = week_end_exclusive(ws) + timedelta(days=rules.BACKLOG_WINDOW_DAYS)

    st.badge = _badge_key(st.streak)
    st.backlogs_allowed = allowed()
    st.bonuses_earned = [b for b in st.bonuses_earned]
    return st
