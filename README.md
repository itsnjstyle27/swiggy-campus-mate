# Mess Shield + Swiggy Attendance

A working prototype of the FFT 2.0 business model (`Swiggy Attendance — FFT 2.0 Business Model.pdf`):

- **Mess Shield**: reads the hostel's weekly mess menu, predicts which 2–3 meals each student will skip, and offers ₹99–149 replacements from partner restaurants within 3 km, delivered in batched gate drops (1 pm, 8 pm, 10 pm).
- **Swiggy Attendance**: 2 orders a week keeps a streak; Proxy, Backlog, and Bronze / Silver / Gold badges.
- **Ops console** for the Swiggy team: demand forecast for partners, gate-drop rider plan, partner quality, pilot results (difference-in-differences), unit economics and the menu model card.

Everything runs locally. Payments, orders, students and restaurants are **simulated**; nothing is ordered or charged. Not affiliated with or approved by Swiggy: keep it private.

## Run it

Needs Python 3.11+ and Node 20+.

```powershell
cd backend
pip install -r requirements.txt
python -m uvicorn app.main:app --port 8000
```

```powershell
cd web
npm install
npm run dev
```

Open http://localhost:3000. Pick a demo student (Riya is the PDF's example), or open the ops console at http://localhost:3000/ops.
The first backend start seeds the database and trains the menu model (about 15 seconds); later starts are instant.

**The student app looks like Swiggy's.** Its tabs are Swiggy, Food, Instamart and Dineout, as students already know them, plus one new tab, **Campus**, where Mess Shield and Attendance live. The features are also promoted inside Swiggy's own surfaces: a Campus tile and banners on Home, a streak nudge, "Counts for streak" tags and a Mess Shield card in Food results, and badge rewards on Instamart (Bronze coupon) and Dineout (Silver and Gold cash).

**Demo controls** (right side on desktop, "Demo" button on a phone) move the simulated campus clock forward (+3 hours, 8:30 pm, tomorrow, next Monday) so you can watch cut-offs lock meals, deliveries count toward the week, and streaks roll over. "Reset demo" rebuilds the data.

### Optional: read menu photos with Claude

The "Upload a photo" button reads a mess-menu photo with Claude (`claude-opus-5-5`, structured JSON output). Give the backend credentials, then restart it:

```powershell
ant auth login   # or set ANTHROPIC_API_KEY
```

Without credentials the app still works: copy last week's menu or type it in.

### Optional: real Swiggy MCP servers

By default a local simulator mirrors the Swiggy Food / Dineout / Instamart MCP tools. To use the real servers (Swiggy Builders Club access needed), set `SWIGGY_MCP_MODE=live` in `backend/.env`, restart, and connect an account from **Ops console → Swiggy MCP** (OAuth 2.1 with PKCE). Carts are capped at ₹1,000 as the Builders Club requires. Paid Backlog placements aren't part of the MCP, so list their restaurant ids in `SWIGGY_SPONSORED_IDS`.

What live mode does with a real account:

- **Delivery address.** Swiggy prices everything for a saved address. The app uses the account's default and lets you pick another (by its tag, e.g. "Hostel") on the Swiggy MCP page. Street addresses aren't shown or logged.
- **Read and price only.** The client refuses `place_food_order`, payment, booking and address-editing tools, so nothing is ordered or paid. Every cart it fills to check a price is emptied straight away.
- **Few calls.** Mess Shield uses at most 4 dish searches and the Backlog list 3 (`search_menu` names each dish's restaurant, distance and rating, so no menu calls are needed). Calls are spaced out, and every result is saved in SQLite and reused for 6 hours, across restarts. Instamart and Dineout tabs use sample data and cost no calls.
- **Fallback.** When Swiggy rate-limits or is down, calls pause for 10 minutes (2 for an outage). Screens show the last saved result, however old, or the sample catalog if nothing is saved, under a plain "Swiggy is busy" notice. Carts are priced from saved prices and marked estimated. The ops page shows the pause and how many results are saved.

## Tests

```powershell
cd backend
python -m pytest -q
```

40 tests: the streak engine against the PDF's Riya example, Proxy and Backlog edge cases, pricing, cut-offs, recommender rules, forecast maths, the MCP simulator protocol, and the Backlog and booking flows through Swiggy MCP. They run on a throwaway database.

## How it is built

| Part | Where | Notes |
|---|---|---|
| Rules from the PDF | `backend/app/domain/rules.py` | Every number in one place; assumptions marked `ASSUMPTION`. |
| Streak engine | `backend/app/domain/attendance.py` | Pure function, recomputed from facts (orders, delivered meals, proxies, backlogs). |
| Menu model | `backend/app/ml/meal_model.py` | Logistic regression, split by student, calibrated; gradient-boosting challenger and a rating-rule baseline. Model card in the ops console. |
| Recommender | `backend/app/ml/recommender.py` | Hard rules (veg, dislikes, 3 km, ₹99–149, budget) then a transparent score; one restaurant per meal, never repeated in a week. |
| Forecast | `backend/app/ml/forecast.py`, `services/ops.py` | Poisson-binomial for booked meals + model-based new bookings, 80% intervals. |
| Pilot analysis | `backend/app/ml/pilot.py` | Difference-in-differences with student bootstrap CIs, pre-trend check, stop rule. |
| MCP client | `backend/app/mcp/` | Streamable HTTP JSON-RPC client, OAuth 2.1 PKCE, local simulator. |
| Swiggy Food MCP use | `backend/app/services/swiggy.py` | Cached search and menus, one cart at a time. Used for Mess Shield suggestions, the Backlog list, ordering, and to confirm each Mess Shield booking (in stock, current price) before the wallet is charged. Orders are priced through Swiggy but not placed; payment is simulated. |
| Web app | `web/` | Next.js 16 + the Saber UI components, Swiggy colours. |

### Data is simulated

The model, ratings, students and pilot are generated (`backend/app/ml/synth.py`, `pilot.py`) so the method can be checked end to end. Replace them with the mess-menu rating survey and real order data before drawing any conclusion.

### Judgement calls the PDF leaves open

- An order counts toward Attendance on its **item total** (≥ ₹149 before taxes and delivery), so a fee can't make a small order count.
- Partners stay locked for 4 weeks; a missed week at Bronze (or below) resets the streak to 0.
- A rider carries up to 15 orders per gate drop; 12% of students book when shown a flagged meal (used only by the forecast).
