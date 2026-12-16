"""Calendar helpers. All times in the app are naive datetimes in IST.

Weeks run Monday 00:00 to Sunday 23:59:59, as the Attendance rules say.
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


def cutoff_for(meal_date: date, slot_key: str) -> datetime:
    """Last moment a Mess Shield meal can be changed or skipped."""
    slot = rules.SLOT_BY_KEY[slot_key]
    if slot.meal == "lunch":
        return datetime.combine(meal_date - timedelta(days=1), rules.LUNCH_CUTOFF)
    return datetime.combine(meal_date, rules.DINNER_CUTOFF)


def drop_time(meal_date: date, slot_key: str) -> datetime:
    return datetime.combine(meal_date, rules.SLOT_BY_KEY[slot_key].drop_time)


def iso(d: date | datetime) -> str:
    return d.isoformat()
