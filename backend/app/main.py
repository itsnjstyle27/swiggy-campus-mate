"""HTTP API for the student app and the Swiggy ops console.

Run: uvicorn app.main:app --port 8000 (from backend/).
Endpoints are plain `def` on purpose: they run in the threadpool, so a call
from the backend to its own simulated MCP server never blocks the event loop.
"""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from datetime import datetime, time, timedelta
from functools import lru_cache
from typing import Literal

from fastapi import Depends, FastAPI, File, Header, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, RedirectResponse
from pydantic import BaseModel, Field

from . import clock, db, seed
from .config import settings
from .domain import rules
from .domain.timeutil import week_start
from .mcp import client as mcp
from .mcp import oauth, simulator
from .mcp.client import McpError
from .ml import meal_model, pilot
from .services import attendance, menus, mess_shield, ops, orders, students, swiggy
from .services.students import Invalid, NotFound

log = logging.getLogger("app")


@asynccontextmanager
async def lifespan(_: FastAPI):
    db.connect()
    seed.seed()
    meal_model.get_model()  # trains on first run (~10 s), then loads from disk
    log.info("Ready. MCP mode=%s", settings.mcp_mode)
    yield


app = FastAPI(title="Mess Shield + Swiggy Attendance", version="0.1.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=[settings.public_web_url, "http://localhost:3000", "http://127.0.0.1:3000"],
                   allow_methods=["*"], allow_headers=["*"])


@app.middleware("http")
async def swiggy_source_header(request: Request, call_next):
    """Tell the app where a response's restaurant data came from, so it can say "saved" or "sample" in plain words."""
    box = swiggy.begin_request()
    response = await call_next(request)
    if box.get("source") and settings.mcp_mode == "live":
        response.headers["X-Swiggy-Source"] = box["source"]
        if box.get("saved_at"):
            response.headers["X-Swiggy-Saved-At"] = str(int(box["saved_at"]))
        response.headers["Access-Control-Expose-Headers"] = "X-Swiggy-Source, X-Swiggy-Saved-At"
    return response
app.include_router(simulator.router)


@app.exception_handler(Invalid)
def _invalid(_: Request, e: Invalid):
    return JSONResponse({"detail": str(e)}, status_code=400)


@app.exception_handler(NotFound)
def _not_found(_: Request, e: NotFound):
    return JSONResponse({"detail": str(e)}, status_code=404)


@app.exception_handler(McpError)
def _mcp(_: Request, e: McpError):
    return JSONResponse({"detail": str(e), "mcp_auth": e.auth}, status_code=401 if e.auth else 502)


def student_id(x_student_id: str = Header(default="")) -> str:
    """Prototype identity: the app sends the chosen student's id. Production uses Swiggy login + Student Rewards."""
    sid = x_student_id.strip()
    if not sid or not db.one("SELECT id FROM students WHERE id = ?", (sid,)):
        raise HTTPException(401, "Pick a student to continue.")
    return sid


# ------------------------------------------------------------------ meta, clock, demo
@app.get("/api/health")
def health():
    return {"ok": True}


@app.get("/api/meta")
def meta():
    return {"campus": settings.campus_name, "mcp_mode": settings.mcp_mode, "mcp": oauth.status() if settings.mcp_mode == "live" else None,
            "ai_menu_reader": menus.ai_available(), "now": clock.now().isoformat(),
            "rules": {"weekly_target": rules.WEEKLY_TARGET, "min_order_rs": rules.QUALIFYING_MIN_ORDER_RS,
                      "slots": [{"key": s.key, "label": s.label, "meal": s.meal} for s in rules.SLOTS],
                      "price_band": [rules.MESS_SHIELD_PRICE_MIN_RS, rules.MESS_SHIELD_PRICE_MAX_RS],
                      "partner_discount_pct": rules.PARTNER_DISCOUNT_PCT,
                      "badges": [{"key": b.key, "name": b.name, "weeks": b.weeks, "perk_pct": b.mess_shield_extra_pct, "bonus": b.bonus_label}
                                 for b in rules.BADGES]}}


class AdvanceIn(BaseModel):
    hours: float = Field(0, ge=0, le=24 * 14)
    days: float = Field(0, ge=0, le=14)


@app.get("/api/clock")
def get_clock():
    now = clock.now()
    return {"now": now.isoformat(), "week_start": week_start(now).isoformat()}


@app.post("/api/clock/advance")
def advance_clock(body: AdvanceIn):
    return {"now": clock.advance(hours=body.hours, days=body.days).isoformat()}


@app.post("/api/clock/jump")
def jump_clock(to: Literal["next_monday", "tonight", "tomorrow_morning"] = Query(...)):
    now = clock.now()
    if to == "next_monday":
        target = datetime.combine(week_start(now) + timedelta(days=7), time(9, 0))
    elif to == "tonight":
        target = datetime.combine(now.date(), time(20, 30))
    else:
        target = datetime.combine(now.date() + timedelta(days=1), time(9, 0))
    if target <= now:
        target += timedelta(days=1)
    return {"now": clock.set_now(target).isoformat()}


@app.post("/api/demo/reset")
def demo_reset():
    clock.set_now(clock.real_now_ist())
    seed.seed(force=True)
    return {"ok": True, "now": clock.now().isoformat()}


# ------------------------------------------------------------------ students
class NewStudentIn(BaseModel):
    name: str = Field(..., max_length=60)
    hostel_id: str


class VerifyStartIn(BaseModel):
    email: str = Field(..., max_length=120)


class VerifyConfirmIn(BaseModel):
    code: str = Field(..., max_length=10)


class PrefsIn(BaseModel):
    veg: bool | None = None
    dislikes: list[str] | None = Field(None, max_length=20)
    cuisines: list[str] | None = Field(None, max_length=8)
    budget_max: int | None = None
    max_meals_per_week: int | None = None
    finish_onboarding: bool = False


@app.get("/api/personas")
def personas():
    return students.personas()


@app.get("/api/options")
def options():
    return students.options()


@app.post("/api/students")
def create_student(body: NewStudentIn):
    return students.create(body.name, body.hostel_id)


@app.get("/api/me")
def me(sid: str = Depends(student_id)):
    return students.get(sid)


@app.patch("/api/me/preferences")
def prefs(body: PrefsIn, sid: str = Depends(student_id)):
    return students.update_preferences(sid, **body.model_dump())


@app.post("/api/me/verify/start")
def verify_start(body: VerifyStartIn, sid: str = Depends(student_id)):
    return students.start_verification(sid, body.email)


@app.post("/api/me/verify/confirm")
def verify_confirm(body: VerifyConfirmIn, sid: str = Depends(student_id)):
    return students.confirm_verification(sid, body.code)


# ------------------------------------------------------------------ attendance
class PartnerIn(BaseModel):
    partner_id: str | None = None
    invite_name: str | None = Field(None, max_length=60)
    invite_email: str | None = Field(None, max_length=120)


class ReferralIn(BaseModel):
    name: str = Field(..., min_length=2, max_length=60)
    email: str = Field(..., max_length=120)


@app.get("/api/attendance")
def get_attendance(sid: str = Depends(student_id)):
    return attendance.register(sid)


@app.post("/api/attendance/proxy")
def proxy(sid: str = Depends(student_id)):
    return attendance.use_proxy(sid)


@app.post("/api/attendance/rewards/seen")
def rewards_seen(sid: str = Depends(student_id)):
    attendance.mark_rewards_seen(sid)
    return {"ok": True}


@app.get("/api/attendance/partner-candidates")
def partner_candidates(sid: str = Depends(student_id)):
    return attendance.partner_candidates(sid)


@app.post("/api/attendance/partner")
def set_partner(body: PartnerIn, sid: str = Depends(student_id)):
    return attendance.set_partner(sid, partner_id=body.partner_id, invite_name=body.invite_name, invite_email=body.invite_email)


@app.get("/api/attendance/backlog/restaurants")
def backlog_restaurants(sid: str = Depends(student_id)):
    return attendance.backlog_restaurants(sid)


@app.post("/api/attendance/backlog/referral")
def backlog_referral(body: ReferralIn, sid: str = Depends(student_id)):
    return attendance.refer_friend(sid, body.name, body.email)


# ------------------------------------------------------------------ mess shield
class SuggestIn(BaseModel):
    which: str = "this"
    meal_keys: list[str] | None = Field(None, max_length=14)


class Selection(BaseModel):
    key: str
    item_id: str
    slot: str | None = None


class SubscribeIn(BaseModel):
    which: str = "this"
    selections: list[Selection] = Field(..., max_length=3)


class MealActionIn(BaseModel):
    action: Literal["skip", "unskip", "swap", "slot"]
    item_id: str | None = None
    slot: str | None = None


class RateIn(BaseModel):
    stars: int = Field(..., ge=1, le=5)


@app.get("/api/mess-shield/week")
def ms_week(which: str = "this", sid: str = Depends(student_id)):
    return mess_shield.week_view(sid, which)


@app.post("/api/mess-shield/suggest")
def ms_suggest(body: SuggestIn, sid: str = Depends(student_id)):
    return mess_shield.suggest(sid, body.which, body.meal_keys)


@app.post("/api/mess-shield/subscribe")
def ms_subscribe(body: SubscribeIn, sid: str = Depends(student_id)):
    return mess_shield.subscribe(sid, body.which, [s.model_dump() for s in body.selections])


@app.post("/api/mess-shield/meals/{meal_id}")
def ms_meal(meal_id: int, body: MealActionIn, sid: str = Depends(student_id)):
    return mess_shield.change_meal(sid, meal_id, body.action, body.item_id, body.slot)


@app.post("/api/mess-shield/meals/{meal_id}/rate")
def ms_rate(meal_id: int, body: RateIn, sid: str = Depends(student_id)):
    return mess_shield.rate_meal(sid, meal_id, body.stars)


@app.get("/api/mess-shield/upcoming")
def ms_upcoming(sid: str = Depends(student_id)):
    return mess_shield.upcoming(sid)


# ------------------------------------------------------------------ menu
class MenuSaveIn(BaseModel):
    which: str = "this"
    days: list[dict[str, list[str]]]
    source: Literal["photo", "typed"] = "photo"


class MenuEditIn(BaseModel):
    which: str = "this"
    day: int = Field(..., ge=0, le=6)
    meal: str
    dishes: list[str] = Field(..., max_length=8)


class WhichIn(BaseModel):
    which: str = "this"


@app.post("/api/menu/read")
def menu_read(photo: UploadFile = File(...), sid: str = Depends(student_id)):
    data = photo.file.read(menus.MAX_IMAGE_BYTES + 1)
    return menus.read_photo(data, photo.content_type or "")


@app.post("/api/menu/save")
def menu_save(body: MenuSaveIn, sid: str = Depends(student_id)):
    return menus.save_week(sid, body.which, body.days, body.source)


@app.post("/api/menu/edit")
def menu_edit(body: MenuEditIn, sid: str = Depends(student_id)):
    return menus.edit_meal(sid, body.which, body.day, body.meal, body.dishes)


@app.post("/api/menu/copy-last-week")
def menu_copy(body: WhichIn, sid: str = Depends(student_id)):
    return menus.copy_last_week(sid, body.which)


@app.get("/api/menu/history")
def menu_history(which: str = "this", sid: str = Depends(student_id)):
    return menus.history(sid, which)


# ------------------------------------------------------------------ wallet and orders
class TopupIn(BaseModel):
    amount: float


class OrderItem(BaseModel):
    menu_item_id: str
    quantity: int = Field(1, ge=1, le=5)


class OrderIn(BaseModel):
    restaurant_id: str
    items: list[OrderItem] = Field(..., min_length=1, max_length=10)
    purpose: Literal["regular", "backlog"] = "regular"


@app.get("/api/wallet")
def get_wallet(sid: str = Depends(student_id)):
    return mess_shield.wallet(sid)


@app.post("/api/wallet/topup")
def wallet_topup(body: TopupIn, sid: str = Depends(student_id)):
    return mess_shield.topup(sid, body.amount)


@app.get("/api/food/search")
def food_search(q: str = Query(..., max_length=60), veg: bool = False, sid: str = Depends(student_id)):
    return orders.search(q, veg)


@app.get("/api/food/restaurants/{rid}/menu")
def food_menu(rid: str, sid: str = Depends(student_id)):
    return orders.restaurant_menu(rid)


@app.post("/api/orders")
def place_order(body: OrderIn, sid: str = Depends(student_id)):
    return orders.place(sid, body.restaurant_id, [i.model_dump() for i in body.items], body.purpose)


# ------------------------------------------------------------------ ops console
@lru_cache(maxsize=1)
def _pilot_report() -> dict:
    return pilot.report()


@app.get("/api/ops/overview")
def ops_overview():
    return ops.overview()


@app.get("/api/ops/forecast")
def ops_forecast(which: Literal["this", "next"] = "next"):
    return ops.forecast_week(which)


@app.get("/api/ops/gate-drops")
def ops_gate_drops(day: str | None = None):
    return ops.gate_drops(day)


@app.get("/api/ops/partners")
def ops_partners():
    return ops.partner_quality()


@app.get("/api/ops/economics")
def ops_economics(margin_pct: float = Query(rules.CONTRIBUTION_MARGIN_PCT, gt=0, le=40),
                  order_rs: float = Query(rules.TYPICAL_ORDER_RS, gt=0, le=2000),
                  meal_rs: float = Query(rules.TYPICAL_MESS_SHIELD_MEAL_RS, gt=0, le=1000),
                  cofund_pct: float = Query(rules.DINEOUT_COFUND_PCT, ge=0, le=100)):
    return ops.economics(margin_pct, order_rs, meal_rs, cofund_pct)


@app.get("/api/ops/pilot")
def ops_pilot():
    return _pilot_report()


@app.get("/api/ops/model")
def ops_model():
    return meal_model.MealModel.card()


@app.get("/api/ops/mcp-log")
def ops_mcp_log(limit: int = Query(50, ge=1, le=200)):
    return ops.mcp_log(limit)


# ------------------------------------------------------------------ Swiggy MCP connection
@app.get("/api/mcp/status")
def mcp_status():
    return {"mode": settings.mcp_mode, **(oauth.status() if settings.mcp_mode == "live" else {"connected": True}), **swiggy.status()}


@app.get("/api/mcp/tools")
def mcp_tools(server: Literal["food", "dineout", "instamart"] = "food"):
    return mcp.get(server).list_tools()


@app.get("/api/mcp/oauth/start")
def mcp_oauth_start():
    if settings.mcp_mode != "live":
        raise Invalid("Set SWIGGY_MCP_MODE=live to connect a Swiggy account.")
    return RedirectResponse(oauth.start())


@app.get("/api/mcp/oauth/callback")
def mcp_oauth_callback(code: str = "", state: str = "", error: str = ""):
    if error or not code:
        return RedirectResponse(f"{settings.public_web_url}/ops/mcp?mcp=error")
    oauth.finish(code, state)
    return RedirectResponse(f"{settings.public_web_url}/ops/mcp?mcp=connected")


@app.post("/api/mcp/oauth/signout")
def mcp_signout():
    oauth.sign_out()
    db.kv_set("swiggy_address_id", None)  # another account has other addresses
    swiggy.clear_cache()
    db.kv_set("swiggy_cooldown_until", 0)
    return {"ok": True}


# Instamart and Dineout tabs show the sample catalog: the prototype spends its Swiggy calls on Food, where
# Mess Shield and Attendance live. The badge rewards they show (Instamart coupon, Dineout cash) are real app data.
@app.get("/api/instamart/products")
def instamart_products(q: str = Query("", max_length=60), sid: str = Depends(student_id)):
    return {"items": simulator.call_tool("instamart", "search_products", {"query": q}, "sample")["data"]["products"], "sample": True}


@app.get("/api/dineout/restaurants")
def dineout_restaurants(q: str = Query("", max_length=60), sid: str = Depends(student_id)):
    return {"items": simulator.call_tool("dineout", "search_restaurants_dineout", {"query": q}, "sample")["data"]["restaurants"],
            "sample": True}


@app.get("/api/mcp/addresses")
def mcp_addresses():
    """Saved Swiggy addresses, so the ops console can pick where searches and carts are priced for."""
    if settings.mcp_mode != "live":
        return {"mode": settings.mcp_mode, "selected": None, "addresses": []}
    return {"mode": "live", "selected": mcp.address_id(), "addresses": swiggy.saved_addresses()}


class AddressIn(BaseModel):
    id: str = Field(min_length=1, max_length=64)


@app.post("/api/mcp/address")
def mcp_set_address(body: AddressIn):
    if settings.mcp_mode != "live":
        raise Invalid("Addresses are only used with a real Swiggy account.")
    if body.id not in {a["id"] for a in swiggy.saved_addresses()}:
        raise Invalid("That address isn't saved on this Swiggy account.")
    db.kv_set("swiggy_address_id", body.id)  # saved results are keyed by address, so nothing needs clearing
    return mcp_addresses()

