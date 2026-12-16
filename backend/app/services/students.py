"""Student profile, onboarding and simulated Student Rewards verification."""
from __future__ import annotations

import json
import re
import secrets

from .. import clock, db
from ..domain.timeutil import week_start
from ..ml.dishes import COMMON_DISLIKES

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.(edu|ac\.in|edu\.in|org|in|com)$", re.I)
ALLOWED_CUISINES = ["North Indian", "South Indian", "Biryani", "Chinese", "Rolls", "Healthy", "Thali", "Bengali"]


class NotFound(Exception):
    pass


class Invalid(Exception):
    pass


def _row(sid: str) -> dict:
    s = db.one("SELECT s.*, h.name AS hostel_name, h.gate AS hostel_gate FROM students s JOIN hostels h ON h.id = s.hostel_id WHERE s.id = ?", (sid,))
    if not s:
        raise NotFound("Student not found")
    s["dislikes"] = json.loads(s["dislikes"])
    s["cuisines"] = json.loads(s["cuisines"])
    s["verified"] = bool(s["verified"])
    s["veg"] = bool(s["veg"])
    s["onboarded"] = bool(s["onboarded"])
    return s


def get(sid: str) -> dict:
    s = _row(sid)
    partner = None
    if s.get("partner_id"):
        p = db.one("SELECT id, name, verified FROM students WHERE id = ?", (s["partner_id"],))
        if p:
            partner = {"id": p["id"], "name": p["name"], "verified": bool(p["verified"])}
    return {k: s[k] for k in ("id", "name", "email", "hostel_id", "hostel_name", "hostel_gate", "verified", "veg",
                              "budget_max", "max_meals_per_week", "dislikes", "cuisines", "onboarded", "enrolled_week",
                              "orders_last_month", "partner_since")} | {"partner": partner}


def personas() -> list[dict]:
    rows = db.q("SELECT s.id, s.name, s.hostel_id, h.name AS hostel_name, s.onboarded FROM students s JOIN hostels h ON h.id = s.hostel_id "
                "WHERE s.is_demo = 1 ORDER BY s.created_at, s.name")
    blurbs = {"riya": "Bronze, streak 7: one good week from Silver", "arjun": "Silver; Riya's Proxy partner",
              "ananya": "Missed last week: save it with a Backlog", "rohan": "Gold: 15% off and 3 Backlogs",
              "kavya": "New student: sign up and verify"}
    return [{**r, "onboarded": bool(r["onboarded"]), "blurb": blurbs.get(r["id"], "")} for r in rows]


def options() -> dict:
    return {"dislikes": COMMON_DISLIKES, "cuisines": ALLOWED_CUISINES,
            "hostels": db.q("SELECT id, name, gate FROM hostels ORDER BY id")}


def create(name: str, hostel_id: str) -> dict:
    name = name.strip()
    if not 2 <= len(name) <= 60:
        raise Invalid("Enter your name (2-60 characters).")
    if not db.one("SELECT id FROM hostels WHERE id = ?", (hostel_id,)):
        raise Invalid("Pick your hostel.")
    sid = "s" + secrets.token_hex(4)
    with db.tx() as c:
        c.execute("INSERT INTO students(id, name, hostel_id, verified, is_demo, onboarded, created_at) VALUES (?,?,?,0,1,0,?)",
                  (sid, name, hostel_id, clock.now().isoformat()))
    return get(sid)


def start_verification(sid: str, email: str) -> dict:
    """Simulated Student Rewards check. Production reuses Student Rewards (college email or ID card)."""
    email = email.strip().lower()
    if not EMAIL_RE.match(email):
        raise Invalid("Use your college email, for example name@college.edu.")
    code = f"{secrets.randbelow(10**6):06d}"
    db.kv_set(f"otp:{sid}", {"email": email, "code": code})
    # No mail is sent in the prototype; the code is returned so the demo can show it.
    return {"sent_to": email, "demo_code": code}


def confirm_verification(sid: str, code: str) -> dict:
    pending = db.kv_get(f"otp:{sid}")
    if not pending or pending.get("code") != code.strip():
        raise Invalid("That code doesn't match. Check it and try again.")
    with db.tx() as c:
        c.execute("UPDATE students SET verified = 1, email = ? WHERE id = ?", (pending["email"], sid))
    db.kv_set(f"otp:{sid}", None)
    return get(sid)


def update_preferences(sid: str, *, veg: bool | None = None, dislikes: list[str] | None = None,
                       cuisines: list[str] | None = None, budget_max: int | None = None,
                       max_meals_per_week: int | None = None, finish_onboarding: bool = False) -> dict:
    s = _row(sid)
    fields: dict = {}
    if veg is not None:
        fields["veg"] = int(veg)
    if dislikes is not None:
        clean = sorted({d.strip().lower() for d in dislikes if d and d.strip()})[:20]
        if any(len(d) > 30 for d in clean):
            raise Invalid("Keep each dislike short.")
        fields["dislikes"] = json.dumps(clean)
    if cuisines is not None:
        fields["cuisines"] = json.dumps([c for c in cuisines if c in ALLOWED_CUISINES])
    if budget_max is not None:
        if not 99 <= budget_max <= 149:
            raise Invalid("Budget must be between ₹99 and ₹149 a meal.")
        fields["budget_max"] = budget_max
    if max_meals_per_week is not None:
        if not 0 <= max_meals_per_week <= 3:
            raise Invalid("Mess Shield replaces up to 3 meals a week.")
        fields["max_meals_per_week"] = max_meals_per_week
    if finish_onboarding:
        if not s["verified"]:
            raise Invalid("Verify your college email first.")
        fields["onboarded"] = 1
        if not s.get("enrolled_week"):
            fields["enrolled_week"] = week_start(clock.now()).isoformat()
    if fields:
        sets = ", ".join(f"{k} = ?" for k in fields)
        with db.tx() as c:
            c.execute(f"UPDATE students SET {sets} WHERE id = ?", (*fields.values(), sid))
    return get(sid)
