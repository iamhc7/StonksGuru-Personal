# Backend Patches Needed

These are the changes your friend needs to make to his backend before the frontend will fully work. Each section is independent — paste them into the relevant file.

---

## 1. Add `GET /portfolio` route (CRITICAL)

**Why:** The dashboard header (Total Portfolio Value + Buying Power) and the Owned Assets table both need this. Without it, the top half of the dashboard will be empty.

**Where:** Paste into `server.js`, anywhere among the other routes.

```javascript
// Route to read the user's current portfolio state.
app.get('/portfolio', async (req, res) => {
    try {
        const portfolioId = 1;

        // 1. Read cash balance.
        const portfolioResult = await pool.query(
            'SELECT cash_balance FROM portfolios WHERE id = $1',
            [portfolioId]
        );
        if (portfolioResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Portfolio row not found. Run the seed SQL in BACKEND_PATCHES.md.'
            });
        }
        const cash = parseFloat(portfolioResult.rows[0].cash_balance);

        // 2. Read holdings joined with current price from the equities table.
        const holdingsResult = await pool.query(`
            SELECT h.symbol,
                   h.quantity,
                   h.average_price,
                   e.current_price
            FROM holdings h
            LEFT JOIN equities e ON h.symbol = e.symbol
            WHERE h.portfolio_id = $1
            ORDER BY h.symbol ASC
        `, [portfolioId]);

        const holdings = holdingsResult.rows.map(h => {
            const shares = parseInt(h.quantity);
            const currentPrice = parseFloat(h.current_price || h.average_price || 0);
            return {
                symbol: h.symbol,
                shares: shares,
                average_price: parseFloat(h.average_price),
                current_price: currentPrice,
                total_value: parseFloat((shares * currentPrice).toFixed(2))
            };
        });

        const holdingsValue = holdings.reduce((sum, h) => sum + h.total_value, 0);

        res.json({
            portfolio_id: portfolioId,
            cash: parseFloat(cash.toFixed(2)),
            holdings: holdings,
            total_value: parseFloat((cash + holdingsValue).toFixed(2))
        });

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});
```

---

## 2. Fix `/test-timeline/:symbol` to return the FULL timeline (CRITICAL)

**Why:** Right now the endpoint only returns the last 5 days as a sample (`timeline.slice(-5)`). The chart needs all 100 days.

**Where:** In `server.js`, find this existing route:

```javascript
app.get('/test-timeline/:symbol', async (req, res) => {
    // ...
    const sampleOutput = timeline.slice(-5);   // ← THIS LINE
    res.json({
        ticker: symbol,
        total_historical_bars: timeline.length,
        latest_sample_analysis: sampleOutput   // ← AND THIS FIELD NAME
    });
});
```

**Change those two lines** to return the full timeline:

```javascript
res.json({
    ticker: symbol,
    total_historical_bars: timeline.length,
    timeline: timeline   // full chronological array, not just last 5
});
```

(The frontend handles both field names so it'll still work either way — but you want the full array, not 5 dots on the chart.)

---

## 3. Add `GET /sync/:symbol` route to populate historical data (CRITICAL)

**Why:** The function `sync_historical_data` already exists but isn't wired to any route. Without calling it at least once per ticker, the `daily_market_data` table is empty → the chart and backtest both return 404.

**Where:** Paste into `server.js`.

```javascript
// Route to populate the historical cache for a given ticker.
// Call this once per ticker before using the chart or backtest.
app.get('/sync/:symbol', async (req, res) => {
    try {
        const symbol = req.params.symbol.toUpperCase();
        const ok = await equitiesServices.sync_historical_data(symbol);
        if (!ok) {
            return res.status(502).json({
                error: `Failed to sync ${symbol}. Check Alpha Vantage rate limit (free tier = 25/day).`
            });
        }
        res.json({ status: 'synced', symbol });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});
```

After adding this, run **once per ticker** in your browser to populate data:
- `http://localhost:3000/sync/AAPL`
- `http://localhost:3000/sync/TSLA`
- `http://localhost:3000/sync/NVDA`

This will fill the `daily_market_data` table. Each sync uses 1 Alpha Vantage API call (you have 25/day on the free tier).

---

## 4. Seed an initial portfolio row (CRITICAL)

**Why:** Your `buy_stock` function reads `balanceResult.rows[0].cash_balance` — that crashes if no row exists. The first buy will fail.

**Where:** In the Supabase dashboard → SQL Editor → New Query. Run this once:

```sql
-- Create a starter portfolio with $10,000 cash.
INSERT INTO portfolios (id, cash_balance)
VALUES (1, 10000.00)
ON CONFLICT (id) DO NOTHING;
```

(If you don't have a `portfolios` table yet, here's the full schema for all five tables used by your code:)

```sql
CREATE TABLE IF NOT EXISTS portfolios (
  id            SERIAL PRIMARY KEY,
  cash_balance  NUMERIC(14, 2) NOT NULL DEFAULT 10000,
  updated_at    TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS equities (
  symbol         VARCHAR(10) PRIMARY KEY,
  company_name   VARCHAR(200),
  current_price  NUMERIC(12, 4) DEFAULT 0,
  updated_at     TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS holdings (
  portfolio_id   INTEGER NOT NULL,
  symbol         VARCHAR(10) NOT NULL,
  quantity       INTEGER NOT NULL,
  average_price  NUMERIC(12, 4) NOT NULL,
  PRIMARY KEY (portfolio_id, symbol),
  FOREIGN KEY (portfolio_id) REFERENCES portfolios(id),
  FOREIGN KEY (symbol) REFERENCES equities(symbol)
);

CREATE TABLE IF NOT EXISTS transactions (
  id                SERIAL PRIMARY KEY,
  portfolio_id      INTEGER NOT NULL,
  symbol            VARCHAR(10) NOT NULL,
  transaction_type  VARCHAR(10) NOT NULL,
  quantity          INTEGER NOT NULL,
  price_per_share   NUMERIC(12, 4) NOT NULL,
  created_at        TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS daily_market_data (
  symbol       VARCHAR(10) NOT NULL,
  price_date   DATE NOT NULL,
  open_price   NUMERIC(12, 4),
  high_price   NUMERIC(12, 4),
  low_price    NUMERIC(12, 4),
  close_price  NUMERIC(12, 4),
  volume       BIGINT,
  PRIMARY KEY (symbol, price_date)
);

INSERT INTO portfolios (id, cash_balance) VALUES (1, 10000.00)
ON CONFLICT (id) DO NOTHING;
```

---

## 5. Update `current_price` in `equities` after buys/sells (RECOMMENDED)

**Why:** When you buy AAPL, your `equities` table still shows whatever stale `current_price` was seeded ($180). The Owned Assets table on the frontend uses this to compute Total Value, so values will look wrong.

**Where:** In `portfolio_services.js`, inside `buy_stock` AFTER the `INSERT INTO holdings` block, and inside `sell_stock` AFTER the holdings update. Add:

```javascript
// Update the equity's current_price snapshot so the dashboard reflects real-time value.
await client.query(`
    UPDATE equities SET current_price = $1, updated_at = NOW() WHERE symbol = $2
`, [currentPrice, symbol]);
```

---

## 6. Security: move Supabase password out of `db.js` (DO BEFORE PUSHING TO GITHUB)

Your current `db.js` has the password hardcoded as plaintext:

```javascript
connectionString: "postgresql://postgres.xxx:orbitalstonksguru26@..."
```

If your repo is public, anyone can read your database. Fix it by moving to `.env`:

**`.env` (already gitignored):**
```
DATABASE_URL=postgresql://postgres.xeyidxkedltwnrqcadsq:orbitalstonksguru26@aws-1-ap-northeast-1.pooler.supabase.com:5432/postgres
```

**`db.js`:**
```javascript
const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
});

module.exports = pool;
```

Also **change the Supabase database password** in your Supabase project settings, since the current one has been pushed publicly. Then update the `.env`.

---

## TL;DR Setup Order

1. Run schema SQL (#4) in Supabase
2. Add `/portfolio` route (#1) to `server.js`
3. Fix `/test-timeline` to return full array (#2)
4. Add `/sync/:symbol` route (#3)
5. Restart backend: `npm start`
6. Hit these URLs once in browser to populate data:
   - `http://localhost:3000/init` (seeds AAPL/TSLA/NVDA)
   - `http://localhost:3000/sync/AAPL`
   - `http://localhost:3000/sync/TSLA`
   - `http://localhost:3000/sync/NVDA`
7. Optionally do #5 and #6 (price updates + security)
8. Frontend should now work end-to-end.
