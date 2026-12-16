"""Simulated campus clock (IST).

The demo has to show a week passing in two minutes, so every rule reads time
from here, never from datetime.now(). The clock keeps running in real time from
an anchor; "advance" moves the anchor forward. Nothing is ever back-dated.
"""
from __future__ import annotations

import time as _time
from datetime import datetime, timedelta, timezone

from . import db

IST = timezone(timedelta(hours=5, minutes=30))


def real_now_ist() -> datetime:
    return datetime.now(IST).replace(tzinfo=None, microsecond=0)


def _anchor() -> tuple[float, str]:
    a = db.kv_get("clock_anchor")
    if a is None:
        a = {"real": _time.time(), "sim": real_now_ist().isoformat()}
        db.kv_set("clock_anchor", a)
    return a["real"], a["sim"]


def now() -> datetime:
    real, sim = _anchor()
    return (datetime.fromisoformat(sim) + timedelta(seconds=_time.time() - real)).replace(microsecond=0)


def set_now(value: datetime) -> datetime:
    db.kv_set("clock_anchor", {"real": _time.time(), "sim": value.replace(microsecond=0).isoformat()})
    return now()


def advance(hours: float = 0, days: float = 0) -> datetime:
    if hours < 0 or days < 0:
        raise ValueError("The clock only moves forward.")
    return set_now(now() + timedelta(hours=hours, days=days))
