# StonksGuru Frontend

React + Vite + Tailwind v4 + Recharts dashboard.

## ⚠ Read this first

**Your friend's backend isn't quite ready for the frontend yet.** Three blockers:

1. He didn't add a `GET /portfolio` route → portfolio header + assets table will be empty
2. His `/test-timeline` only returns 5 days (not 100) → chart will be sparse
3. His `daily_market_data` table is empty (the historical sync function isn't wired to a route) → backtest will 404

**Open `BACKEND_PATCHES.md` and send it to your friend.** It has the exact code (≈30 lines) he needs to paste into his backend, plus the SQL schema for Supabase. Once he applies those patches and restarts his backend, everything will work.

In the meantime you can still run the frontend — it'll show clear error messages indicating what's missing.

## Setup

### Step 1 — Install Node.js

In Terminal: `node -v`. If you see `v20.x` or later, you're set. Otherwise install from <https://nodejs.org> (LTS button), then **fully restart Terminal**.

### Step 2 — Install dependencies

```bash
cd Frontend
npm install
```

(~30 seconds)

### Step 3 — Run it

```bash
npm run dev
```

Open the URL it prints (usually `http://localhost:5173`). The backend must be running on `localhost:3000` for anything to work.

## Common issues

**"Network error" / "Failed to fetch"** — friend's backend isn't running. Make sure he ran `npm start` from his backend folder.

**Portfolio header is empty / error message about `/portfolio`** — friend hasn't added the `/portfolio` endpoint yet. See `BACKEND_PATCHES.md` section 1.

**Backtest returns 404** — no historical data in the database. See `BACKEND_PATCHES.md` sections 3 and 4.

**Chart looks empty or only 5 dots** — `/test-timeline` only returning sample. See `BACKEND_PATCHES.md` section 2.

**Want to see raw API responses?** Scroll to the bottom of the dashboard, expand "Backend Connection Debugger", click "Test All Endpoints". Shows raw JSON for each endpoint — super useful for debugging.

## Project structure

```
Frontend/
├── package.json
├── vite.config.js          ← Tailwind + proxy /api → localhost:3000
├── index.html
├── README.md               ← This file
├── BACKEND_PATCHES.md      ← Send this to your friend
└── src/
    ├── main.jsx
    ├── App.jsx
    ├── index.css
    ├── api.js
    ├── utils.js
    └── components/
        ├── PortfolioHeader.jsx
        ├── AssetsTable.jsx
        ├── OrderDesk.jsx
        ├── BacktestPanel.jsx
        ├── HistoricalChart.jsx   ← Recharts line chart
        ├── Modal.jsx
        └── DebugConnection.jsx   ← Diagnostics panel
```
