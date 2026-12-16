# Swiggy Campus Mate

**Mess Shield + Swiggy Attendance**: a working prototype of two features for hostel students, built inside a Swiggy-style app and wired to Swiggy's MCP servers.

- **Mess Shield** reads the hostel's weekly mess menu, predicts which 2–3 meals each student will probably skip, and offers ₹99–149 replacements from partner restaurants within 3 km. They're delivered in batched drops at the hostel gate (1 pm, 8 pm, 10 pm).
- **Swiggy Attendance** turns ordering into a weekly habit. Two ₹149+ orders a week mark you present, a streak earns Bronze, Silver and Gold badges, and Proxy and Backlog save a missed week.
- **Ops console** for the Swiggy team: a demand forecast for partner kitchens, a gate-drop rider plan, partner quality, pilot results, unit economics, the menu model card and the MCP connection.

> **Prototype.** Students, orders, payments and the pilot are simulated; nothing is ordered or charged, even with a real Swiggy account connected. Not affiliated with or approved by Swiggy.

<p align="center">
  <img src="docs/screenshots/10-desktop-demo.jpg" alt="The student app in a phone frame next to the demo controls" width="900">
</p>

## Contents

- [Screenshots](#screenshots)
- [How the features work](#how-the-features-work)
- [How it uses Swiggy MCP](#how-it-uses-swiggy-mcp)
- [Run it](#run-it)
- [Demo walkthrough](#demo-walkthrough)
- [Configuration](#configuration)
- [Architecture](#architecture)
- [Models and analysis](#models-and-analysis)
- [Tests](#tests)
- [Project structure](#project-structure)
- [Judgement calls and limits](#judgement-calls-and-limits)

## Screenshots

### Student app

The app keeps Swiggy's own tabs (**Swiggy, Food, Instamart, Dineout**) and adds one new tab, **Campus**. The features are also promoted inside Swiggy's existing surfaces, so students meet them where they already order.

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/screenshots/01-home.jpg" alt="Home" width="250"><br><b>Home</b><br><sub>A Campus tile and a row of banners: streak, Mess Shield, next badge.</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/02-food.jpg" alt="Food" width="250"><br><b>Food</b><br><sub>Streak nudge on top, "Counts for streak" on ₹149+ dishes, a cart bar that says if the order counts.</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/03-campus.jpg" alt="Campus" width="250"><br><b>Campus</b><br><sub>The new tab: this week's attendance, badge progress, Mess Shield, wallet.</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/04-mess-shield.jpg" alt="Mess Shield week" width="250"><br><b>Mess Shield</b><br><sub>The mess menu, scored per student. Meals you'd likely skip are flagged.</sub></td>
    <td align="center"><img src="docs/screenshots/05-mess-shield-picks.jpg" alt="Mess Shield replacements" width="250"><br><b>Replacements</b><br><sub>₹99–149 picks from partners within 3 km, with the reason for each. Charged at the cut-off.</sub></td>
    <td align="center"><img src="docs/screenshots/06-attendance.jpg" alt="Attendance" width="250"><br><b>Attendance</b><br><sub>Streak, badge, this week's orders, and Proxy (borrow one order from your partner).</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/07-backlog.jpg" alt="Backlog" width="250"><br><b>Backlog</b><br><sub>Missed a week? Save it within 7 days with a new restaurant (paid placements first) or a friend.</sub></td>
    <td align="center"><img src="docs/screenshots/08-instamart.jpg" alt="Instamart" width="250"><br><b>Instamart</b><br><sub>Unchanged, plus the Bronze badge's ₹50 coupon where it's spent.</sub></td>
    <td align="center"><img src="docs/screenshots/09-dineout.jpg" alt="Dineout" width="250"><br><b>Dineout</b><br><sub>Unchanged, plus Silver and Gold Dineout cash and where it's accepted.</sub></td>
  </tr>
</table>

### Ops console

| | |
|---|---|
| ![Overview](docs/screenshots/11-ops-overview.jpg) **Overview**: enrolment, meals, GMV, busiest slot, gate drops, partner quality and the pilot scorecard. | ![Demand forecast](docs/screenshots/12-ops-forecast.jpg) **Demand forecast**: expected orders by hostel and slot with 80% ranges, and a prep sheet for each partner kitchen. |
| ![Gate drops](docs/screenshots/13-ops-drops.jpg) **Gate drops**: riders needed per drop and orders per drop against the target of 15. | ![Pilot results](docs/screenshots/14-ops-pilot.jpg) **Pilot results**: difference-in-differences with bootstrap intervals, a pre-trend check and the week-4 stop rule. |
| ![Economics](docs/screenshots/15-ops-economics.jpg) **Economics**: contribution per student and reward cost per extra order, with adjustable assumptions. | ![Menu model](docs/screenshots/16-ops-model.jpg) **Menu model**: the skip model's card: data, metrics, calibration and the baselines it beats. |

![Swiggy MCP](docs/screenshots/17-ops-mcp.jpg)
**Swiggy MCP**: connection and sign-in, the tools each server offers, the delivery address, whether calls are paused, and a log of every tool call (logged without location).

## How the features work

### Mess Shield

1. **Menu in.** One student per hostel adds the week's mess menu: upload a photo (read by Claude), copy last week's, or type it. Everyone in the hostel shares it and can correct it; every edit is kept.
2. **Skip prediction.** A model scores each lunch and dinner for each student: their dislikes, veg preference and cuisines, and how the hostel rates those dishes. Meals over the threshold are flagged, up to 3 a week.
3. **Replacements.** For each flagged meal, Swiggy MCP finds dishes that pass hard rules: veg if the student is veg, no disliked ingredient, a partner within 3 km that's open and in stock, and ₹99–149 after the partners' 10% discount. A transparent score ranks them; one restaurant per meal, never repeated in a week.
4. **Booking.** Each pick is put in a Swiggy cart to confirm it's in stock at that price, then the cart is emptied. Nothing is charged until the cut-off (lunch: 9 pm the night before; dinner: 2 pm the same day). Skip, swap or change the slot before then and you pay nothing.
5. **Delivery and rating.** Meals arrive in batched gate drops. A delivered meal counts as one Attendance order, and its rating feeds partner quality.

### Swiggy Attendance

| Rule | Value |
|---|---|
| Weekly target | 2 orders a week (Sunday midnight close). An order counts if its **item total** is ₹149+; a delivered Mess Shield meal counts as one. |
| Proxy | Once a week, borrow one order from your streak partner. It comes off their week. Partners are locked for 28 days. |
| Backlog | Save a missed week within 7 days: order ₹149+ from a restaurant you've never tried, or bring a friend who verifies a college email and orders. 2 per streak, 3 at Gold. |
| Missing a week | Unsaved, you drop one badge level instead of losing everything: Gold → Silver, Silver → Bronze. Bronze or below resets to 0. |

| Badge | Streak | While held | One-time bonus |
|---|---|---|---|
| Bronze | 4 weeks | 5% off Mess Shield | ₹50 Instamart coupon |
| Silver | 8 weeks | 10% off Mess Shield | ₹100 Dineout cash |
| Gold | 12 weeks | 15% off Mess Shield | ₹150 Dineout cash |

The streak is never stored as a counter. It's recomputed from facts (orders, delivered meals, proxies, backlogs) by one pure function, so it can't drift.

### Where the features show up

| Swiggy surface | What Campus adds |
|---|---|
| Bottom tabs | A **Campus** tab with a "new" dot. |
| Home | A Campus tile, a "Made for your hostel" banner row, and an at-risk alert when a week needs saving. |
| Food | A streak line above results, "Counts for streak" tags, a Mess Shield card between dishes, and a cart bar that says whether the order counts. |
| Instamart | The Bronze coupon code. |
| Dineout | Silver and Gold cash, and a "Badge cash OK" tag on restaurants that accept it. |

## How it uses Swiggy MCP

The backend talks to Swiggy's [MCP](https://modelcontextprotocol.io) servers over Streamable HTTP (JSON-RPC). By default it uses a local simulator with the same tool names and response shapes, so everything runs without a Swiggy account.

| Tool | Used for |
|---|---|
| `search_menu` | Food search; Mess Shield suggestions and the Backlog list on a real account (each dish names its restaurant, distance and rating). |
| `search_restaurants`, `get_restaurant_menu` | Suggestions and the Backlog list in the simulator; restaurant menus. |
| `update_food_cart`, `get_food_cart`, `flush_food_cart` | Price an order and confirm each Mess Shield booking (in stock, current price), then empty the cart. |
| `get_addresses` | Pick the delivery address on a real account. |

**Safety on a real account.**

- The client refuses `place_food_order`, payment, booking and address-editing tools, whatever the caller asks. Nothing is ordered or paid.
- Every cart filled to check a price is emptied straight away.
- Street addresses are never shown or logged; the ops page picks an address by its tag ("Hostel").

**Few calls, and a fallback.** Swiggy rate-limits a connected account, so:

- Every result is saved in SQLite and reused for 6 hours, across restarts.
- Mess Shield uses at most 4 searches per suggestion run and the Backlog list 3. Instamart and Dineout use sample data and cost no calls.
- After a rate limit, calls pause for 10 minutes (2 after an outage). Screens show the last saved results, or the sample catalog if nothing is saved, under a plain "Swiggy is busy" notice. Orders and bookings are priced from saved prices and marked estimated.

## Run it

Needs **Python 3.11+** and **Node 20+**.

```powershell
cd backend
pip install -r requirements.txt
python -m uvicorn app.main:app --port 8000
```

In a second terminal:

```powershell
cd web
npm install
npm run dev
```

Open **http://localhost:3000**. Pick a demo student, or open the ops console at http://localhost:3000/ops. The API docs are at http://localhost:8000/docs.

The first backend start seeds the database and trains the menu model (about 15 seconds). Later starts are instant.

### Optional: read menu photos with Claude

"Upload a photo" reads a mess-menu photo with Claude (`claude-opus-5-5`, structured JSON output). Give the backend credentials, then restart it:

```powershell
ant auth login   # or set ANTHROPIC_API_KEY
```

Without credentials the app still works: copy last week's menu or type it in.

### Optional: a real Swiggy account

Needs Swiggy Builders Club access.

1. Add `SWIGGY_MCP_MODE=live` to `backend/.env` and restart the backend.
2. Open **Ops console → Swiggy MCP** and choose **Connect Swiggy account** (OAuth 2.1 with PKCE and dynamic client registration). Tokens are stored in the local database.
3. Pick the delivery address the app should price for.

To go back to demo data, set `SWIGGY_MCP_MODE=simulated` (or remove the line) and restart.

## Demo walkthrough

| Student | Hostel | What to try |
|---|---|---|
| **Riya Sharma** | Hostel 4 | Bronze, 7-week streak, one good week from Silver. Plan next week's Mess Shield, order ₹149+ food, use Proxy. |
| **Ananya Iyer** | Hostel 2 | Missed last week: save it with a Backlog. |
| **Arjun Mehta** | Hostel 4 | Silver; Riya's Proxy partner. |
| **Kavya Reddy** | Hostel 3 | New student: sign up, set preferences, verify a college email. |
| **Rohan Das** | Hostel 1 | Gold: 15% off and 3 Backlogs. |

**Demo controls** (right of the phone on desktop, the "Demo" button on a phone) move the simulated campus clock forward: +3 hours, 8:30 pm, tomorrow, next week. Watch cut-offs lock meals, deliveries count toward the week and streaks roll over. **Reset demo** rebuilds the data.

A good path:

1. As Riya, open **Campus → Mess Shield → Next week** and choose **Find replacements**. Book the picks.
2. Choose **Demo → Tomorrow** a few times and watch meals lock, deliver and ask for a rating.
3. Open **Food**, add a ₹149+ dish and place the order; the week fills in.
4. Switch to Ananya and save her missed week from the **Backlog** card.
5. Open the **ops console** to see the forecast and gate-drop plan change with the bookings.

## Configuration

Settings are read from the environment or `backend/.env` (gitignored).

| Variable | Default | Purpose |
|---|---|---|
| `SWIGGY_MCP_MODE` | `simulated` | `live` uses Swiggy's real MCP servers. |
| `SWIGGY_SPONSORED_IDS` | | Restaurant ids with paid Backlog placements, comma-separated. Ads aren't part of the MCP. |
| `SWIGGY_MCP_FOOD_URL`, `_DINEOUT_URL`, `_INSTAMART_URL`, `SWIGGY_MCP_AUTH_BASE` | `https://mcp.swiggy.com/...` | Server and OAuth endpoints. |
| `CAMPUS_NAME`, `CAMPUS_LAT`, `CAMPUS_LNG` | Pilot Campus, Bengaluru | Campus shown in the ops console; location for the simulator. |
| `ANTHROPIC_API_KEY` | | Alternative to `ant auth login` for reading menu photos. |
| `CLAUDE_MODEL` | `claude-opus-5-5` | Model that reads menu photos. |
| `APP_DB_PATH`, `APP_MODEL_DIR` | `backend/data/` | Database and trained model location. |
| `APP_SEED` | `42` | Seed for the simulated data. |
| `PUBLIC_WEB_URL`, `PUBLIC_BACKEND_URL` | `http://localhost:3000`, `:8000` | Used for CORS and the OAuth redirect. |

## Architecture

```mermaid
flowchart LR
  subgraph Web["Next.js 16 web app"]
    S["Student app<br/>Swiggy · Food · Instamart · Dineout · Campus"]
    O["Ops console"]
  end
  subgraph API["FastAPI backend"]
    R["Routes<br/>/api/*"]
    SV["Services<br/>Mess Shield · Attendance · Orders · Menus · Ops"]
    D["Domain<br/>rules · streak engine"]
    ML["ML<br/>skip model · recommender · forecast · pilot"]
    SW["Swiggy helper<br/>saved results · cooldown · fallback"]
    DB[("SQLite<br/>WAL")]
  end
  subgraph MCP["Swiggy MCP"]
    SIM["Local simulator"]
    LIVE["mcp.swiggy.com<br/>Food · Dineout · Instamart"]
  end
  C["Claude<br/>menu photo reader"]
  S & O -->|"/api (Next rewrite)"| R
  R --> SV --> D
  SV --> ML
  SV --> SW
  SV & SW --> DB
  SW -->|"JSON-RPC over HTTP"| SIM
  SW -->|"OAuth 2.1 + PKCE"| LIVE
  SV --> C
```

| Part | Stack |
|---|---|
| Backend | Python 3.13, FastAPI, SQLite (WAL), httpx, NumPy, pandas, scikit-learn |
| Web | Next.js 16 (Turbopack), React 19, Tailwind CSS 4, Saber/shadcn components on Base UI, Recharts, Sonner |
| Integrations | Swiggy MCP (Streamable HTTP, OAuth 2.1), Anthropic SDK for menu photos |

The backend runs on a **simulated campus clock** (IST), so cut-offs, deliveries and week closes can be played forward in a demo.

## Models and analysis

| Piece | Where | What it does |
|---|---|---|
| Skip model | `backend/app/ml/meal_model.py` | Logistic regression, split by student and calibrated, with a gradient-boosting challenger and a rating-rule baseline. Its model card is in the ops console. |
| Recommender | `backend/app/ml/recommender.py` | Hard rules (veg, dislikes, 3 km, ₹99–149, budget), then a transparent score with a reason for each pick. |
| Demand forecast | `backend/app/ml/forecast.py`, `services/ops.py` | Poisson-binomial for booked meals plus model-based new bookings, with 80% intervals, by hostel, slot and partner. |
| Pilot analysis | `backend/app/ml/pilot.py` | Difference-in-differences with student-level bootstrap intervals, a pre-trend check and the week-4 stop rule. |
| Dish matching | `backend/app/ml/dishes.py` | Normalises dish names and maps dislikes to ingredients and synonyms. |

**The data is simulated** (`backend/app/ml/synth.py`, `pilot.py`) so every method can be checked end to end. Replace it with the mess-menu rating survey and real order data before drawing any conclusion.

## Tests

```powershell
cd backend
python -m pytest -q
```

40 tests on a throwaway database. They cover:

- the streak engine against the business model's Riya example, Proxy and Backlog edge cases;
- pricing, cut-offs, recommender rules and forecast maths;
- the MCP simulator protocol and SSE parsing;
- the Backlog and booking flows through Swiggy MCP;
- the live-mode safety block, response shapes, rate-limit fallback, cooldown and saved prices.

## Project structure

```
backend/
  app/
    main.py            API routes, error handling, the data-source header
    config.py          settings from the environment or backend/.env
    db.py              SQLite schema and helpers
    clock.py, seed.py  simulated campus clock; demo data
    domain/            business rules and the streak engine
    services/          Mess Shield, Attendance, orders, menus, ops, swiggy.py (MCP access)
    ml/                skip model, recommender, forecast, pilot, synthetic data
    mcp/               MCP client, OAuth, local simulator and its catalog
  tests/
web/
  src/app/app/         student app: Swiggy, Food, Instamart, Dineout, Campus, Mess Shield, Attendance, wallet
  src/app/ops/         ops console
  src/components/      app pieces (promo banners, meal rows, badges) and UI components
docs/screenshots/      the images in this README
```

## Judgement calls and limits

Where the business model leaves a gap, the choice is written next to the constant in `backend/app/domain/rules.py` and marked `ASSUMPTION`.

- An order counts on its **item total** (₹149+ before taxes and delivery), so a fee can't make a small order count.
- Streak partners are locked for 28 days. A missed, unsaved week at Bronze or below resets the streak to 0.
- One rider carries up to 15 orders per gate drop; 12% of students book when shown a flagged meal (used only by the forecast).
- Dineout bonuses are assumed 50% co-funded by restaurants.

Limits of the prototype:

- Payments, wallet top-ups and placing orders are simulated, by design.
- Instamart and Dineout tabs show sample data.
- Paid Backlog placements come from configuration, not from Swiggy.
- The skip model and pilot are trained and run on simulated data.

## License

[MIT](LICENSE)
