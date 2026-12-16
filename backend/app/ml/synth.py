"""Synthetic campus data for the prototype.

We do not have the campus survey yet (the research plan collects it), so the
model is trained on data generated from an explicit, documented process. The
point is to ship the full pipeline - features, group split, calibration,
monitoring - so that swapping in the real survey and order screenshots is a
data change, not a code change. Everything produced here is labelled
"simulated" wherever it is shown.
"""
from __future__ import annotations

import numpy as np

from .dishes import COMMON_DISLIKES

# A hostel's weekly mess menu: day -> meal -> dishes. Mess menus repeat weekly,
# which is the predictable trigger the product is built on.
BASE_MENU: list[dict[str, list[str]]] = [
    {"breakfast": ["Aloo Paratha", "Curd", "Tea"], "lunch": ["Lauki Chana Dal", "Jeera Rice", "Roti", "Salad"],
     "snacks": ["Samosa", "Tea"], "dinner": ["Rajma Masala", "Rice", "Roti", "Kheer"]},
    {"breakfast": ["Poha", "Jalebi", "Tea"], "lunch": ["Kadhi Pakora", "Rice", "Aloo Bhujia", "Roti"],
     "snacks": ["Bread Pakora", "Tea"], "dinner": ["Mix Veg", "Dal Fry", "Roti", "Rice"]},
    {"breakfast": ["Idli Sambar", "Coconut Chutney", "Tea"], "lunch": ["Chole", "Bhature", "Rice", "Salad"],
     "snacks": ["Maggi", "Tea"], "dinner": ["Karela Fry", "Arhar Dal", "Roti", "Rice"]},
    {"breakfast": ["Upma", "Banana", "Tea"], "lunch": ["Tinda Masala", "Moong Dal", "Rice", "Roti"],
     "snacks": ["Pav Bhaji", "Tea"], "dinner": ["Egg Curry / Paneer Bhurji", "Rice", "Roti", "Gulab Jamun"]},
    {"breakfast": ["Puri Sabzi", "Tea"], "lunch": ["Rajma Chawal", "Roti", "Salad", "Papad"],
     "snacks": ["Veg Sandwich", "Coffee"], "dinner": ["Soya Chunk Curry", "Dal Tadka", "Rice", "Roti"]},
    {"breakfast": ["Chole Kulche", "Tea"], "lunch": ["Baingan Bharta", "Dal Makhani", "Roti", "Rice"],
     "snacks": ["Pakora", "Tea"], "dinner": ["Veg Biryani", "Raita", "Salan"]},
    {"breakfast": ["Masala Dosa", "Sambar", "Coffee"], "lunch": ["Khichdi", "Kadhi", "Papad", "Pickle"],
     "snacks": ["Bhel Puri", "Tea"], "dinner": ["Shahi Paneer / Chicken Curry", "Roti", "Rice", "Ice Cream"]},
]

STAPLES = {"roti", "rice", "jeera rice", "salad", "papad", "pickle", "tea", "coffee", "curd", "raita", "chapati",
           "banana", "coconut chutney", "sambar", "salan"}

# Latent dish quality on a 1-5 scale, as a hostel would rate it. Unknown dishes get 3.3.
DISH_QUALITY = {
    "lauki chana dal": 2.1, "kadhi pakora": 2.9, "karela fry": 1.8, "tinda masala": 2.0, "soya chunk curry": 2.4,
    "baingan bharta": 2.6, "khichdi": 2.3, "kadhi": 2.5, "mix veg": 2.8, "dal fry": 3.0, "arhar dal": 3.0,
    "moong dal": 2.9, "dal tadka": 3.1, "dal makhani": 3.6, "rajma masala": 3.9, "rajma chawal": 4.0,
    "chole": 3.9, "bhature": 4.1, "aloo bhujia": 3.3, "veg biryani": 3.5, "egg curry / paneer bhurji": 3.8,
    "shahi paneer / chicken curry": 4.2, "kheer": 3.9, "gulab jamun": 4.2, "ice cream": 4.3,
    "aloo paratha": 4.0, "poha": 3.4, "jalebi": 3.9, "idli sambar": 3.5, "upma": 2.6, "puri sabzi": 3.7,
    "chole kulche": 3.9, "masala dosa": 3.9, "samosa": 4.0, "bread pakora": 3.4, "maggi": 4.2, "pav bhaji": 4.0,
    "veg sandwich": 3.3, "pakora": 3.6, "bhel puri": 3.6,
}

# How often each dish is disliked across students (drives synthetic dislikes).
DISLIKE_RATE = {"lauki": 0.46, "karela": 0.58, "tinda": 0.41, "turai": 0.35, "baingan": 0.28, "arbi": 0.3,
                "kaddu": 0.33, "soya": 0.24, "cabbage": 0.18, "khichdi": 0.27, "kadhi": 0.22, "upma": 0.2}

CUISINES = ["North Indian", "South Indian", "Biryani", "Chinese", "Rolls", "Healthy", "Thali", "Bengali"]


def hostel_menu(hostel_idx: int, week_idx: int) -> list[dict[str, list[str]]]:
    """Hostels share the base rotation with a small, deterministic shuffle so they differ."""
    rot = (hostel_idx + week_idx) % 2
    menu = [dict(day) for day in BASE_MENU]
    if rot:
        menu[1]["dinner"], menu[4]["dinner"] = menu[4]["dinner"], menu[1]["dinner"]
    if hostel_idx % 2 == 1:
        menu[2]["lunch"], menu[5]["lunch"] = menu[5]["lunch"], menu[2]["lunch"]
    return menu


def sample_students(rng: np.random.Generator, n: int) -> list[dict]:
    out = []
    for _ in range(n):
        dislikes = [d for d in COMMON_DISLIKES if rng.random() < DISLIKE_RATE.get(d, 0.15)]
        cuisines = list(rng.choice(CUISINES, size=int(rng.integers(2, 4)), replace=False))
        out.append({
            "dislikes": dislikes,
            "cuisines": cuisines,
            "veg": bool(rng.random() < 0.45),
            "skip_propensity": float(np.clip(rng.beta(2, 10), 0.02, 0.6)),
            "orders_last_month": int(rng.choice([0, 1, 2, 2, 3, 3, 4, 6], p=[.1, .15, .2, .15, .15, .1, .1, .05])),
        })
    return out


def dish_ratings(rng: np.random.Generator) -> dict[str, tuple[int, float]]:
    """(n, mean) per dish, as collected by the in-app weekly rating."""
    out = {}
    for dish, q in DISH_QUALITY.items():
        n = int(rng.integers(8, 140))
        mean = float(np.clip(q + rng.normal(0, 0.6 / np.sqrt(max(n, 1)) * 3), 1, 5))
        out[dish] = (n, round(mean, 2))
    return out
