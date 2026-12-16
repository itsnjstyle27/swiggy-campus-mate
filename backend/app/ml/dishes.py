"""Dish vocabulary: maps Hindi/English dish names to ingredients, so a student's
"no lauki" also catches "ghiya chana dal" and "bottle gourd sabzi".
"""
from __future__ import annotations

import re

# canonical ingredient -> spellings seen on mess menus
INGREDIENTS: dict[str, tuple[str, ...]] = {
    "lauki": ("lauki", "ghiya", "bottle gourd", "doodhi", "dudhi"),
    "karela": ("karela", "bitter gourd", "bitter melon"),
    "tinda": ("tinda", "round gourd"),
    "turai": ("turai", "tori", "ridge gourd", "torai"),
    "baingan": ("baingan", "brinjal", "eggplant", "bharta", "vangi"),
    "arbi": ("arbi", "colocasia", "taro"),
    "kaddu": ("kaddu", "pumpkin", "sitaphal"),
    "parwal": ("parwal", "pointed gourd"),
    "soya": ("soya", "soyabean", "nutrella", "chunks"),
    "cabbage": ("cabbage", "patta gobhi", "bandh gobhi"),
    "beetroot": ("beetroot", "chukandar"),
    "methi": ("methi", "fenugreek"),
    "mushroom": ("mushroom",),
    "paneer": ("paneer", "cottage cheese"),
    "egg": ("egg", "anda", "omelette", "omelet", "bhurji"),
    "chicken": ("chicken", "murgh"),
    "mutton": ("mutton", "gosht", "keema"),
    "fish": ("fish", "machli", "prawn"),
    "rajma": ("rajma", "kidney bean"),
    "chole": ("chole", "chana masala", "chhole", "kabuli"),
    "dal": ("dal", "daal", "dhal"),
    "aloo": ("aloo", "potato"),
    "bhindi": ("bhindi", "okra", "ladyfinger"),
    "khichdi": ("khichdi", "khichri"),
    "kadhi": ("kadhi", "kadi"),
    "sambar": ("sambar", "sambhar"),
    "rasam": ("rasam",),
    "upma": ("upma",),
    "poha": ("poha",),
}

NON_VEG = {"egg", "chicken", "mutton", "fish"}

# Commonly disliked mess dishes, used as suggestions in onboarding.
COMMON_DISLIKES = ["lauki", "karela", "tinda", "turai", "baingan", "arbi", "kaddu", "soya", "cabbage", "khichdi", "kadhi", "upma"]

_patterns = {k: re.compile(r"\b(" + "|".join(re.escape(s) for s in v) + r")\b", re.I) for k, v in INGREDIENTS.items()}


def normalize(name: str) -> str:
    return re.sub(r"\s+", " ", name.strip().lower())


def ingredients_of(name: str) -> set[str]:
    return {k for k, p in _patterns.items() if p.search(name)}


def disliked_in(name: str, dislikes: list[str]) -> list[str]:
    ing = ingredients_of(name)
    out = [d for d in dislikes if d in ing]
    # free-text dislikes the lexicon does not know: plain substring match
    low = normalize(name)
    out += [d for d in dislikes if d not in INGREDIENTS and d and d.lower() in low]
    return sorted(set(out))


def is_non_veg(name: str) -> bool:
    return bool(ingredients_of(name) & NON_VEG)
