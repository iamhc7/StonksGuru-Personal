require('dotenv').config();
const express = require('express');
const cors = require('cors');
const pool = require('./db');
const equitiesServices = require('./equities_services');
const portfolioServices = require('./portfolio_services');
const strategyServices = require('./strategy_services');
const { requireAuth } = require('./auth');

const app = express();
app.use(cors());
app.use(express.json());



async function getOrCreatePortfolioId(userId) {
    const result = await pool.query(`
        INSERT INTO portfolios (user_id, cash_balance, updated_at)
        VALUES ($1, 100000.00, NOW())
        ON CONFLICT (user_id) WHERE user_id IS NOT NULL
        DO UPDATE SET user_id = EXCLUDED.user_id
        RETURNING id
    `, [userId]);

    return result.rows[0].id;
}

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});

// Route to run our algorithmic backtest simulation.
app.get('/backtest/:symbol', async (req, res) => {
  const { symbol } = req.params;
  const strategy = req.query.strategy || 'sma_crossover'; // Default to SMA Crossover.

  try {
    const result = await strategyServices.run_backtest(symbol, strategy);
    res.json(result);
  } catch (err) {
    console.error(`Backtest error for ${symbol}:`, err.message);
    res.status(500).json({ error: err.message });
  }
});

// Route to purchase a particular stock requested.
app.get('/trade/buy/:symbol/:quantity', requireAuth, async (req, res) => {
    try {
        const symbol = req.params.symbol.toUpperCase();
        const quantity = parseInt(req.params.quantity);

        if (isNaN(quantity) || quantity <= 0) {
            return res.status(400).json({ error: "Quantity must be a positive integer." });
        }

        // 1. Link to Market Engine: Get the current price of the stock.
        const price = await equitiesServices.fetch_price(symbol);
        
        if (!price) {
            return res.status(400).json({ error: `Could not retrieve live price data for ${symbol}.` });
        }

        // 2. Link to Portfolio Engine: Execute the automated purchase transaction.
        const portfolioId = await getOrCreatePortfolioId(req.user.id);
        const tradeResult = await portfolioServices.buy_stock(
            portfolioId,
            symbol,
            quantity,
            price
        );

        if (!tradeResult.success) {
            return res.status(400).json(tradeResult);
        }

        res.json(tradeResult);

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Route to simulate selling a stock via URL parameters.
app.get('/trade/sell/:symbol/:quantity', requireAuth, async (req, res) => {
    try {
        const symbol = req.params.symbol.toUpperCase();
        const quantity = parseInt(req.params.quantity);

        if (isNaN(quantity) || quantity <= 0) {
            return res.status(400).json({ error: "Quantity must be a positive integer." });
        }

        // 1. Get current market price.
        const price = await equitiesServices.fetch_price(symbol);
        if (!price) {
            return res.status(400).json({ error: `Could not retrieve live price data for ${symbol}.` });
        }

        // 2. Execute the automated sale transaction.
        const portfolioId = await getOrCreatePortfolioId(req.user.id);
        const tradeResult = await portfolioServices.sell_stock(
            portfolioId,
            symbol,
            quantity,
            price
        );

        if (!tradeResult.success) {
            return res.status(400).json(tradeResult);
        }

        res.json(tradeResult);

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});



// Route to check our dual rolling SMA indicator timeline array.
app.get('/test-timeline/:symbol', async (req, res) => {
    try {
        const symbol = req.params.symbol.toUpperCase();
        
        // Retrieve the calculated chronological timeline array.
        const timeline = await equitiesServices.get_historical_timeline_with_indicators(symbol);
        
        if (timeline.length === 0) {
            return res.status(404).json({ error: `No historical cache found for ticker ${symbol}. Run a sync first.` });
        }
       
        res.json({
            ticker: symbol,
            total_historical_bars: timeline.length,
            timeline: timeline
        });
        
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Create the connection pool.
pool.query('SELECT NOW()', (err, res) => {
    if (err) {
        console.error("Supabase connection error:", err.message);
    } else {
        console.log("Linked successfully to Supabase cloud instance!");
    }
});

// Route to prepare a fresh cloud database.
app.get("/init", async (req,res) => {
    try{
        const count = await equitiesServices.get_Count();
        if(count === 0){
            await equitiesServices.seed_initial_equities();
            res.json({"status": `Database initialised`});
        }
        else{
            res.json({"status": `Database has ${count} items`});
        }
    }
    catch(err){
        res.json({"error": err.message});
    }

})

// Route to fetch a single technical snapshot indicator for the dashboard summary panel.
app.get('/ticker-metrics/:symbol', async (req, res) => {
    try {
        const symbol = req.params.symbol.toUpperCase();
        
        // 1. Grab the single 20-Day SMA reference number.
        const movingAverage20 = await equitiesServices.calculate_local_SMA(symbol, 20);
        
        if (movingAverage20 === null) {
            return res.status(404).json({ 
                error: `Insufficient historical rows to calculate metrics for ${symbol}. Run a sync first.` 
            });
        }
        
        res.json({
            ticker: symbol,
            sma_20_snapshot: movingAverage20,
            last_calculated_utc: new Date().toISOString()
        });
        
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Route to loop through all tracked directory equities and populates missing history bars which is
// triggered automatically by the Supabase Cloud Cron scheduler at midnight.
app.post('/admin/sync-vault', async (req, res) => {
    // 1. Security Safeguard: Verify the request is authentic.
    const adminToken = req.headers['x-cron-auth'];
    if (adminToken !== 'VaultSecureSyncSystem2026') {
        return res.status(401).json({ error: "Access Denied: Invalid cron signature." });
    }

    try {
        // 2. Extract the live list of symbols we need to keep updated.
        const trackedStocks = await equitiesServices.get_tracked_equities();
        
        if (trackedStocks.length === 0) {
            return res.json({ status: "Sync complete: Directory watchlist is empty." });
        }

        console.log(`Scheduled Cron Activated: Syncing ${trackedStocks.length} assets...`);

        // 3. Process each asset sequentially.
        // Note: To respect Alpha Vantage free-tier constraints (5 requests/min),
        // we process these on a controlled execution pattern.
        for (const stock of trackedStocks) {
            console.log(`Background processing history for: ${stock.symbol}`);
            await equitiesServices.sync_historical_data(stock.symbol);
            
            // Artificial 15-second cooling delay inside the background daemon thread 
            // to safely insulate your development key from rate limit blocks.
            await new Promise(resolve => setTimeout(resolve, 15000));
        }

        console.log("Cron background data alignment complete!");
        return res.json({ status: "Success", processed: trackedStocks.length });

    } catch (err) {
        console.error("Scheduled cron worker thread crashed:", err.message);
        return res.status(500).json({ error: err.message });
    }
});

// Route to read the user's current portfolio state.
app.get('/portfolio', requireAuth, async (req, res) => {
    try {
        const portfolioId = await getOrCreatePortfolioId(req.user.id);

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

// Route which rovides frontend UI components with the 
// live collection of tracking assets currently registered in the database cache.
app.get('/equities', async (req, res) => {
    try {
        const activeWatchlist = await equitiesServices.get_tracked_equities();
        // Return the clean database rows directly to the caller
        return res.json(activeWatchlist);
    } catch (err) {
        console.error("Failed to serve frontend directory lookup:", err.message);
        return res.status(500).json({ error: err.message });
    }
});

app.get('/timeline/:symbol', async (req, res) => {
  try {
    const symbol = req.params.symbol.toUpperCase();

    // UPDATED QUERY: Joins the stock history with benchmark_prices.
    const query = `
      SELECT 
        e.date,
        e.close,
        e.sma20,
        e.sma50,
        e.rsi,
        b.close AS sp500_close
      FROM equity_historical e
      LEFT JOIN benchmark_prices b ON e.date = b.date
      WHERE e.symbol = $1
      ORDER BY e.date ASC;
    `;

    const { rows } = await db.query(query, [symbol]);

    res.json(rows);
  } catch (error) {
    console.error('Timeline fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch timeline data.' });
  }
});