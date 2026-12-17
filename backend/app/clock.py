"""Simulated campus clock (IST).

The demo has to show a week passing in two minutes, so every rule reads time
from here, never from datetime.now(). The clock stands still until a demo
control moves it: a demo left open overnight must not lose a student's Daily
Run or pass a cut-off by itself. It only moves forward, except on a reset.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from . import db

IST = timezone(timedelta(hours=5, minutes=30))


def real_now_ist() -> datetime:
    return datetime.now(IST).replace(tzinfo=None, microsecond=0)


def now() -> datetime:
    a = db.kv_get("clock_anchor")
    return datetime.fromisoformat(a["sim"]) if a else set_now(real_now_ist())


def set_now(value: datetime) -> datetime:
    value = value.replace(microsecond=0)
    db.kv_set("clock_anchor", {"sim": value.isoformat()})
    return value


def advance(hours: float = 0, days: float = 0) -> datetime:
    if hours < 0 or days < 0:
        raise ValueError("The clock only moves forward.")
    return set_now(now() + timedelta(hours=hours, days=days))
