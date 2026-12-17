"""Pick Tiffin dishes for a student.

Candidates come from Swiggy Food MCP (search_menu), pass hard rules, then are
ranked by a transparent score:

  hard rules  in stock, veg preference, no disliked ingredient, price after the
              10% partner discount within ₹99-149 and within the student's budget
              (the partner pool and the 3 km limit are checked by the Tiffin service)
  score       0.40 dish rating + 0.20 restaurant rating + 0.20 cuisine match
              + 0.10 value (cheaper within the band) + 0.10 bestseller
              - 0.05 per km beyond 1.5 km
  assignment  a different restaurant for every meal while there are enough of
              them; the meal most likely to be skipped picks first
"""
from __future__ import annotations

from collections import Counter
from dataclasses import asdict, dataclass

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
MAX_QUERIES = 10


def cuisine_queries(cuisines: list[str]) -> list[str]:
    return list(dict.fromkeys(q for c in cuisines for q in CUISINE_QUERIES.get(c, [])))


def queries_for(cuisines: list[str]) -> list[str]:
    """The student's cuisines first, then broad searches."""
    return list(dict.fromkeys(cuisine_queries(cuisines) + DEFAULT_QUERIES))[:MAX_QUERIES]


@dataclass
class Candidate:
    item_id: str
    name: str
    restaurant_id: str
    restaurant_name: str
    menu_price: float
    price_rs: float
    is_veg: bool
    rating: float
    distance_km: float | None
    bestseller: bool
    score: float
    why: list[str]

    def as_dict(self) -> dict:
        return asdict(self)


def price_for(menu_price: float, badge_pct: int) -> tuple[int, int]:
    """(after the 10% partner discount, after the League badge on top)."""
    after_partner = round(menu_price * (1 - rules.PARTNER_DISCOUNT_PCT / 100))
    return after_partner, round(after_partner * (1 - badge_pct / 100))


def in_band(menu_price: float) -> bool:
    return rules.TIFFIN_PRICE_MIN_RS <= price_for(menu_price, 0)[0] <= rules.TIFFIN_PRICE_MAX_RS


def eligible(dish: dict, *, veg: bool, dislikes: list[str], budget_max: int) -> tuple[bool, str]:
    if not dish.get("inStock", 1):
        return False, "out of stock"
    if veg and (not dish.get("isVeg") or is_non_veg(dish["name"])):
        return False, "not veg"
    if disliked_in(dish["name"] + " " + dish.get("description", ""), dislikes):
        return False, "has something you don't eat"
    if not in_band(float(dish["price"])):
        return False, f"outside ₹{rules.TIFFIN_PRICE_MIN_RS}-{rules.TIFFIN_PRICE_MAX_RS}"
    if price_for(float(dish["price"]), 0)[0] > budget_max:
        return False, "over your budget"
    return True, ""


def score(dish: dict, badge_pct: int) -> Candidate:
    after_partner, final = price_for(float(dish["price"]), badge_pct)
    rrating = float(dish.get("restaurantRating") or 4.0)
    rating = float(dish.get("rating") or rrating)
    match = bool(dish.get("matches_cuisine"))
    best = bool(dish.get("isBestseller"))
    dist = dish.get("distanceKm")
    value = 1 - (after_partner - rules.TIFFIN_PRICE_MIN_RS) / (rules.TIFFIN_PRICE_MAX_RS - rules.TIFFIN_PRICE_MIN_RS)
    s = (0.40 * (rating - 3) / 2 + 0.20 * (rrating - 3) / 2 + 0.20 * match + 0.10 * value + 0.10 * best
         - 0.05 * max(0.0, (2.0 if dist is None else float(dist)) - 1.5))
    why = [w for w, on in (("Bestseller", best), ("Matches your cuisines", match)) if on] + [f"Rated {rating:.1f}"]
    return Candidate(dish["id"], dish["name"], dish["restaurantId"], dish["restaurantName"], float(dish["price"]), final,
                     bool(dish.get("isVeg")), rating, dist, best, round(s, 4), why)


def assign(meals: list[dict], candidates: list[Candidate], alternatives: int = 4) -> list[dict]:
    """meals: [{key, p_skip}] in any order. Each gets a pick and alternatives from different restaurants."""
    by_rest: dict[str, list[Candidate]] = {}
    for c in sorted(candidates, key=lambda c: -c.score):
        by_rest.setdefault(c.restaurant_id, []).append(c)
    rest_uses: Counter[str] = Counter()
    dish_uses: Counter[str] = Counter()
    out = {}
    for m in sorted(meals, key=lambda m: -m["p_skip"]):
        # Each restaurant's freshest, best dish. Restaurants already picked go to the back of the list.
        best = [min(cs, key=lambda c: (dish_uses[c.item_id], -c.score)) for cs in by_rest.values()]
        best.sort(key=lambda c: (rest_uses[c.restaurant_id], -c.score))
        if best:
            rest_uses[best[0].restaurant_id] += 1
            dish_uses[best[0].item_id] += 1
        out[m["key"]] = {"pick": best[0].as_dict() if best else None, "alternatives": [c.as_dict() for c in best[1:1 + alternatives]]}
    return [{"key": m["key"], **out[m["key"]]} for m in meals]
