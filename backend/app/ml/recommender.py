"""Pick replacement dishes for flagged meals.

Candidates come from Swiggy Food MCP (search_menu), then pass hard rules from
the business model and are ranked by a transparent score:

  hard rules  partner pool (within 3 km, open, in stock), veg preference,
              no disliked ingredient, price after the 10% partner discount
              within ₹99-149 and within the student's own budget
  score       0.40 dish rating + 0.20 restaurant rating + 0.20 cuisine match
              + 0.10 value (cheaper within band) + 0.10 bestseller
              - 0.05 per km beyond 1.5 km
  assignment  one restaurant per meal and a different restaurant every meal
              of the week (greedy, most-likely-skipped meal picks first)
"""
from __future__ import annotations

from dataclasses import dataclass

from ..domain import rules
from .dishes import disliked_in, is_non_veg

CUISINE_QUERIES = {
    "North Indian": ["thali", "dal", "paneer", "rajma", "chole"],
    "South Indian": ["dosa", "meals", "idli"],
    "Biryani": ["biryani"],
    "Chinese": ["noodles", "fried rice"],
    "Rolls": ["roll"],
    "Healthy": ["bowl"],
    "Thali": ["thali"],
    "Bengali": ["kathi", "fish curry"],
}
DEFAULT_QUERIES = ["thali", "rajma", "biryani", "dosa", "roll", "bowl", "noodles", "paneer"]


def queries_for(cuisines: list[str], meal: str) -> list[str]:
    qs: list[str] = []
    for c in cuisines:
        qs += CUISINE_QUERIES.get(c, [])
    qs += DEFAULT_QUERIES
    seen, out = set(), []
    for q in qs:
        if q not in seen:
            seen.add(q)
            out.append(q)
    return out[:8]


@dataclass
class Candidate:
    item_id: str
    name: str
    restaurant_id: str
    restaurant_name: str
    menu_price: float
    price_after_partner: float
    price_rs: float
    is_veg: bool
    rating: float
    restaurant_rating: float
    distance_km: float
    eta_min: int
    bestseller: bool
    score: float
    why: list[str]

    def as_dict(self) -> dict:
        return self.__dict__.copy()


def price_for(menu_price: float, badge_pct: int) -> tuple[float, float]:
    after_partner = round(menu_price * (1 - rules.PARTNER_DISCOUNT_PCT / 100))
    final = round(after_partner * (1 - badge_pct / 100))
    return after_partner, final


def eligible(item: dict, rest: dict, *, veg: bool, dislikes: list[str], budget_max: int) -> tuple[bool, str]:
    if rest is None or rest.get("availabilityStatus", "OPEN") != "OPEN":
        return False, "closed"
    if float(rest.get("distanceKm", 99)) > rules.PARTNER_RADIUS_KM:
        return False, "too far"
    if not item.get("inStock", 1):
        return False, "out of stock"
    if veg and (not item.get("isVeg") or is_non_veg(item["name"])):
        return False, "not veg"
    if disliked_in(item["name"] + " " + item.get("description", ""), dislikes):
        return False, "has a disliked ingredient"
    after_partner, _ = price_for(float(item["price"]), 0)
    if not (rules.MESS_SHIELD_PRICE_MIN_RS <= after_partner <= rules.MESS_SHIELD_PRICE_MAX_RS):
        return False, "outside ₹99-149"
    if after_partner > budget_max:
        return False, "over your budget"
    return True, ""


def score(item: dict, rest: dict, cuisines: list[str], badge_pct: int) -> Candidate:
    after_partner, final = price_for(float(item["price"]), badge_pct)
    rating = float(item.get("rating") or rest.get("avgRating") or 4.0)
    rrating = float(rest.get("avgRating") or 4.0)
    cuisine_match = 1.0 if set(rest.get("cuisines", [])) & set(cuisines) else 0.0
    value = 1 - (after_partner - rules.MESS_SHIELD_PRICE_MIN_RS) / (rules.MESS_SHIELD_PRICE_MAX_RS - rules.MESS_SHIELD_PRICE_MIN_RS)
    dist = float(rest.get("distanceKm", 2.0))
    s = (0.40 * (rating - 3) / 2 + 0.20 * (rrating - 3) / 2 + 0.20 * cuisine_match + 0.10 * value
         + 0.10 * (1.0 if item.get("isBestseller") else 0.0) - 0.05 * max(0.0, dist - 1.5))
    why = []
    if item.get("isBestseller"):
        why.append("Bestseller")
    if cuisine_match:
        why.append("Matches your cuisines")
    why.append(f"{rating:.1f}★ dish")
    return Candidate(item["menu_item_id"], item["name"], item["restaurant_id"], item["restaurant_name"],
                     float(item["price"]), after_partner, final, bool(item.get("isVeg")), rating, rrating, dist,
                     int(rest.get("deliveryTimeMinutes", 30)), bool(item.get("isBestseller")), round(s, 4), why)


def assign(meals: list[dict], candidates: list[Candidate], k_alternatives: int = 3) -> list[dict]:
    """meals: [{key, p_skip}] in any order. Returns picks with alternatives, distinct restaurants."""
    used: set[str] = set()
    ranked = sorted(candidates, key=lambda c: -c.score)
    out = {}
    for m in sorted(meals, key=lambda m: -m["p_skip"]):
        best_per_rest: dict[str, Candidate] = {}
        for c in ranked:
            if c.restaurant_id not in best_per_rest:
                best_per_rest[c.restaurant_id] = c
        # One restaurant per meal, all week: never repeat. An exhausted pool yields no pick, and the UI says so.
        options = [c for c in best_per_rest.values() if c.restaurant_id not in used]
        options.sort(key=lambda c: -c.score)
        pick = options[0] if options else None
        if pick:
            used.add(pick.restaurant_id)
        out[m["key"]] = {"pick": pick.as_dict() if pick else None,
                         "alternatives": [c.as_dict() for c in options[1:1 + k_alternatives]]}
    return [{"key": m["key"], **out[m["key"]]} for m in meals]
