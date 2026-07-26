const pool = require("./db");
const axios = require("axios");
require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');
const YahooFinance = require('yahoo-finance2').default; 
const yahooFinance = new YahooFinance(); 
const supabase = createClient(
  process.env.VITE_SUPABASE_URL, 
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY
);

/**
 * READ: Get the total number of rows in the stock list.
 * @returns {number} The count of tracked equities.
 */
async function get_Count(){
    const request = 'SELECT COUNT(*) FROM equities';

    const response = await pool.query(request);

    return parseInt(response.rows[0].count);
}

/**
 * SEED: Populates the initial stock watchlist if the table is completely empty.
 * This runs asynchronously to complete database writes but does not pass back data.
 * * @returns {Promise<void>} Resolves when insertion queries are completed safely.
 */
async function seed_initial_equities(){
    const query = `
        INSERT INTO equities (symbol, company_name, current_price) 
        VALUES 
            ('AAPL', 'Apple Inc.', 180.00), 
            ('TSLA', 'Tesla Inc.', 175.00),
            ('NVDA', 'NVIDIA Corporation', 120.00)
        ON CONFLICT (symbol) DO NOTHING;
    `;
    await pool.query(query);
    console.log("Database seeded with initial tech watchlist items.");
}



/**
 * 1. Checks Supabase 'equities' table for a fresh cached price (<= 5 mins old).
 * 2. Fetches live price from Alpha Vantage API if cache is stale or missing.
 * 3. Falls back to yahoo-finance2 if Alpha Vantage fails or exceeds rate limits.
 * 4. Returns the last recorded price from Supabase if all external APIs fail.
 *
 * Automatically updates the Supabase 'equities' cache whenever fresh price data is retrieved.
 * @param {string} symbol - The stock ticker ('AAPL').
 * @returns {Promise<number|null>} The current price or null if the fetch fails.
 */
async function fetch_price(symbol){
    const formattedSymbol = symbol.toUpperCase();
    const CACHE_TTL_MINUTES = 5;
    try {
        const { data: cached } = await supabase
            .from('equities')
            .select('current_price, updated_at')
            .eq('symbol', formattedSymbol)
            .single();

        if (cached && cached.current_price && cached.updated_at) {
            const ageInMinutes = (new Date() - new Date(cached.updated_at)) / (1000 * 60);
            if (ageInMinutes < CACHE_TTL_MINUTES) {
                console.log(`Supabase Cache Hit for ${formattedSymbol}: $${cached.current_price}`);
                return parseFloat(cached.current_price);
            }
        }

        let freshPrice = null;
        if (process.env.API_KEY) {
            try {
                const url = `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${formattedSymbol}&apikey=${process.env.API_KEY}`;
                const response = await axios.get(url);
                const quote = response.data["Global Quote"];

                if (quote && quote["05. price"]) {
                    freshPrice = parseFloat(quote["05. price"]);
                    console.log(` Alpha Vantage Price for ${formattedSymbol}: $${freshPrice}`);
                } else {
                    console.warn(`Alpha Vantage limit hit or empty quote for ${formattedSymbol}. Falling back...`);
                }
            } catch (avErr) {
                console.warn(`Alpha Vantage request failed: ${avErr.message}. Trying Yahoo Finance...`);
            }
        }
        if (!freshPrice) {
            try {
                const yfQuote = await yahooFinance.quote(formattedSymbol); //
                if (yfQuote && yfQuote.regularMarketPrice) { //
                    freshPrice = parseFloat(yfQuote.regularMarketPrice); //
                    console.log(`Yahoo Finance Price for ${formattedSymbol}: $${freshPrice}`);
                }
            } catch (yfErr) {
                console.error(`Yahoo Finance Error for ${formattedSymbol}:`, yfErr.message); //
            }
        }
        if (freshPrice) {
            await supabase
                .from('equities')
                .update({ 
                    current_price: freshPrice, 
                    updated_at: new Date().toISOString() 
                })
                .eq('symbol', formattedSymbol);

            return freshPrice;
        }

        if (cached && cached.current_price) {
            console.warn(`All APIs failed. Returning stale price for ${formattedSymbol}`);
            return parseFloat(cached.current_price);
        }

    } catch (err) {
        console.error("Error in fetch_price:", err.message);
    }

    return null;
}

/**
 * READ: Retrieves all tracked stock tickers from the database, sorted alphabetically.
 * @returns {Promise<object[]>} A promise that resolves to an array of stock row objects, or an empty array if an error occurs.
 */
async function get_tracked_equities() {
    try {
        const result = await pool.query('SELECT * FROM equities ORDER BY symbol ASC');
        return result.rows;
    } catch (err) {
        console.error("Error retrieving stock tracking entries:", err.message);
        return [];
    }
}

/**
 * Syncs the last 100 days of historical data for a stock ticker into the database cache.
 * @param {string} symbol - Ticker symbol (e.g., 'AAPL')
 */
async function sync_historical_data(symbol) {
    try {
        // 1. AUTOMATION STEP: Creates the parent row first if it doesn't exist yet.
        // This completely removes the need to manually edit tables.
        await pool.query(`
            INSERT INTO equities (symbol, company_name, current_price)
            VALUES ($1, $2, $3)
            ON CONFLICT (symbol) DO NOTHING;
        `, [symbol, `${symbol} Corporation`, 0.00]);
        
        // 1. Call Alpha Vantage Time Series Daily endpoint.
        const url = `https://www.alphavantage.co/query?function=TIME_SERIES_DAILY&symbol=${symbol}&apikey=${process.env.API_KEY}`;
        console.log(`Fetching 100-day historical time series for: ${symbol}`);
        const response = await axios.get(url);

        const timeSeries = response.data["Time Series (Daily)"];
        if (!timeSeries) throw new Error("Could not parse historical payload or rate limit hit");

        // 2. Loop through every date returned by the API.
        const dates = Object.keys(timeSeries); // Array of date strings like '2026-06-25'.
        
        const latestDate = dates[0]; // Captures the most recent trading day (e.g., today's or yesterday's close)
        const latestClosePrice = parseFloat(timeSeries[latestDate]["4. close"]);

        for (let date of dates) {
            const data = timeSeries[date];
            
            // Extract prices and volumes safely.
            const open = parseFloat(data["1. open"]);
            const high = parseFloat(data["2. high"]);
            const low = parseFloat(data["3. low"]);
            const close = parseFloat(data["4. close"]);
            const volume = parseInt(data["5. volume"]);

            // 3. Saves it into the Supabase daily_market_data table.
            // If the date already exists for that stock, skip it so there is no duplicated data.
            await pool.query(`
                INSERT INTO daily_market_data (symbol, price_date, open_price, high_price, low_price, close_price, volume)
                VALUES ($1, $2, $3, $4, $5, $6, $7)
                ON CONFLICT (symbol, price_date) DO NOTHING
            `, [symbol, date, open, high, low, close, volume]);

            await pool.query(`
                UPDATE equities 
                SET current_price = $1, updated_at = NOW(), last_updated = NOW() 
                WHERE symbol = $2
            `, [latestClosePrice, symbol]);
        }
        console.log(`Successfully cached historical rows for: ${symbol}`);
        return true;
    } catch (err) {
        console.error(`Historical Sync Error for ${symbol}:`, err.message);
        return false;
    }
}

/**
 * Calculates the Simple Moving Average (SMA) locally using cached data rows.
 * @param {string} symbol - Ticker symbol.
 * @param {number} period - Rolling window size (20 days).
 */
async function calculate_local_SMA(symbol, period = 20) {
    try {
        // 1. Fetch the exact number of recent closing prices required.
        const result = await pool.query(`
            SELECT close_price FROM daily_market_data 
            WHERE symbol = $1 
            ORDER BY price_date DESC 
            LIMIT $2
        `, [symbol, period]);

        // Guard: If we do not have enough data points cached yet, we cannot get an accurate average.
        if (result.rows.length < period) {
            console.log(`Not enough historical rows to calculate ${period}-day SMA for ${symbol}.`);
            return null;
        }

        // 2. Reduce the array to calculate the total sum.
        const sum = result.rows.reduce((acc, row) => acc + parseFloat(row.close_price), 0);
        
        // 3. Calculate and return the standard average.
        const sma = sum / result.rows.length;
        return parseFloat(sma.toFixed(4));
    } catch (err) {
        console.error(`Local SMA calculation failed for ${symbol}:`, err.message);
        return null;
    }
}


/**
 * READ & ANALYSE: Extracts historical stock price bars chronologically
 * and attaches rolling 20-day and 50-day SMA values to each record.
 * @param {string} symbol - Ticker symbol ('TSLA')
 * @returns {Promise<object[]>} Chronological array of daily price bars with indicator calculations.
 */
async function get_historical_timeline_with_indicators(symbol) {
    try {
        // Fetch all historical rows for the symbol, ordered from OLDEST to NEWEST.
        // Ascending order is mandatory so we can compute rolling averages forward through time.
        const result = await pool.query(`
            SELECT price_date, open_price, high_price, low_price, close_price, volume
            FROM daily_market_data
            WHERE symbol = $1
            ORDER BY price_date ASC
        `, [symbol]);

        const rows = result.rows;

        // Map over the timeline array to calculate rolling averages for each day.
        const historicalTimeline = rows.map((currentRow, currentIndex) => {
            const closePrice = parseFloat(currentRow.close_price);

            // 1. Calculate 20-Day SMA for this specific historical index.
            let sma20 = null;
            if (currentIndex >= 19) {
                const slice20 = rows.slice(currentIndex - 19, currentIndex + 1);
                const sum20 = slice20.reduce((acc, row) => acc + parseFloat(row.close_price), 0);
                sma20 = parseFloat((sum20 / 20).toFixed(4));
            }

            // 2. Calculate 50-Day SMA for this specific historical index.
            let sma50 = null;
            if (currentIndex >= 49) {
                const slice50 = rows.slice(currentIndex - 49, currentIndex + 1);
                const sum50 = slice50.reduce((acc, row) => acc + parseFloat(row.close_price), 0);
                sma50 = parseFloat((sum50 / 50).toFixed(4));
            }

            // Return a unified daily market packet containing prices and technical indicators.
            return {
                date: currentRow.price_date.toISOString().split('T')[0],
                close: closePrice,
                sma20: sma20,
                sma50: sma50
            };
        });

        return historicalTimeline;

    } catch (err) {
        console.error(`Error computing indicator timeline for ${symbol}:`, err.message);
        throw err;
    }
}

module.exports = {get_Count,seed_initial_equities,fetch_price,get_tracked_equities,sync_historical_data,
    calculate_local_SMA,get_historical_timeline_with_indicators};