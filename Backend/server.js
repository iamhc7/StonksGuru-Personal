const express = require('express');
const cors = require('cors');
const pool = require('./db');
const equitiesServices = require('./equities_services');
const portfolioServices = require('./portfolio_services');
const strategyServices = require('./strategy_services');

const app = express();
app.use(cors());
app.use(express.json());



app.listen(3000, () => {
    console.log("Server running on http://localhost:3000");
});

// Route to run our algorithmic backtest simulation.
app.get('/backtest/:symbol', async (req, res) => {
    try {
        const symbol = req.params.symbol.toUpperCase();
        
        // Run the 20/50 SMA crossover simulation starting with a mock $10,000 balance.
        const report = await strategyServices.run_crossover_backtest(symbol, 10000);
        
        res.json(report);
        
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Route to purchase a particular stock requested.
app.get('/trade/buy/:symbol/:quantity', async (req, res) => {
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
        const tradeResult = await portfolioServices.buy_stock(symbol, quantity, price);

        if (!tradeResult.success) {
            return res.status(400).json(tradeResult);
        }

        res.json(tradeResult);

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Route to simulate selling a stock via URL parameters.
app.get('/trade/sell/:symbol/:quantity', async (req, res) => {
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
        const tradeResult = await portfolioServices.sell_stock(symbol, quantity, price);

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
        
        // Show the last 5 days of data so we can see fully computed indicator metrics.
        const sampleOutput = timeline.slice(-5);
        
        res.json({
            ticker: symbol,
            total_historical_bars: timeline.length,
            latest_sample_analysis: sampleOutput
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

