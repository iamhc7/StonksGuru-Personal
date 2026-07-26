const pool = require("./db");
const axios = require("axios");
require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');
const YahooFinance = require('yahoo-finance2').default; 
const yahooFinance = new YahooFinance(); 
const { RSI, BollingerBands, MACD } = require('technicalindicators');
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
                
                const quote = response.data?.["Global Quote"];

                if (quote && quote["05. price"]) {
                    freshPrice = parseFloat(quote["05. price"]);
                    console.log(` Alpha Vantage Price for ${formattedSymbol}: $${freshPrice}`);
                } else {
                    console.warn(`Alpha Vantage limit hit or empty quote for ${formattedSymbol}.`);
                }
            } catch (avErr) {
                console.warn(`Alpha Vantage request failed: ${avErr.message}`);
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
                .upsert({ 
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
    const formattedSymbol = symbol.toUpperCase();
    try {
        // 1. Ensure the parent stock row exists in 'equities'.
        await pool.query(`
            INSERT INTO equities (symbol, company_name, current_price)
            VALUES ($1, $2, $3)
            ON CONFLICT (symbol) DO NOTHING;
        `, [formattedSymbol, `${formattedSymbol} Corporation`, 0.00]);

        let historicalBars = [];

        // 2. Attempt Alpha Vantage fetch first.
        if (process.env.API_KEY) {
            try {
                const url = `https://www.alphavantage.co/query?function=TIME_SERIES_DAILY&symbol=${formattedSymbol}&apikey=${process.env.API_KEY}`;
                const response = await axios.get(url);
                const timeSeries = response.data["Time Series (Daily)"];

                if (timeSeries) {
                    historicalBars = Object.keys(timeSeries).map(date => ({
                        date,
                        open: parseFloat(timeSeries[date]["1. open"]),
                        high: parseFloat(timeSeries[date]["2. high"]),
                        low: parseFloat(timeSeries[date]["3. low"]),
                        close: parseFloat(timeSeries[date]["4. close"]),
                        volume: parseInt(timeSeries[date]["5. volume"])
                    }));
                }
            } catch (avErr) {
                console.warn(`Alpha Vantage historical sync failed for ${formattedSymbol}: ${avErr.message}`);
            }
        }

        // 3. Fallback to Yahoo Finance if Alpha Vantage returned no data.
        if (historicalBars.length === 0) {
            console.log(`Falling back to Yahoo Finance historical data for ${formattedSymbol}...`);
            const endDate = new Date();
            const startDate = new Date();
            startDate.setDate(endDate.getDate() - 150); // Get approximately 100+ trading days.

            const yfResults = await yahooFinance.historical(formattedSymbol, {
                period1: startDate,
                period2: endDate,
                interval: '1d'
            });

            if (yfResults && yfResults.length > 0) {
                historicalBars = yfResults.map(bar => ({
                    date: bar.date.toISOString().split('T')[0],
                    open: bar.open || bar.close,
                    high: bar.high || bar.close,
                    low: bar.low || bar.close,
                    close: bar.close,
                    volume: bar.volume || 0
                }));
            }
        }

        if (historicalBars.length === 0) {
            throw new Error(`Could not retrieve historical data for ${formattedSymbol} from any provider.`);
        }

        // 4. Save historical bars into Supabase database.
        const latestBar = historicalBars[0];

        for (let bar of historicalBars) {
            await pool.query(`
                INSERT INTO daily_market_data (symbol, price_date, open_price, high_price, low_price, close_price, volume)
                VALUES ($1, $2, $3, $4, $5, $6, $7)
                ON CONFLICT (symbol, price_date) DO NOTHING
            `, [formattedSymbol, bar.date, bar.open, bar.high, bar.low, bar.close, bar.volume]);
        }

        // 5. Update current price with latest close.
        await pool.query(`
            UPDATE equities 
            SET current_price = $1, updated_at = NOW(), last_updated = NOW() 
            WHERE symbol = $2
        `, [latestBar.close, formattedSymbol]);

        // Also update Supabase equities table cache.
        await supabase
            .from('equities')
            .upsert({
                symbol: formattedSymbol,
                company_name: `${formattedSymbol} Corporation`,
                current_price: latestBar.close,
                updated_at: new Date().toISOString()
            }, { onConflict: 'symbol' });

        console.log(`Successfully synced historical rows & updated equities table for: ${formattedSymbol}`);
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
 * and attaches rolling SMAs, RSI, Bollinger Bands, and MACD indicators.
 * @param {string} symbol - Ticker symbol ('TSLA').
 * @returns {Promise<object[]>} Chronological array of daily price bars with indicator calculations.
 */
async function get_historical_timeline_with_indicators(symbol) {
  try {
    const result = await pool.query(`
      SELECT price_date, open_price, high_price, low_price, close_price, volume
      FROM daily_market_data
      WHERE symbol = $1
      ORDER BY price_date ASC
    `, [symbol]);

    const rows = result.rows;
    if (!rows || rows.length === 0) return [];

    const closePrices = rows.map(r => parseFloat(r.close_price));

    // Calculate indicator series
    const rsiValues = RSI.calculate({ values: closePrices, period: 14 }) || [];
    const bbValues = BollingerBands.calculate({ period: 20, stdDev: 2, values: closePrices }) || [];
    const macdValues = MACD.calculate({
      values: closePrices,
      fastPeriod: 12,
      slowPeriod: 26,
      signalPeriod: 9,
      SimpleMAOscillator: false,
      SimpleMASignal: false
    }) || [];

    return rows.map((currentRow, currentIndex) => {
      const closePrice = parseFloat(currentRow.close_price);

      // 20-Day SMA
      let sma20 = null;
      if (currentIndex >= 19) {
        const slice20 = rows.slice(currentIndex - 19, currentIndex + 1);
        const sum20 = slice20.reduce((acc, r) => acc + parseFloat(r.close_price), 0);
        sma20 = parseFloat((sum20 / 20).toFixed(4));
      }

      // 50-Day SMA
      let sma50 = null;
      if (currentIndex >= 49) {
        const slice50 = rows.slice(currentIndex - 49, currentIndex + 1);
        const sum50 = slice50.reduce((acc, r) => acc + parseFloat(r.close_price), 0);
        sma50 = parseFloat((sum50 / 50).toFixed(4));
      }

      // RSI (Offset is 14)
      const rsiIdx = currentIndex - 14;
      const rsiVal = (rsiIdx >= 0 && rsiValues[rsiIdx] !== undefined) ? rsiValues[rsiIdx] : null;
      const rsi = rsiVal !== null ? parseFloat(Number(rsiVal).toFixed(2)) : null;

      // Bollinger Bands (Offset is 19)
      const bbIdx = currentIndex - 19;
      const bbObj = (bbIdx >= 0 && bbValues[bbIdx]) ? bbValues[bbIdx] : null;
      const bollinger = bbObj ? {
        upper: parseFloat(Number(bbObj.upper).toFixed(2)),
        middle: parseFloat(Number(bbObj.middle).toFixed(2)),
        lower: parseFloat(Number(bbObj.lower).toFixed(2))
      } : null;

      // MACD (Offset is 25 for 26 EMA slowPeriod)
      const macdIdx = currentIndex - 25;
      const macdObj = (macdIdx >= 0 && macdValues[macdIdx]) ? macdValues[macdIdx] : null;
      const macd = macdObj ? {
        MACD: parseFloat(Number(macdObj.MACD).toFixed(4)),
        signal: parseFloat(Number(macdObj.signal).toFixed(4)),
        histogram: parseFloat(Number(macdObj.histogram).toFixed(4))
      } : null;

      // Safe Date parsing
      let formattedDate = '';
      if (currentRow.price_date) {
        formattedDate = typeof currentRow.price_date === 'string'
          ? currentRow.price_date.split('T')[0]
          : new Date(currentRow.price_date).toISOString().split('T')[0];
      }

      return {
        date: formattedDate,
        close: closePrice,
        sma20,
        sma50,
        rsi,
        bollinger,
        macd
      };
    });

  } catch (err) {
    console.error(`Error computing indicator timeline for ${symbol}:`, err);
    throw err;
  }
}

async function seedSP500Benchmark() {
  try {
    console.log('Fetching SPY historical data...');
    
    // Fetch historical daily data for SPY.
    const results = await yahooFinance.historical('SPY', {
      period1: '2022-01-01',
      period2: new Date().toISOString().split('T')[0],
      interval: '1d',
    });

    for (const row of results) {
      const dateStr = row.date.toISOString().split('T')[0];
      const closePrice = row.close;

      await db.query(
        `INSERT INTO benchmark_prices (symbol, date, close)
         VALUES ('SPY', $1, $2)
         ON CONFLICT (date) DO UPDATE SET close = EXCLUDED.close`,
        [dateStr, closePrice]
      );
    }
    console.log(`Successfully seeded ${results.length} SPY benchmark rows!`);
  } catch (err) {
    console.error('Failed to seed benchmark data:', err);
  }
}

module.exports = {get_Count,seed_initial_equities,fetch_price,get_tracked_equities,sync_historical_data,
    calculate_local_SMA,get_historical_timeline_with_indicators,seedSP500Benchmark};