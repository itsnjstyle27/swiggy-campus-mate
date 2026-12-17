"""Mess menu: photo -> structured weekly menu (Claude vision), shared by the
whole hostel. Anyone can correct a dish; every change is kept in menu_edits.

The model only reads the photo. It never decides prices, restaurants or
streaks: those stay in deterministic, tested code.
"""
from __future__ import annotations

import base64
import json
import os
from pathlib import Path
from datetime import timedelta

from pydantic import BaseModel, Field, ValidationError

from .. import clock, db
from ..config import settings
from ..domain.timeutil import DAY_NAMES
from . import students
from .tiffin import MEALS_SHOWN, get_menu, resolve_week
from .students import Invalid

MAX_IMAGE_BYTES = 8 * 1024 * 1024
ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}


class DayMenu(BaseModel):
    day: str = Field(description="Mon, Tue, Wed, Thu, Fri, Sat or Sun")
    breakfast: list[str] = Field(default_factory=list)
    lunch: list[str] = Field(default_factory=list)
    snacks: list[str] = Field(default_factory=list)
    dinner: list[str] = Field(default_factory=list)


class WeeklyMenu(BaseModel):
    days: list[DayMenu]
    notes: str = Field(default="", description="Anything unreadable or ambiguous, in one short sentence")


SYSTEM = (
    "You read photos of Indian hostel mess menus and return the weekly menu as JSON. "
    "Copy dish names as written, fixing only obvious spelling. One dish per list entry; split 'Dal + Rice' into two. "
    "Map meal headings to breakfast, lunch, snacks (evening tea) or dinner. If a cell is unreadable, leave it out and say so in notes. "
    "Do not invent dishes."
)


def _schema() -> dict:
    s = WeeklyMenu.model_json_schema()
    # structured outputs need closed objects
    for d in [s, *s.get("$defs", {}).values()]:
        if d.get("type") == "object":
            d["additionalProperties"] = False
            d["required"] = list(d.get("properties", {}).keys())
    return s


def ai_available() -> bool:
    """True when the Anthropic SDK can find credentials: an env var, or a profile saved by `ant auth login`."""
    if os.getenv("ANTHROPIC_API_KEY") or os.getenv("ANTHROPIC_AUTH_TOKEN") or os.getenv("ANTHROPIC_PROFILE"):
        return True
    cfg = Path(os.getenv("XDG_CONFIG_HOME") or Path.home() / ".config") / "anthropic"
    return (cfg / "credentials").is_dir()


def read_photo(image: bytes, media_type: str) -> dict:
    if media_type not in ALLOWED_TYPES:
        raise Invalid("Upload a JPG, PNG or WebP photo.")
    if len(image) > MAX_IMAGE_BYTES:
        raise Invalid("Photo is too large (max 8 MB).")
    try:
        import anthropic
    except ImportError as e:  # pragma: no cover
        raise Invalid("Menu reading needs the anthropic package (pip install anthropic).") from e

    client = anthropic.Anthropic()
    try:
        resp = client.beta.messages.create(
            model=settings.claude_model,
            max_tokens=8000,
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            output_config={"effort": "medium", "format": {"type": "json_schema", "schema": _schema()}},
            system=SYSTEM,
            messages=[{"role": "user", "content": [
                {"type": "image", "source": {"type": "base64", "media_type": media_type,
                                             "data": base64.standard_b64encode(image).decode()}},
                {"type": "text", "text": "Read this week's mess menu."},
            ]}],
        )
    except anthropic.AuthenticationError as e:
        raise Invalid("Menu reading isn't set up: sign in with `ant auth login` or set ANTHROPIC_API_KEY.") from e
    except anthropic.RateLimitError as e:
        raise Invalid("Menu reading is busy. Try again in a minute.") from e
    except anthropic.APIConnectionError as e:
        raise Invalid("Couldn't reach the menu reader. Check the internet connection.") from e
    except anthropic.APIStatusError as e:
        raise Invalid(f"Menu reader error ({e.status_code}). Try again or type the menu.") from e

    if resp.stop_reason == "refusal":
        raise Invalid("The menu reader couldn't process this photo. Type the menu instead.")
    if resp.stop_reason == "max_tokens":
        raise Invalid("The menu was too long to read in one go. Try a tighter photo.")
    text = "".join(b.text for b in resp.content if getattr(b, "type", "") == "text")
    try:
        parsed = WeeklyMenu.model_validate_json(text)
    except ValidationError as e:
        raise Invalid("Couldn't read a menu from that photo. Try a clearer, straight-on photo.") from e
    return _to_grid(parsed)


def _to_grid(m: WeeklyMenu) -> dict:
    grid: list[dict[str, list[str]]] = [{meal: [] for meal in MEALS_SHOWN} for _ in range(7)]
    for d in m.days:
        key = d.day.strip()[:3].title()
        if key in DAY_NAMES:
            i = DAY_NAMES.index(key)
            grid[i] = {"breakfast": d.breakfast, "lunch": d.lunch, "snacks": d.snacks, "dinner": d.dinner}
    filled = sum(1 for d in grid for v in d.values() if v)
    return {"days": grid, "notes": m.notes, "filled_cells": filled}


def _clean(dishes: list[str]) -> list[str]:
    out = []
    for d in dishes:
        d = " ".join(str(d).split())[:60]
        if d:
            out.append(d)
    return out[:8]


def save_week(sid: str, which: str, days: list[dict], source: str) -> dict:
    ws = resolve_week(which)
    s = students.get(sid)
    if s["living"] != "hostel":
        raise Invalid("Mess menus are for hostels. Full Tiffin doesn't need one.")
    if len(days) != 7:
        raise Invalid("A menu needs all 7 days.")
    if not any(_clean(d.get(m, [])) for d in days for m in ("lunch", "dinner")):
        raise Invalid("The menu has no lunch or dinner dishes yet.")
    old = get_menu(s["hostel_id"], ws) or [{} for _ in range(7)]
    now = clock.now().isoformat()
    with db.tx() as c:
        for i, meals in enumerate(days):
            for meal in MEALS_SHOWN:
                dishes = _clean(meals.get(meal, []))
                before = old[i].get(meal, [])
                c.execute("INSERT OR REPLACE INTO mess_menus(hostel_id, week_start, day, meal, dishes, updated_by, updated_at) VALUES (?,?,?,?,?,?,?)",
                          (s["hostel_id"], ws.isoformat(), i, meal, json.dumps(dishes), sid, now))
                if dishes != before:
                    c.execute("INSERT INTO menu_edits(hostel_id, week_start, day, meal, before, after, edited_by, edited_at, source) VALUES (?,?,?,?,?,?,?,?,?)",
                              (s["hostel_id"], ws.isoformat(), i, meal, json.dumps(before), json.dumps(dishes), sid, now, source))
    return {"saved": True, "week_start": ws.isoformat()}


def edit_meal(sid: str, which: str, day: int, meal: str, dishes: list[str]) -> dict:
    ws = resolve_week(which)
    s = students.get(sid)
    if not 0 <= day <= 6 or meal not in MEALS_SHOWN:
        raise Invalid("Unknown meal.")
    menu = get_menu(s["hostel_id"], ws)
    if menu is None:
        raise Invalid("Add the week's menu first.")
    before = menu[day].get(meal, [])
    after = _clean(dishes)
    if not after:
        raise Invalid("A meal needs at least one dish.")
    now = clock.now().isoformat()
    with db.tx() as c:
        c.execute("UPDATE mess_menus SET dishes = ?, updated_by = ?, updated_at = ? WHERE hostel_id = ? AND week_start = ? AND day = ? AND meal = ?",
                  (json.dumps(after), sid, now, s["hostel_id"], ws.isoformat(), day, meal))
        c.execute("INSERT INTO menu_edits(hostel_id, week_start, day, meal, before, after, edited_by, edited_at, source) VALUES (?,?,?,?,?,?,?,?,?)",
                  (s["hostel_id"], ws.isoformat(), day, meal, json.dumps(before), json.dumps(after), sid, now, "correction"))
    return {"saved": True}


def copy_last_week(sid: str, which: str) -> dict:
    ws = resolve_week(which)
    s = students.get(sid)
    prev = get_menu(s["hostel_id"], ws - timedelta(days=7))
    if prev is None:
        raise Invalid("There's no earlier menu to copy.")
    return save_week(sid, which, prev, source="copied_last_week")


def history(sid: str, which: str) -> list[dict]:
    ws = resolve_week(which)
    s = students.get(sid)
    rows = db.q("SELECT e.day, e.meal, e.before, e.after, e.edited_at, e.source, st.name AS editor FROM menu_edits e "
                "LEFT JOIN students st ON st.id = e.edited_by WHERE e.hostel_id = ? AND e.week_start = ? ORDER BY e.edited_at DESC LIMIT 30",
                (s["hostel_id"], ws.isoformat()))
    return [{**r, "day_name": DAY_NAMES[r["day"]], "before": json.loads(r["before"]), "after": json.loads(r["after"])} for r in rows]

