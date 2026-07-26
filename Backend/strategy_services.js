const equitiesServices = require('./equities_services');

/**
 * Universal Backtest Engine: Simulates quantitative strategies over a historical timeline array.
 * @param {string} symbol - Ticker symbol to test ('TSLA').
 * @param {string} strategyType - Strategy key ('sma_crossover', 'rsi_oscillator', 'bollinger_breakout', 'macd_momentum').
 * @param {number} startingCapital - Hypothetical sandbox starting cash balance (10000).
 * @returns {Promise<object>} Backtest performance report containing trades summary and final P/L.
 */
async function run_backtest(symbol, strategyType = 'sma_crossover', startingCapital = 10000) {
    const formattedSymbol = symbol.toUpperCase();
    await equitiesServices.sync_historical_data(formattedSymbol);
    
    // 1. Fetch chronological indicator timeline array.
    const timeline = await equitiesServices.get_historical_timeline_with_indicators(formattedSymbol);
    if (!timeline || timeline.length === 0) {
        throw new Error(`No historical timeline available for ticker: ${formattedSymbol}`);
    }

    let cash = startingCapital;
    let sharesOwned = 0;
    let positionOpen = false;
    let entryPrice = 0;
    const tradesLog = [];

    // Map strategy key to readable display name.
    const strategyNames = {
        sma_crossover: '20/50 SMA Crossover',
        rsi_oscillator: 'RSI Oscillator Mean Reversion',
        bollinger_breakout: 'Bollinger Band Volatility Breakout',
        macd_momentum: 'MACD Signal Line Crossover'
    };

    // 2. Loop forward through time day by day.
    for (let i = 1; i < timeline.length; i++) {
        const prevDay = timeline[i - 1];
        const currentDay = timeline[i];

        let buySignal = false;
        let sellSignal = false;

        // Determine Buy/Sell signals based on strategyType.
        switch (strategyType) {
            case 'rsi_oscillator':
                if (currentDay.rsi && prevDay.rsi) {
                    // BUY: RSI drops into Oversold (< 30).
                    buySignal = !positionOpen && prevDay.rsi >= 30 && currentDay.rsi < 30;
                    // SELL: RSI climbs into Overbought (> 70).
                    sellSignal = positionOpen && prevDay.rsi <= 70 && currentDay.rsi > 70;
                }
                break;

            case 'bollinger_breakout':
                if (currentDay.bollinger && prevDay.bollinger) {
                    // BUY: Price breaks ABOVE upper band.
                    buySignal = !positionOpen && currentDay.close > currentDay.bollinger.upper;
                    // SELL: Price drops back BELOW middle band (20 SMA).
                    sellSignal = positionOpen && currentDay.close < currentDay.bollinger.middle;
                }
                break;

            case 'macd_momentum':
                if (currentDay.macd && prevDay.macd) {
                    // BUY: MACD Line crosses ABOVE Signal Line.
                    buySignal = !positionOpen && prevDay.macd.MACD <= prevDay.macd.signal && currentDay.macd.MACD > currentDay.macd.signal;
                    // SELL: MACD Line crosses BELOW Signal Line.
                    sellSignal = positionOpen && prevDay.macd.MACD >= prevDay.macd.signal && currentDay.macd.MACD < currentDay.macd.signal;
                }
                break;

            case 'sma_crossover':
            default:
                if (prevDay.sma50 && currentDay.sma50) {
                    // BUY: Fast line crosses ABOVE slow line (Golden Cross).
                    buySignal = !positionOpen && prevDay.sma20 <= prevDay.sma50 && currentDay.sma20 > currentDay.sma50;
                    // SELL: Fast line crosses BELOW slow line (Death Cross).
                    sellSignal = positionOpen && prevDay.sma20 >= prevDay.sma50 && currentDay.sma20 < currentDay.sma50;
                }
                break;
        }

        // Execute Buy Trade.
        if (buySignal) {
            sharesOwned = Math.floor(cash / currentDay.close);
            if (sharesOwned > 0) {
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
        }

        // Execute Sell Trade.
        if (sellSignal && positionOpen) {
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

    // 3. Final Liquidate Guard.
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
        strategy: strategyNames[strategyType] || 'Quantitative Strategy',
        strategy_key: strategyType,
        ticker: formattedSymbol,
        initial_capital: startingCapital,
        final_value: parseFloat(cash.toFixed(2)),
        net_profit: parseFloat(finalNetProfit.toFixed(2)),
        return_percentage: parseFloat(returnPercentage.toFixed(2)) + '%',
        total_trades: tradesLog.length,
        trades: tradesLog
    };
}

// Keep backwards-compatibility alias for run_crossover_backtest.
async function run_crossover_backtest(symbol, startingCapital = 10000) {
    return run_backtest(symbol, 'sma_crossover', startingCapital);
}

module.exports = { run_backtest, run_crossover_backtest };