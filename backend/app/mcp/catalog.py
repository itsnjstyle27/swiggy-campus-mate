"""Restaurants and dishes near the pilot campus, served by the simulated MCP.

Names are invented (no real brands). Prices are menu prices; Swiggy Tiffin takes
10% off, funded by the partner. `partner=True` marks the 10 restaurants that
cook for Tiffin (within 3 km); the rest are ordinary nearby restaurants, some
of which pay for "never tried" placement in Backlog.
"""
from __future__ import annotations

R = [
    # id, name, cuisines, rating, ratings, distance_km, eta, partner, sponsored, veg_only
    ("r101", "Tadka Junction", ["North Indian", "Punjabi"], 4.3, "2.1K+", 1.2, 24, True, False, False),
    ("r102", "Annapoorna Tiffins", ["South Indian"], 4.4, "3.4K+", 0.9, 20, True, False, True),
    ("r103", "Biryani Bros", ["Biryani", "Mughlai"], 4.2, "5K+", 2.1, 32, True, False, False),
    ("r104", "Wok This Way", ["Chinese", "Asian"], 4.0, "1.2K+", 1.7, 28, True, False, False),
    ("r105", "Roll Call", ["Rolls", "Street Food"], 4.1, "980+", 0.6, 18, True, False, False),
    ("r106", "Ghar Ki Thali", ["Thali", "North Indian"], 4.5, "2.7K+", 1.4, 26, True, False, True),
    ("r107", "Bowl Theory", ["Healthy", "Bowls"], 4.2, "740+", 2.4, 30, True, False, False),
    ("r108", "Rajma Chawal Co.", ["North Indian", "Home Style"], 4.3, "1.6K+", 1.1, 22, True, False, True),
    ("r109", "Dosa Plaza Express", ["South Indian", "Snacks"], 3.9, "860+", 2.8, 34, True, False, True),
    ("r110", "Kolkata Kathi House", ["Bengali", "Rolls"], 4.1, "1.1K+", 2.2, 31, True, False, False),
    ("r201", "Pizza Point 99", ["Pizza", "Fast Food"], 4.0, "4K+", 1.9, 29, False, True, False),
    ("r202", "The Paratha Lab", ["North Indian", "Breakfast"], 4.3, "640+", 1.3, 23, False, True, True),
    ("r203", "Momo Mantra", ["Tibetan", "Momos"], 4.2, "2.2K+", 1.0, 21, False, True, False),
    ("r204", "Shake & Fries", ["Beverages", "Fast Food"], 3.8, "520+", 2.6, 33, False, False, False),
    ("r205", "Hyderabadi Handi", ["Biryani"], 4.4, "3.1K+", 3.4, 38, False, False, False),
    ("r206", "Chaat Corner", ["Street Food", "Chaat"], 4.0, "1.4K+", 0.8, 19, False, False, True),
    ("r207", "Burger Adda", ["Burgers", "Fast Food"], 4.1, "2.9K+", 1.5, 25, False, False, False),
    ("r208", "Mithaas Sweets", ["Desserts", "Sweets"], 4.4, "1.9K+", 0.7, 17, False, False, True),
    ("r209", "Chai Tapri", ["Beverages", "Snacks"], 4.3, "2.4K+", 0.4, 14, False, False, True),
    ("r210", "Green Fork", ["Healthy", "Salads"], 4.2, "610+", 1.8, 27, False, False, False),
]

# restaurant id -> list of (item id suffix, name, price, is_veg, category, rating, bestseller, description)
M: dict[str, list[tuple]] = {
    "r101": [
        ("1", "Dal Makhani with Jeera Rice", 145, True, "Rice Combos", 4.4, True, "Slow-cooked black dal, butter, jeera rice"),
        ("2", "Paneer Butter Masala + 2 Butter Roti", 160, True, "Combos", 4.5, True, "Rich tomato gravy, soft paneer"),
        ("3", "Chole Kulche", 125, True, "Street Classics", 4.2, False, "Spiced chickpeas with two kulchas"),
        ("4", "Butter Chicken + 2 Roti", 165, False, "Combos", 4.6, True, "Classic makhani gravy"),
        ("5", "Aloo Paratha (2) with Curd", 115, True, "Parathas", 4.1, False, "Stuffed parathas, curd, pickle"),
        ("6", "Egg Curry + Rice", 135, False, "Rice Combos", 4.0, False, "Two eggs in onion-tomato gravy"),
    ],
    "r102": [
        ("1", "Masala Dosa Combo", 115, True, "Dosa", 4.5, True, "Crisp dosa, sambar, two chutneys"),
        ("2", "Mini Meals (Sambar Rice, Curd Rice, Poriyal)", 140, True, "Meals", 4.4, True, "South Indian mini thali"),
        ("3", "Idli Vada Combo", 110, True, "Tiffin", 4.3, False, "Two idli, one vada, sambar"),
        ("4", "Bisi Bele Bath with Raita", 125, True, "Rice", 4.2, False, "Spiced lentil rice"),
        ("5", "Paneer Dosa", 135, True, "Dosa", 4.3, False, "Dosa with spiced paneer filling"),
    ],
    "r103": [
        ("1", "Chicken Dum Biryani (Half)", 165, False, "Biryani", 4.4, True, "Half plate, raita, salan"),
        ("2", "Veg Dum Biryani", 135, True, "Biryani", 4.0, False, "Basmati, mixed vegetables, raita"),
        ("3", "Egg Biryani", 145, False, "Biryani", 4.2, False, "Two boiled eggs, masala rice"),
        ("4", "Paneer Tikka Biryani", 160, True, "Biryani", 4.3, True, "Smoky paneer tikka over biryani rice"),
        ("5", "Chicken 65 Rice Bowl", 150, False, "Bowls", 4.1, False, "Crispy chicken 65 over jeera rice"),
    ],
    "r104": [
        ("1", "Veg Hakka Noodles + Manchurian", 140, True, "Combos", 4.1, True, "Noodles with veg manchurian gravy"),
        ("2", "Chilli Chicken + Fried Rice", 165, False, "Combos", 4.2, True, "Dry chilli chicken, egg fried rice"),
        ("3", "Schezwan Fried Rice", 120, True, "Rice", 3.9, False, "Spicy schezwan rice"),
        ("4", "Chilli Paneer + Noodles", 155, True, "Combos", 4.2, False, "Chilli paneer, hakka noodles"),
    ],
    "r105": [
        ("1", "Paneer Tikka Roll", 115, True, "Rolls", 4.2, True, "Paneer tikka, onions, mint mayo"),
        ("2", "Double Egg Chicken Roll", 140, False, "Rolls", 4.4, True, "Egg-coated paratha, chicken tikka"),
        ("3", "Aloo Tikki Roll + Fries", 120, True, "Combos", 4.0, False, "Crisp tikki roll with fries"),
        ("4", "Chicken Seekh Roll", 135, False, "Rolls", 4.1, False, "Seekh kebab, onions, chutney"),
    ],
    "r106": [
        ("1", "Mini Thali (Dal, Sabzi, 3 Roti, Rice)", 130, True, "Thali", 4.5, True, "Seasonal sabzi, dal tadka, salad"),
        ("2", "Rajma Chawal Thali", 135, True, "Thali", 4.4, True, "Rajma, jeera rice, salad, papad"),
        ("3", "Paneer Thali", 160, True, "Thali", 4.6, True, "Kadai paneer, dal, roti, rice, sweet"),
        ("4", "Kadhi Pakora Chawal", 120, True, "Rice Combos", 4.0, False, "Punjabi kadhi with pakoras"),
    ],
    "r107": [
        ("1", "Grilled Chicken Protein Bowl", 165, False, "Bowls", 4.3, True, "Brown rice, grilled chicken, veggies"),
        ("2", "Paneer Quinoa Bowl", 160, True, "Bowls", 4.1, False, "Quinoa, paneer tikka, greens"),
        ("3", "Chole Rice Bowl", 125, True, "Bowls", 4.0, False, "Chole, jeera rice, salad"),
        ("4", "Egg Bhurji Bowl", 130, False, "Bowls", 4.0, False, "Masala bhurji, rice, salad"),
    ],
    "r108": [
        ("1", "Rajma Chawal (Large)", 125, True, "Home Style", 4.5, True, "Kashmiri rajma, steamed rice"),
        ("2", "Chole Chawal", 120, True, "Home Style", 4.3, True, "Amritsari chole, rice"),
        ("3", "Dal Tadka + Jeera Rice", 115, True, "Home Style", 4.2, False, "Yellow dal, jeera rice"),
        ("4", "Aloo Gobhi + 3 Roti", 120, True, "Home Style", 4.0, False, "Dry aloo gobhi, roti"),
    ],
    "r109": [
        ("1", "Mysore Masala Dosa", 125, True, "Dosa", 4.0, True, "Red chutney spread, potato masala"),
        ("2", "Cheese Uttapam", 130, True, "Uttapam", 3.9, False, "Onion tomato uttapam, cheese"),
        ("3", "Rava Dosa Combo", 120, True, "Dosa", 3.8, False, "Crisp rava dosa, sambar"),
    ],
    "r110": [
        ("1", "Kolkata Chicken Kathi Roll", 140, False, "Rolls", 4.3, True, "Egg paratha, chicken kathi"),
        ("2", "Mutton Kosha + Rice", 165, False, "Bengali", 4.4, False, "Slow-cooked mutton, rice"),
        ("3", "Veg Kathi Roll", 115, True, "Rolls", 3.9, False, "Paneer and veggie roll"),
        ("4", "Fish Curry Rice", 160, False, "Bengali", 4.2, False, "Rohu in mustard gravy, rice"),
    ],
    "r201": [
        ("1", "Margherita Pizza (Medium)", 169, True, "Pizza", 4.0, True, "Classic cheese pizza"),
        ("2", "Paneer Tikka Pizza (Medium)", 199, True, "Pizza", 4.1, False, "Paneer tikka, onion, capsicum"),
    ],
    "r202": [
        ("1", "Paneer Paratha Combo", 159, True, "Parathas", 4.4, True, "Two parathas, curd, pickle"),
        ("2", "Gobhi Paratha Combo", 149, True, "Parathas", 4.2, False, "Two parathas, curd"),
    ],
    "r203": [
        ("1", "Chicken Steamed Momos (10)", 159, False, "Momos", 4.3, True, "With red chutney"),
        ("2", "Veg Fried Momos (10)", 149, True, "Momos", 4.1, False, "Crispy fried momos"),
    ],
    "r204": [("1", "Cold Coffee + Fries", 179, True, "Combos", 3.8, False, "Thick shake with fries")],
    "r205": [("1", "Hyderabadi Chicken Biryani", 249, False, "Biryani", 4.5, True, "Full plate, mirchi salan")],
    "r206": [("1", "Pav Bhaji", 149, True, "Street Food", 4.1, True, "Butter pav, bhaji")],
    "r207": [
        ("1", "Crunchy Veg Cheeseburger", 139, True, "Burgers", 4.2, True, "Veg patty, cheese, lettuce, onion"),
        ("2", "Grilled Chicken Burger", 169, False, "Burgers", 4.3, True, "Grilled chicken patty, cheese, house sauce"),
    ],
    "r208": [
        ("1", "Gulab Jamun (6)", 99, True, "Desserts", 4.6, True, "Warm, in saffron syrup, with pistachio"),
        ("2", "Gulab Jamun Family Box (12)", 179, True, "Desserts", 4.4, False, "Enough for the whole wing"),
    ],
    "r209": [
        ("1", "Samosa (3) + Cutting Chai", 89, True, "Snacks", 4.5, True, "Crisp samosas, kulhad chai, mint chutney"),
        ("2", "Cold Coffee + Fries", 159, True, "Beverages", 4.1, False, "Thick cold coffee, salted fries"),
    ],
    "r210": [
        ("1", "Paneer Garden Salad", 159, True, "Salads", 4.2, True, "Paneer, corn, cucumber, cherry tomato"),
        ("2", "Grilled Chicken Rice Bowl", 189, False, "Bowls", 4.3, False, "Brown rice, grilled chicken, greens"),
    ],
}

RESTAURANTS = [
    {
        "id": r[0], "name": r[1], "cuisines": r[2], "avgRating": r[3], "totalRatings": r[4],
        "distanceKm": r[5], "deliveryTimeMinutes": r[6], "partner": r[7], "sponsored": r[8], "veg": r[9],
        "costForTwo": f"₹{round(2 * sum(i[2] for i in M[r[0]]) / len(M[r[0]]) / 50) * 50} for two", "areaName": "Campus Road", "availabilityStatus": "OPEN",
    }
    for r in R
]
RESTAURANT_BY_ID = {r["id"]: r for r in RESTAURANTS}
PARTNER_IDS = [r["id"] for r in RESTAURANTS if r["partner"]]
SPONSORED_IDS = [r["id"] for r in RESTAURANTS if r["sponsored"]]

ITEMS = []
for rid, items in M.items():
    rest = RESTAURANT_BY_ID[rid]
    for suffix, name, price, veg, cat, rating, best, desc in items:
        ITEMS.append({
            "id": f"{rid}-{suffix}", "menu_item_id": f"{rid}-{suffix}", "name": name, "price": price,
            "isVeg": veg, "category": cat, "rating": rating, "isBestseller": best, "description": desc,
            "inStock": 1, "restaurantId": rid, "restaurant_id": rid, "restaurantName": rest["name"],
            "restaurant_name": rest["name"], "restaurantRating": rest["avgRating"],
            "restaurantAreaName": rest["areaName"], "deliveryTimeMinutes": rest["deliveryTimeMinutes"],
        })
ITEM_BY_ID = {i["id"]: i for i in ITEMS}

DINEOUT = [
    {"id": "d1", "name": "The Courtyard Cafe", "cuisines": ["Cafe", "Continental"], "offer": "Flat 20% off the bill",
     "costForTwo": 600, "distanceKm": 2.3, "avgRating": 4.4, "cash_ok": True},
    {"id": "d2", "name": "Barbeque Terrace", "cuisines": ["BBQ", "North Indian"], "offer": "15% off pre-booked tables",
     "costForTwo": 1100, "distanceKm": 3.1, "avgRating": 4.3, "cash_ok": True},
    {"id": "d3", "name": "Udupi Garden", "cuisines": ["South Indian"], "offer": "Student deal: 2 thalis for ₹299",
     "costForTwo": 350, "distanceKm": 1.6, "avgRating": 4.2, "cash_ok": True},
    {"id": "d4", "name": "Momo Street Social", "cuisines": ["Tibetan", "Chinese"], "offer": "1+1 on momo platters, Mon to Thu",
     "costForTwo": 450, "distanceKm": 1.2, "avgRating": 4.1, "cash_ok": True},
    {"id": "d5", "name": "Third Wave Corner", "cuisines": ["Cafe", "Desserts"], "offer": "10% off + free cookie for students",
     "costForTwo": 500, "distanceKm": 0.9, "avgRating": 4.5, "cash_ok": True},
    {"id": "d6", "name": "Punjab Da Dhaba", "cuisines": ["North Indian"], "offer": "Group of 4+: 25% off",
     "costForTwo": 700, "distanceKm": 2.8, "avgRating": 4.0, "cash_ok": False},
]

INSTAMART = [
    {"id": "i1", "name": "Masala Instant Noodles", "unit": "Pack of 4", "price": 64, "category": "Late-night"},
    {"id": "i2", "name": "Iced Mocha Can", "unit": "200 ml", "price": 40, "category": "Drinks"},
    {"id": "i3", "name": "Multigrain Chips", "unit": "54 g", "price": 30, "category": "Late-night"},
    {"id": "i4", "name": "Chocolate Malt Drink", "unit": "500 g", "price": 245, "category": "Breakfast"},
    {"id": "i5", "name": "Instant Poha Cup", "unit": "80 g", "price": 45, "category": "Breakfast"},
    {"id": "i6", "name": "Energy Drink", "unit": "250 ml", "price": 125, "category": "Exam week"},
    {"id": "i7", "name": "Ruled Notebook", "unit": "172 pages", "price": 60, "category": "Exam week"},
    {"id": "i8", "name": "Bananas", "unit": "6 pcs", "price": 48, "category": "Fresh"},
    {"id": "i9", "name": "Greek Yoghurt", "unit": "100 g", "price": 55, "category": "Fresh"},
    {"id": "i10", "name": "Choco-fill Cookies", "unit": "75 g", "price": 40, "category": "Late-night"},
    {"id": "i11", "name": "Cafe Latte Can", "unit": "180 ml", "price": 70, "category": "Drinks"},
    {"id": "i12", "name": "Detergent Sachets", "unit": "Pack of 10", "price": 50, "category": "Hostel room"},
]
