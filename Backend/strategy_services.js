const equitiesServices = require('./equities_services');

/**
 * BACKTEST ENGINE: Simulates a 20/50 SMA Crossover strategy over a historical timeline array.
 * @param {string} symbol - Ticker symbol to test ('TSLA').
 * @param {number} startingCapital - Hypothetical sandbox starting cash balance (10000).
 * @returns {Promise<object>} Backtest performance report containing trades summary and final P/L.
 */
async function run_crossover_backtest(symbol, startingCapital = 10000) {
    // 1. Fetch our chronological indicator timeline array.
    const timeline = await equitiesServices.get_historical_timeline_with_indicators(symbol);
    
    let cash = startingCapital;
    let sharesOwned = 0;
    let positionOpen = false;
    let entryPrice = 0;
    const tradesLog = [];

    // 2. Loop forward through time day-by-day (starting from index 1 so we can compare to the previous day).
    for (let i = 1; i < timeline.length; i++) {
        const prevDay = timeline[i - 1];
        const currentDay = timeline[i];

        // Skip calculations if the 50-day SMA not available yet.
        if (!prevDay.sma50 || !currentDay.sma50) continue;

        // Condition A: Fast line crosses ABOVE slow line -> BUY SIGNAL (Golden Cross).
        const currentIsAbove = currentDay.sma20 > currentDay.sma50;
        const prevWasBelow = prevDay.sma20 <= prevDay.sma50;

        if (!positionOpen && currentIsAbove && prevWasBelow) {
            // Simulate buying as many whole shares as our cash allows.
            sharesOwned = Math.floor(cash / currentDay.close);
            const totalCost = sharesOwned * currentDay.close;
            cash -= totalCost;
            entryPrice = currentDay.close;
            positionOpen = true;

            tradesLog.push({
                type: 'BUY',
                date: currentDay.date,
                price: currentDay.close,
                remaining_cash: parseFloat(cash.toFixed(2))
            });
        }

        // Condition B: Fast line crosses BELOW slow line -> SELL SIGNAL (Death Cross).
        const currentIsBelow = currentDay.sma20 < currentDay.sma50;
        const prevWasAbove = prevDay.sma20 >= prevDay.sma50;

        if (positionOpen && currentIsBelow && prevWasAbove) {
            // Liquidate all shares at today's closing price.
            const totalCredit = sharesOwned * currentDay.close;
            cash += totalCredit;
            const profitOrLoss = (currentDay.close - entryPrice) * sharesOwned;
            
            tradesLog.push({
                type: 'SELL',
                date: currentDay.date,
                price: currentDay.close,
                trade_p_l: parseFloat(profitOrLoss.toFixed(2)),
                remaining_cash: parseFloat(cash.toFixed(2))
            });

            sharesOwned = 0;
            positionOpen = false;
        }
    }

    // 3. Final Liquidate Guard: If a trade is still open on the final day, forcefully sell it to capture final value.
    if (positionOpen) {
        const finalDay = timeline[timeline.length - 1];
        const totalCredit = sharesOwned * finalDay.close;
        cash += totalCredit;
        const profitOrLoss = (finalDay.close - entryPrice) * sharesOwned;

        tradesLog.push({
            type: 'LIQUIDATE_END',
            date: finalDay.date,
            price: finalDay.close,
            trade_p_l: parseFloat(profitOrLoss.toFixed(2)),
            remaining_cash: parseFloat(cash.toFixed(2))
        });
    }

    // Calculate final metrics summary.
    const finalNetProfit = cash - startingCapital;
    const returnPercentage = (finalNetProfit / startingCapital) * 100;

    return {
        strategy: '20/50 SMA Crossover',
        ticker: symbol,
        initial_capital: startingCapital,
        final_value: parseFloat(cash.toFixed(2)),
        net_profit: parseFloat(finalNetProfit.toFixed(2)),
        return_percentage: parseFloat(returnPercentage.toFixed(2)) + '%',
        total_trades: tradesLog.length,
        trades: tradesLog
    };
}

module.exports = { run_crossover_backtest };