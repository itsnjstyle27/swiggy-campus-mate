# Swiggy Campus League

A working prototype for Swiggy's Food for Thought 2.0 challenge: what should Swiggy build next for India's college students?

Hostel students pay for dinner before they open Swiggy, so they order only now and then. The League makes ordering a habit in two parts:

- **Swiggy Attendance** rewards students for ordering regularly: a Weekly Streak, badges, a Daily Run, and two ways to save a streak.
- **Swiggy Tiffin** gives them good, planned meals at a clear price: **Meal Leave** for hostel students who keep the mess, **Full Tiffin** for everyone without one.

It runs inside a Swiggy-style app, with an **ops console** that shows Swiggy's side, and it uses Swiggy's MCP servers for menus, search and carts.

> **Prototype.** Students, orders, payments and the pilot are simulated. Nothing is ordered or charged, even with a real Swiggy account connected. Not affiliated with or approved by Swiggy.
>
> **Keep it private.** The challenge rules say a prototype must not be shared on any public platform without Swiggy's approval.

<p align="center">
  <img src="docs/screenshots/00-desktop-demo.jpg" alt="The app in a phone, with the guided demo on the left and the campus clock, students and live MCP calls on the right" width="900">
</p>

## Contents

- [Run it](#run-it)
- [What to try](#what-to-try)
- [Screens](#screens)
- [The rules](#the-rules)
- [How it uses Swiggy MCP](#how-it-uses-swiggy-mcp)
- [What the numbers say](#what-the-numbers-say)
- [Choices we made](#choices-we-made)
- [Limits](#limits)
- [Optional setup](#optional-setup)
- [How it is built](#how-it-is-built)

The script for the submission video is in [docs/video-walkthrough.md](docs/video-walkthrough.md).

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

Open **http://localhost:3000**. The first backend start creates the demo data and trains the menu model, which takes about 15 seconds. Later starts are instant.

## What to try

**Play the demo.** The landing page has one button for it. Five short stories run by themselves in the real app: each step finds a button on the screen, points at it and taps it. Pause at any time and tap for yourself.

| Story | Student | Shows |
|---|---|---|
| One order, three rewards | **Riya**, Hostel 4 | Home, menu, cart, payment and live tracking. One order completes streak week 5, the Silver badge and Run day 10. |
| Leave from a bad mess meal | **Riya** | Meal Leave: the shared mess menu, replacements within budget, and the night-before count. |
| A week of meals, one price | **Dev**, College Road PGs | Full Tiffin: a partner, a menu and one price, then a skipped meal that is not charged. |
| A missed week, revived | **Ananya**, Hostel 2 | Backlog: an order from a new restaurant saves a 7-week streak. |
| A friend covers one | **Rohan**, Hostel 1 | Proxy: borrowing one order from a streak partner. |

**Or use the phone yourself.** Pick any student beside it. **Kavya** is new: sign up, verify a college email, and add next week's mess menu for the whole hostel.

On a desktop, the phone sits between the stories and the controls. On a phone screen, both are behind the sliders button at the top. The **campus clock** is simulated: after 9 pm, tomorrow, next week. Watch the cut-off lock meals, deliveries fill the week and streaks roll over. **Reset** starts again. The right side also lists every Swiggy MCP call as it happens.

## Screens

### Student app

The app keeps Swiggy's own tabs and adds one, **League**. The streak also shows up where students already order.

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/screenshots/01-home.jpg" alt="Home" width="250"><br><b>Home</b><br><sub>The streak, what the next order unlocks, and tomorrow's mess menu.</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/13-food.jpg" alt="Food" width="250"><br><b>Food</b><br><sub>Restaurants near campus, Tiffin partners marked.</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/14-restaurant.jpg" alt="Restaurant" width="250"><br><b>Restaurant</b><br><sub>The menu, read through Swiggy's MCP.</sub></td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="docs/screenshots/04-checkout.jpg" alt="Cart" width="250"><br><b>Cart</b><br><sub>League coupons, the bill, and what this order unlocks.</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/05-unlocked.jpg" alt="Reward moment" width="250"><br><b>Reward moment</b><br><sub>One order fills the week, the Run and the badge.</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/15-tracking.jpg" alt="Live tracking" width="250"><br><b>Live tracking</b><br><sub>The rider follows the campus map to the student's gate.</sub></td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="docs/screenshots/02-league.jpg" alt="League" width="250"><br><b>League</b><br><sub>Badge, streak, Run and Tiffin in one tab.</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/03-attendance.jpg" alt="Attendance" width="250"><br><b>Attendance</b><br><sub>The coupon ladder and the 30-day Run.</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/06-rewards.jpg" alt="Rewards" width="250"><br><b>Rewards</b><br><sub>Coupons ready to use, and the ones already used.</sub></td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="docs/screenshots/07-meal-leave.jpg" alt="Meal Leave" width="250"><br><b>Meal Leave</b><br><sub>Tap the mess meals to skip. Likely ones are suggested.</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/08-replacements.jpg" alt="Replacements" width="250"><br><b>Replacements</b><br><sub>Dishes within budget, booked together.</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/09-leave-booked.jpg" alt="Booked" width="250"><br><b>Booked</b><br><sub>The restaurants and the mess both get the count.</sub></td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="docs/screenshots/10-full-tiffin.jpg" alt="Full Tiffin" width="250"><br><b>Full Tiffin</b><br><sub>Partner, days, delivery time and menu.</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/11-plan-price.jpg" alt="One clear price" width="250"><br><b>One clear price</b><br><sub>Weekly or monthly, and what it does for the League.</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/12-backlog.jpg" alt="Backlog" width="250"><br><b>Backlog</b><br><sub>A new restaurant or a referred friend revives the week.</sub></td>
  </tr>
</table>

### Ops console

| | |
|---|---|
| ![Overview](docs/screenshots/20-ops-overview.jpg) **Overview**: students, Tiffin meals, and the pilot scorecard. | ![Night-before count](docs/screenshots/21-ops-night-before.jpg) **Night-before count**: plates each mess should cook and dishes each restaurant should prepare. |
| ![Economics](docs/screenshots/26-ops-economics.jpg) **Economics**: whether the rewards pay for themselves, with sliders for every assumption. | ![Pilot results](docs/screenshots/25-ops-pilot.jpg) **Pilot results**: the analysis a real pilot would use, run on simulated orders. |
| ![Demand forecast](docs/screenshots/22-ops-forecast.jpg) **Demand forecast**: expected meals by gate and restaurant, with ranges. | ![Gate drops](docs/screenshots/23-ops-drops.jpg) **Gate drops**: one rider batch per gate and delivery time. |
| ![Menu model](docs/screenshots/27-ops-model.jpg) **Menu model**: how well the app guesses which mess meals a student would skip. | ![Swiggy MCP](docs/screenshots/28-ops-mcp.jpg) **Swiggy MCP**: the connection, the tools, and a log of every call. |

## The rules

Every number lives in [`backend/app/domain/rules.py`](backend/app/domain/rules.py), and the app, the ops console and the tests all read it from there.

### Attendance

**Weekly Streak.** Two orders a week, Monday to Sunday. The target never rises, but the coupon does.

| Streak week | 2 | 3 | 4 | 5 | 6 onwards |
|---|---|---|---|---|---|
| Coupon | ₹15 | ₹20 | ₹25 | ₹30 | ₹35 every week |

**Badges** reward the total orders in the streak.

| Orders | Badge | Unlocks |
|---|---|---|
| 5 | Bronze | ₹30 Instamart coupon + 3% off Tiffin |
| 15 | Silver | ₹60 Instamart coupon + 5% off Tiffin |
| 25 | Gold | ₹120 Dineout cash + 7% off Tiffin |

**Two ways to save a streak**

- **Proxy:** once a week, borrow an order from one verified partner. It comes off their count.
- **Backlog:** twice per streak, revive a missed week. Order from a restaurant you have never tried, or refer a friend who verifies and orders that week.

Miss again after that and the streak restarts and the badges are lost.

**Daily Run.** Order every day without a gap: ₹50 special coupon at 10 days, a free order up to ₹120 at 20, a ₹200 gift card at 30. Run orders also count for the week. Miss a day and only the Run restarts. Proxy and Backlog do not apply.

### Tiffin

- **Meal Leave** (hostel students): one student adds the weekly mess menu and the whole hostel shares it. Tap the meals to take leave from, pick replacements within a budget, and book them together.
- **Full Tiffin** (day scholars, PG residents, students without a mess): pick a partner, the days, the delivery time and the menu. One weekly or monthly price.
- **Cut-off:** 9 pm the night before. Skip by then and the meal is never charged. At 9 pm the restaurants and the messes get their counts.

### How the parts connect

Two delivered Tiffin meals complete a week, each Tiffin day counts towards the Run, and every badge lowers the Tiffin price.

Streaks, Runs and badges are never stored as counters. One pure function works them out from what happened (orders, meals, proxies, backlogs), so they cannot drift.

## How it uses Swiggy MCP

The backend talks to Swiggy's [MCP](https://modelcontextprotocol.io) servers over Streamable HTTP. By default it uses a local simulator with the same tool names and response shapes, so it runs without a Swiggy account.

| Tool | Used for |
|---|---|
| `search_menu`, `search_restaurants`, `get_restaurant_menu` | Food search, Meal Leave replacements, Full Tiffin menus, and the "never tried" restaurants for a Backlog. |
| `update_food_cart`, `get_food_cart`, `flush_food_cart` | Price an order and confirm each Tiffin dish is in stock at that price, then empty the cart. |
| `get_addresses` | Pick the delivery address on a real account. |

Safety on a real account: the client refuses the order, payment, booking and address-editing tools whatever asks for them, and street addresses are never shown or logged.

Swiggy limits how often a connected account can call, so results are saved and reused for 6 hours. After a rate limit, calls pause for 10 minutes and screens show saved results with a "Swiggy is busy" notice.

## What the numbers say

The economics page works out what one student earns in rewards against what their extra orders bring in. The reward values were set from this, so that Swiggy can pay for them without partner money.

With a ₹225 order and a 7.7% margin, an extra order brings in ₹17.30. If students use 70% of what they earn:

| Student | Rewards earned | Cost to Swiggy | Earned from extra orders | Net | Net if every reward is used |
|---|---|---|---|---|---|
| 2 orders a week, 10 weeks | ₹355 | ₹248 | ₹260 | +₹12 | -₹95 |
| 3 orders a week, 10 weeks | ₹475 | ₹332 | ₹433 | +₹101 | -₹42 |
| Every day for 30 days | ₹670 | ₹469 | ₹476 | +₹7 | -₹194 |

- **The margin is thin.** The Daily Run stops paying for itself once students use more than 71% of their rewards, and the steady student at 73%. A pilot should watch this number first.
- **Badge discounts stay below what a Tiffin meal earns.** On a ₹115 meal Swiggy earns ₹8.90, and the three discounts are ₹3.50, ₹5.80 and ₹8.10.
- **Only extra orders count.** The model assumes a student would place one order every two weeks without the League. If they already order more, the rewards cost more per extra order.

The 7.7% margin came with the original project and has no source yet. Confirm it before using it in the deck. The 70% is an assumption.

**The pilot and the menu model run on simulated data.** They show how the idea would be measured. They are not evidence that it works, so do not quote them as results.

## Choices we made

The idea leaves some gaps. Each choice is marked `ASSUMPTION` next to its constant in `rules.py`.

- There is no minimum order value, so every order counts.
- The cut-off is 9 pm.
- A missed week can be revived until the next week closes.
- A streak partner can be changed once every 28 days.
- A badge's unlock reward is paid once per student, so losing and regaining a badge earns nothing.
- A new Daily Run earns its bonuses again, and day 31 starts a new 30-day lap.
- A borrowed order counts for the week and the badge, but not for the Run. A referred friend's order revives the week but does not add to the badge total.
- Tiffin meals cost ₹99 to ₹149 after a 10% discount that the restaurant funds.
- Meal Leave shows for hostel students, and Full Tiffin for everyone else.

## Limits

- Orders, payments and wallet top-ups are simulated by design.
- The Instamart and Dineout tabs use sample data.
- Every food picture is a 3D render made for this project (`web/art`), not a photo of a real dish.
- The mess menus, ratings and students are made up. Real campus research should replace them.
- Connecting a real Swiggy account needs Swiggy Builders Club access and has not been tested with this version.

## Optional setup

**Read menu photos with Claude.** "Upload a photo" reads a mess menu with Claude. Set `ANTHROPIC_API_KEY` (or run `ant auth login`) and restart the backend. Without it, copy last week's menu or type one in.

**Connect a real Swiggy account.** Set `SWIGGY_MCP_MODE=live` in `backend/.env`, restart, then open **Ops console, Swiggy MCP** and choose **Connect Swiggy account**. Remove the line to go back to demo data.

Settings are read from the environment or `backend/.env`, which git ignores.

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

## How it is built

```mermaid
flowchart LR
  subgraph Web["Next.js 16 web app"]
    S["Student app"]
    O["Ops console"]
  end
  subgraph API["FastAPI backend"]
    R["Routes"]
    SV["Services<br/>League, Tiffin, orders, menus, ops"]
    D["Domain<br/>rules and the League engine"]
    ML["ML<br/>menu model, ranking, forecast, pilot"]
    DB[("SQLite")]
  end
  SIM["Local Swiggy MCP simulator"]
  LIVE["Swiggy MCP<br/>mcp.swiggy.com"]
  C["Claude<br/>menu photo reader"]
  S & O --> R --> SV
  SV --> D
  SV --> ML
  SV --> DB
  SV -->|default| SIM
  SV -->|live mode| LIVE
  SV --> C
```

| Part | Stack |
|---|---|
| Backend | Python, FastAPI, SQLite, httpx, NumPy, pandas, scikit-learn |
| Web | Next.js 16, React 19, Tailwind CSS 4, shadcn components on Base UI, Recharts |

```
backend/app/
  domain/      business rules and the League engine (streak, Run, badges)
  services/    League, Tiffin, orders, menus, ops numbers, Swiggy MCP access
  ml/          menu model, dish ranking, forecast, pilot analysis, simulated data
  mcp/         MCP client, sign-in, local simulator and its catalog
backend/tests/ 82 tests
web/src/app/   the student app (app/) and the ops console (ops/)
web/src/lib/tour.ts   the five stories of the guided demo, as plain data
web/art/       renders every food, medal and grocery picture in the app
docs/          screenshots and the video script
```

Run the tests with `python -m pytest -q` from `backend`. They cover every rule above: coupons, badges, Proxy, Backlog, the Run, the cut-off and charging, Tiffin pricing, the night-before counts, the economics, and the live-mode safety block.

## Credits and license

Built on [swiggy-campus-mate](https://github.com/princexpoddar/swiggy-campus-mate). [MIT](LICENSE).
