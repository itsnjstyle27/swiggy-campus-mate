"""HTTP API for the student app and the Swiggy ops console.

Run: uvicorn app.main:app --port 8000 (from backend/).
Endpoints are plain `def` on purpose: they run in the threadpool, so a call
from the backend to its own simulated MCP server never blocks the event loop.
"""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from datetime import date, datetime, time, timedelta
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
from .services import league, menus, ops, orders, students, swiggy, tiffin
from .services.students import Invalid, NotFound

log = logging.getLogger("app")


@asynccontextmanager
async def lifespan(_: FastAPI):
    db.connect()
    seed.seed()
    meal_model.get_model()  # trains on first run (~10 s), then loads from disk
    log.info("Ready. MCP mode=%s", settings.mcp_mode)
    yield


app = FastAPI(title="Swiggy Campus League", version="0.1.0", lifespan=lifespan)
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
                      "price_band": [rules.TIFFIN_PRICE_MIN_RS, rules.TIFFIN_PRICE_MAX_RS], "partner_discount_pct": rules.PARTNER_DISCOUNT_PCT,
                      "mess_cost_per_day_rs": rules.MESS_COST_PER_DAY_RS, "typical_order_rs": rules.TYPICAL_ORDER_RS}}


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
def jump_clock(to: Literal["tonight", "tomorrow", "next_monday"] = Query(...)):
    """Demo steps: just past tonight's cut-off, tomorrow evening, or the next week."""
    now = clock.now()
    if to == "tonight":
        target = datetime.combine(now.date(), time(21, 5))
        if target <= now:
            target += timedelta(days=1)
    elif to == "tomorrow":
        target = datetime.combine(now.date() + timedelta(days=1), time(18, 0))
    else:
        target = datetime.combine(week_start(now) + timedelta(days=7), time(9, 0))
    return {"now": clock.set_now(target).isoformat()}


@app.post("/api/demo/reset")
def demo_reset():
    seed.reset()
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


# ------------------------------------------------------------------ League: Swiggy Attendance
class PartnerIn(BaseModel):
    partner_id: str | None = None
    invite_name: str | None = Field(None, max_length=60)
    invite_email: str | None = Field(None, max_length=120)


class ReferralIn(BaseModel):
    name: str = Field(..., min_length=2, max_length=60)
    email: str = Field(..., max_length=120)


@app.get("/api/league")
def get_league(sid: str = Depends(student_id)):
    return league.register(sid)


@app.post("/api/league/proxy")
def proxy(sid: str = Depends(student_id)):
    return league.use_proxy(sid)


@app.post("/api/league/rewards/seen")
def rewards_seen(sid: str = Depends(student_id)):
    league.mark_rewards_seen(sid)
    return {"ok": True}


@app.get("/api/league/partner-candidates")
def partner_candidates(sid: str = Depends(student_id)):
    return league.partner_candidates(sid)


@app.post("/api/league/partner")
def set_partner(body: PartnerIn, sid: str = Depends(student_id)):
    return league.set_partner(sid, partner_id=body.partner_id, invite_name=body.invite_name, invite_email=body.invite_email)


@app.get("/api/league/backlog/restaurants")
def backlog_restaurants(sid: str = Depends(student_id)):
    return league.backlog_restaurants(sid)


@app.post("/api/league/backlog/referral")
def backlog_referral(body: ReferralIn, sid: str = Depends(student_id)):
    return league.refer_friend(sid, body.name, body.email)


@app.post("/api/demo/referral/{referral_id}/order")
def demo_friend_ordered(referral_id: int, sid: str = Depends(student_id)):
    """Stands in for Student Rewards telling us the invited friend joined and ordered."""
    return league.friend_ordered(sid, referral_id)


# ------------------------------------------------------------------ Swiggy Tiffin
class LeaveOptionsIn(BaseModel):
    which: str = "this"
    meal_keys: list[str] = Field(..., min_length=1, max_length=14)
    budget: int | None = None


class Selection(BaseModel):
    key: str
    item_id: str
    slot: str | None = None


class LeaveBookIn(BaseModel):
    which: str = "this"
    selections: list[Selection] = Field(..., min_length=1, max_length=14)


class FullPlanIn(BaseModel):
    restaurant_id: str
    period: Literal["week", "month"] = "week"
    lunch_days: list[int] = Field(default_factory=list, max_length=7)
    dinner_days: list[int] = Field(default_factory=list, max_length=7)
    lunch_slot: str | None = None
    dinner_slot: str | None = None
    menu: dict[str, str] = Field(default_factory=dict)   # "2-dinner" -> dish id; anything left out gets the partner's rotation


class MealActionIn(BaseModel):
    action: Literal["skip", "unskip", "swap", "slot"]
    item_id: str | None = None
    slot: str | None = None


class RateIn(BaseModel):
    stars: int = Field(..., ge=1, le=5)


@app.get("/api/tiffin")
def tiffin_current(sid: str = Depends(student_id)):
    return tiffin.current(sid)


@app.get("/api/tiffin/impact")
def tiffin_impact(sid: str = Depends(student_id)):
    return tiffin.impact(sid)


@app.get("/api/tiffin/leave/week")
def leave_week(which: str = "this", sid: str = Depends(student_id)):
    return tiffin.leave_week(sid, which)


@app.post("/api/tiffin/leave/options")
def leave_options(body: LeaveOptionsIn, sid: str = Depends(student_id)):
    return tiffin.leave_options(sid, body.which, body.meal_keys, body.budget)


@app.post("/api/tiffin/leave/book")
def leave_book(body: LeaveBookIn, sid: str = Depends(student_id)):
    return tiffin.leave_book(sid, body.which, [s.model_dump() for s in body.selections])


@app.get("/api/tiffin/full/partners")
def full_partners(sid: str = Depends(student_id)):
    return tiffin.full_partners(sid)


@app.post("/api/tiffin/full/quote")
def full_quote(body: FullPlanIn, sid: str = Depends(student_id)):
    return tiffin.full_quote(sid, body.model_dump())


@app.post("/api/tiffin/full/book")
def full_book(body: FullPlanIn, sid: str = Depends(student_id)):
    return tiffin.full_book(sid, body.model_dump())


@app.get("/api/tiffin/meals/{meal_id}/options")
def meal_options(meal_id: int, sid: str = Depends(student_id)):
    return tiffin.swap_options(sid, meal_id)


@app.post("/api/tiffin/meals/{meal_id}")
def change_meal(meal_id: int, body: MealActionIn, sid: str = Depends(student_id)):
    return tiffin.change_meal(sid, meal_id, body.action, body.item_id, body.slot)


@app.post("/api/tiffin/meals/{meal_id}/rate")
def rate_meal(meal_id: int, body: RateIn, sid: str = Depends(student_id)):
    return tiffin.rate_meal(sid, meal_id, body.stars)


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
    coupon_id: int | None = None


@app.get("/api/wallet")
def get_wallet(sid: str = Depends(student_id)):
    return tiffin.wallet(sid)


@app.post("/api/wallet/topup")
def wallet_topup(body: TopupIn, sid: str = Depends(student_id)):
    return tiffin.topup(sid, body.amount)


@app.get("/api/food/search")
def food_search(q: str = Query(..., max_length=60), veg: bool = False, sid: str = Depends(student_id)):
    return orders.search(q, veg)


@app.get("/api/food/nearby")
def food_nearby(sid: str = Depends(student_id)):
    return orders.nearby(sid)


@app.get("/api/food/restaurants/{rid}/menu")
def food_menu(rid: str, sid: str = Depends(student_id)):
    return orders.restaurant_menu(rid)


@app.post("/api/orders/quote")
def quote_order(body: OrderIn, sid: str = Depends(student_id)):
    return orders.quote(sid, body.restaurant_id, [i.model_dump() for i in body.items], body.coupon_id)


@app.get("/api/orders")
def order_history(sid: str = Depends(student_id)):
    return orders.history(sid)


@app.post("/api/orders")
def place_order(body: OrderIn, sid: str = Depends(student_id)):
    return orders.place(sid, body.restaurant_id, [i.model_dump() for i in body.items], body.purpose, body.coupon_id)


# ------------------------------------------------------------------ ops console
@lru_cache(maxsize=1)
def _pilot_report() -> dict:
    return pilot.report()


@app.get("/api/ops/overview")
def ops_overview():
    return ops.overview()


def _iso_day(day: str | None) -> str | None:
    try:
        return date.fromisoformat(day).isoformat() if day else None
    except ValueError:
        raise Invalid("Use a date like 2026-12-22.") from None


@app.get("/api/ops/night-before")
def ops_night_before(day: str | None = None):
    return ops.night_before(_iso_day(day))


@app.get("/api/ops/forecast")
def ops_forecast(which: Literal["this", "next"] = "this"):
    return ops.forecast_week(which)


@app.get("/api/ops/gate-drops")
def ops_gate_drops(day: str | None = None):
    return ops.gate_drops(_iso_day(day))


@app.get("/api/ops/partners")
def ops_partners():
    return ops.partner_quality()


@app.get("/api/ops/economics")
def ops_economics(margin_pct: float = Query(rules.CONTRIBUTION_MARGIN_PCT, gt=0, le=40),
                  order_rs: float = Query(rules.TYPICAL_ORDER_RS, gt=0, le=2000),
                  redemption_pct: float = Query(rules.REWARD_REDEMPTION_PCT, ge=0, le=100),
                  cofund_pct: float = Query(rules.REWARD_COFUND_PCT, ge=0, le=100),
                  baseline_per_week: float = Query(rules.BASELINE_ORDERS_PER_WEEK, ge=0, le=7)):
    return ops.economics(margin_pct, order_rs, redemption_pct, cofund_pct, baseline_per_week)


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


# Instamart and Dineout are where badge rewards are spent. In the simulator both go through their MCP servers like Food does.
# On a real account they show the sample catalog, so the account's rate limit is kept for Food.
def _catalog(server: str, tool: str, q: str) -> tuple[dict, bool]:
    if settings.mcp_mode == "live":
        return swiggy.data_of(simulator.call_tool(server, tool, {"query": q}, "sample")), True
    return swiggy.read(server, tool, {"query": q.lower()}), False


@app.get("/api/instamart/products")
def instamart_products(q: str = Query("", max_length=60), sid: str = Depends(student_id)):
    data, sample = _catalog("instamart", "search_products", q)
    return {"items": data["products"], "sample": sample}


@app.get("/api/dineout/restaurants")
def dineout_restaurants(q: str = Query("", max_length=60), sid: str = Depends(student_id)):
    data, sample = _catalog("dineout", "search_restaurants_dineout", q)
    return {"items": data["restaurants"], "sample": sample}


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

