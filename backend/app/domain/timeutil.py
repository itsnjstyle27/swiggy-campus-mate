"""Calendar helpers. All times in the app are naive datetimes in IST.

Weeks run Monday 00:00 to Sunday 23:59:59.
"""
from __future__ import annotations

from datetime import date, datetime, time, timedelta

from . import rules

DAY_NAMES = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")


def week_start(d: date | datetime) -> date:
    if isinstance(d, datetime):
        d = d.date()
    return d - timedelta(days=d.weekday())


def week_end_exclusive(ws: date) -> datetime:
    return datetime.combine(ws + timedelta(days=7), time.min)


def cutoff_for(meal_date: date) -> datetime:
    """Last moment a Tiffin meal can be booked, changed or skipped: the night before, lunch and dinner alike.

    One cut-off for the whole day means the mess and the restaurants get a single, final count.
    """
    return datetime.combine(meal_date - timedelta(days=1), rules.NIGHT_BEFORE_CUTOFF)


def first_open_date(now: datetime) -> date:
    """The earliest day whose meals can still be booked."""
    d = now.date() + timedelta(days=1)
    return d if now < cutoff_for(d) else d + timedelta(days=1)


def drop_time(meal_date: date, slot_key: str) -> datetime:
    return datetime.combine(meal_date, rules.SLOT_BY_KEY[slot_key].drop_time)
