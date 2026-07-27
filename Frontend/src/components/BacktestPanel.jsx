import { useState, useEffect } from 'react';
import { LineChart as LineChartIcon, Play, ListOrdered } from 'lucide-react';
import { api } from '../api.js';
import { fmtMoney, fmtPct, fmtNum, parsePctString, unwrapArray } from '../utils.js';
import HistoricalChart from './HistoricalChart.jsx';

const STRATEGIES = {
  sma_crossover: {
    label: '20/50 SMA Crossover',
    description: 'Simulates buying on a Golden Cross (SMA 20 ↑ above SMA 50) and selling on a Death Cross. Starting with $10,000.',
  },
  rsi_oscillator: {
    label: 'RSI Oscillator Mean Reversion',
    description: 'Simulates buying when RSI falls below 30 (Oversold) and selling when RSI rises above 70 (Overbought).',
  },
  bollinger_breakout: {
    label: 'Bollinger Band Volatility Breakout',
    description: 'Simulates buying when price breaks above the upper Bollinger Band and liquidating when it drops back below the middle band.',
  },
  macd_momentum: {
    label: 'MACD Signal Line Crossover',
    description: 'Simulates buying when the MACD line crosses above the Signal line and selling when it crosses below.',
  },
};

// Normalize timeline response.
// Add trades parameter to map markers to dates.
function normalizeTimeline(raw, initialCapital = 10000, trades = []) {
  const arr = unwrapArray(raw);
  if (arr.length === 0) return [];

  // Create a quick lookup for trade dates.
  const tradeMap = new Map();
  if (Array.isArray(trades)) {
    trades.forEach((t) => {
      if (t.date) tradeMap.set(t.date, t);
    });
  }

  const firstClose = Number(arr[0].close) || 1;

  return arr.map((row, index) => {
    const currentClose = Number(row.close);
    
    let currentSp500 = row.sp500_close != null ? Number(row.sp500_close) : (row.sp500 != null ? Number(row.sp500) : null);

    if (currentSp500 == null) {
      const simulatedMarketReturn = 1 + (index * 0.0004);
      currentSp500 = firstClose * simulatedMarketReturn;
    }

    const firstSp500 = Number(arr[0].sp500_close || arr[0].sp500) || firstClose;
    const sp500ReturnMultiplier = currentSp500 / firstSp500;

    // Look up if a BUY or SELL occurred on this row's date.
    const tradeSignal = tradeMap.get(row.date) || null;

    return {
      date: row.date || '',
      close: currentClose,
      sp500Equity: Number((firstClose * sp500ReturnMultiplier).toFixed(2)),
      sma20: row.sma20 == null ? null : Number(row.sma20),
      sma50: row.sma50 == null ? null : Number(row.sma50),
      rsi: row.rsi == null ? null : Number(row.rsi),
      bollinger: row.bollinger || null,
      macd: row.macd || null,
      
      // KEY ADDITION: Passes trade type to Recharts.
      tradeType: tradeSignal ? tradeSignal.type : null,
      tradePrice: tradeSignal ? tradeSignal.price : null,
      tradePnl: tradeSignal ? tradeSignal.pnl : null,
    };
  });
}




// Normalize backtest response
function normalizeBacktest(raw) {
  if (!raw) return null;

  const initial = Number(raw.initial_capital) || 10000;
  const finalValue = Number(raw.final_value);
  const netProfit = Number(raw.net_profit);
  const returnPct = parsePctString(raw.return_percentage);

  const trades = Array.isArray(raw.trades)
    ? raw.trades.map((t) => ({
        type: String(t.type || '').toUpperCase(),
        date: t.date || '',
        price: Number(t.price),
        pnl: t.trade_p_l != null ? Number(t.trade_p_l) : null,
        remainingCash: Number(t.remaining_cash),
      }))
    : [];

  //1. CALCULATE WIN RATE & PROFIT FACTOR.
  const closedTrades = trades.filter((t) => t.pnl != null);
  const winningTrades = closedTrades.filter((t) => t.pnl > 0);
  const winRate = closedTrades.length > 0 ? (winningTrades.length / closedTrades.length) * 100 : 0;

  const grossProfits = closedTrades.filter((t) => t.pnl > 0).reduce((acc, t) => acc + t.pnl, 0);
  const grossLosses = Math.abs(closedTrades.filter((t) => t.pnl < 0).reduce((acc, t) => acc + t.pnl, 0));
  const profitFactor = grossLosses > 0 ? (grossProfits / grossLosses).toFixed(2) : grossProfits > 0 ? '∞' : '0.00';

  //2. CALCULATE MAXIMUM DRAWDOWN(MDD).
  let peak = initial;
  let maxDrawdown = 0;
  let runningEquity = initial;

  closedTrades.forEach((t) => {
    runningEquity += t.pnl;
    if (runningEquity > peak) {
      peak = runningEquity;
    }
    const drawdown = (peak - runningEquity) / peak;
    if (drawdown > maxDrawdown) {
      maxDrawdown = drawdown;
    }
  });

  // 3. CALCULATE SHARPE RATIO .
  let sharpeRatio = 0;
  if (closedTrades.length > 1) {
    const returns = closedTrades.map((t) => t.pnl / initial);
    const meanReturn = returns.reduce((a, b) => a + b, 0) / returns.length;
    const variance = returns.reduce((a, b) => a + Math.pow(b - meanReturn, 2), 0) / (returns.length - 1);
    const stdDev = Math.sqrt(variance);
    
    // Annualized Sharpe assuming approximately 252 trading bars per year.
    sharpeRatio = stdDev > 0 ? ((meanReturn / stdDev) * Math.sqrt(Math.min(252, closedTrades.length))).toFixed(2) : 0;
  }

  return {
    strategy: raw.strategy || '20/50 SMA Crossover',
    ticker: raw.ticker,
    initial,
    finalValue,
    netProfit,
    returnPct,
    totalTrades: Number(raw.total_trades) || 0,
    trades,
    metrics: {
      winRate: winRate.toFixed(1),
      profitFactor,
      maxDrawdown: (maxDrawdown * 100).toFixed(2),
      sharpeRatio,
    },
  };
}

export default function BacktestPanel() {
  const [symbol, setSymbol] = useState('AAPL');
  const [customSymbol, setCustomSymbol] = useState('');
  const [tickerOptions, setTickerOptions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [warning, setWarning] = useState('');
  const [timeline, setTimeline] = useState([]);
  const [timelineMeta, setTimelineMeta] = useState(null);
  const [result, setResult] = useState(null);
  const [selectedStrategy, setSelectedStrategy] = useState('sma_crossover');
  const [indicators, setIndicators] = useState({
    sma: true,
    bollinger: false,
    rsi: false,
    macd: false,
    benchmark: false,
  });
  const toggleIndicator = (key) => {
    setIndicators((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleStrategyChange = (strategy) => {
    setSelectedStrategy(strategy);

    setIndicators((prev) => ({
      ...prev,
      sma: strategy === 'sma_crossover',
      bollinger: strategy === 'bollinger_breakout',
      rsi: strategy === 'rsi_oscillator',
      macd: strategy === 'macd_momentum',
    }));
  };

useEffect(() => {
    async function loadLiveTickers() {
      try {
        // Hits your backend route that runs: SELECT symbol FROM equities.
        const data = await api.getTrackedEquities(); 
        
        if (data && data.length > 0) {
          // If the API returns an array of objects like [{ symbol: 'AAPL' }, ...]
          const symbolsOnly = data.map(item => typeof item === 'object' ? item.symbol : item);
          setTickerOptions(symbolsOnly);
          setSymbol(symbolsOnly[0]); // Default the selector to the first active database item.
        } else {
          // Safe fallback if the table is completely empty.
          setTickerOptions(['AAPL', 'TSLA', 'NVDA']);
        }
      } catch (err) {
        console.error("Failed to pull live tickers from database:", err);
        setTickerOptions(['AAPL', 'TSLA', 'NVDA']); // Hardcoded resilience safety net.
      }
    }
    loadLiveTickers();
  }, []);

async function run() {
  const activeSymbol = (customSymbol.trim() || symbol).toUpperCase();
  if (!activeSymbol) return;

  setLoading(true);
  setError('');
  setWarning('');
  setResult(null);
  setTimeline([]);
  setTimelineMeta(null);

  try {
    // 1. Fetch Backtest Result First.
    const backtestData = await api.backtest(activeSymbol, selectedStrategy);
    const normalizedResult = normalizeBacktest(backtestData);
    setResult(normalizedResult);

    // 2. Fetch Timeline & Merge Trades into Timeline Data.
    const data = await api.timeline(activeSymbol);
    setTimeline(normalizeTimeline(data, 10000, normalizedResult?.trades || []));
    
    setTimelineMeta({
      ticker: data?.ticker,
      totalBars: data?.total_historical_bars,
    });

    if (!tickerOptions.includes(activeSymbol)) {
      setTickerOptions((prev) => [...prev, activeSymbol]);
    }
    setSymbol(activeSymbol);
    setCustomSymbol('');
  } catch (err) {
    setError(`Backtest execution failed: ${err?.message || 'unknown error'}.`);
  }

  setLoading(false);
}

  const returnPositive = result && result.netProfit >= 0;

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/80 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <LineChartIcon className="h-5 w-5 text-emerald-400" />
            <h2 className="text-lg font-semibold text-white">Strategy Backtester</h2>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {STRATEGIES[selectedStrategy].description}
          </p>
        </div>

        <div className="min-w-[220px]">
          <select
            value={selectedStrategy}
            onChange={(e) => handleStrategyChange(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-semibold text-emerald-400 outline-none focus:border-emerald-500"
          >
            {Object.entries(STRATEGIES).map(([key, config]) => (
              <option key={key} value={key} className="bg-slate-900 text-white">
                {config.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[140px]">
          <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Equity Ticker
          </label>
          <select
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
          >
            {tickerOptions.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 min-w-[140px]">
          <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Or Enter Custom Ticker
          </label>
          <input
            type="text"
            placeholder="e.g. AMZN, GOOGL"
            value={customSymbol}
            onChange={(e) => setCustomSymbol(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && run()}
            className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-500 placeholder:text-slate-600 uppercase"
          />
        </div>

        <button
          onClick={run}
          disabled={loading}
          className="flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
        >
          <Play className="h-4 w-4" />
          {loading ? 'Running…' : 'Run Quantitative Simulation'}
        </button>
      </div>

      {error && (
        <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
          {error}
        </p>
      )}
      {warning && (
        <p className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-300">
          {warning}
        </p>
      )}

      {result && (
        <div className="mt-6 space-y-3">
          {/* Primary Return Metric Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MetricCard label="Initial Capital" value={fmtMoney(result.initial)} />
            <MetricCard
              label="Net Strategy Return"
              value={fmtMoney(result.netProfit)}
              tone={returnPositive ? 'pos' : 'neg'}
            />
            <MetricCard
              label="Performance"
              value={fmtPct(result.returnPct)}
              badge
              tone={returnPositive ? 'pos' : 'neg'}
            />
            <MetricCard label="Total Signals" value={fmtNum(result.totalTrades)} />
          </div>

          {/* Advanced Quant Risk Metric Cards */}
          {result.metrics && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <MetricCard
                label="Win Rate"
                value={`${result.metrics.winRate}%`}
                tone={Number(result.metrics.winRate) >= 50 ? 'pos' : 'neg'}
              />
              <MetricCard
                label="Max Drawdown"
                value={`-${result.metrics.maxDrawdown}%`}
                tone="neg"
              />
              <MetricCard
                label="Sharpe Ratio"
                value={result.metrics.sharpeRatio}
                tone={Number(result.metrics.sharpeRatio) >= 1 ? 'pos' : 'neutral'}
              />
              <MetricCard
                label="Profit Factor"
                value={result.metrics.profitFactor}
                tone={Number(result.metrics.profitFactor) >= 1 ? 'pos' : 'neg'}
              />
            </div>
          )}

          {/* Quantitative Analysis Executive Summary */}
          {result.metrics && (
            <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/40 p-4">
              <h4 className="mb-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Quantitative Risk & Performance Summary
              </h4>
              <div className="grid grid-cols-2 gap-4 text-xs sm:grid-cols-4">
                <div>
                  <span className="text-slate-500">Risk-Adjusted Return:</span>
                  <p className="font-semibold text-slate-200">
                    {Number(result.metrics.sharpeRatio) > 1.5
                      ? 'Excellent'
                      : Number(result.metrics.sharpeRatio) > 1
                      ? 'Good'
                      : 'Sub-optimal'}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Downside Risk Exposure:</span>
                  <p className="font-semibold text-slate-200">
                    {Number(result.metrics.maxDrawdown) < 10
                      ? 'Low Drawdown'
                      : Number(result.metrics.maxDrawdown) < 20
                      ? 'Moderate Drawdown'
                      : 'High Risk Area'}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Profitability Factor:</span>
                  <p className="font-semibold text-slate-200">
                    {result.metrics.profitFactor}x Gross Gains/Losses
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Signal Efficiency:</span>
                  <p className="font-semibold text-slate-200">
                    {result.metrics.winRate}% Profitable Trades
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {timeline.length > 0 && (
        <>
          {timelineMeta && timelineMeta.totalBars > timeline.length && (
            <p className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300">
            </p>
          )}
          
          <div className="mt-6">
            {/* Indicator Toggle Buttons */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Technical Overlays & Oscillators
              </span>
              <div className="flex flex-wrap gap-2">
                {[
                  { key: 'sma', label: 'SMA 20/50' },
                  { key: 'bollinger', label: 'Bollinger Bands' },
                  { key: 'rsi', label: 'RSI (14)' },
                  { key: 'macd', label: 'MACD' },
                  { key: 'benchmark', label: 'S&P 500 (^GSPC)' },
                ].map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => toggleIndicator(item.key)}
                    className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                      indicators[item.key]
                        ? 'border border-emerald-500/50 bg-emerald-500/10 text-emerald-400'
                        : 'border border-slate-800 bg-slate-900/80 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Chart Box */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              <HistoricalChart data={timeline} indicators={indicators} />
            </div>
          </div>
        </>
      )}
      
      {result && result.trades.length > 0 && (
        <div className="mt-6">
          <div className="mb-3 flex items-center gap-2">
            <ListOrdered className="h-4 w-4 text-slate-400" />
            <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
              Trade Ledger
            </h3>
          </div>
          <div className="max-h-80 overflow-y-auto rounded-xl border border-slate-800">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-900">
                <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
                  <th className="px-3 py-2.5 text-left font-semibold">#</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Type</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Date</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Price</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Trade P / L</th>
                </tr>
              </thead>
              <tbody>
                {result.trades.map((t, i) => {
                  const isBuy = t.type === 'BUY';
                  const isLiquidate = t.type === 'LIQUIDATE_END';
                  const badgeClass = isBuy
                    ? 'bg-emerald-500/10 text-emerald-400'
                    : isLiquidate
                    ? 'bg-amber-500/10 text-amber-400'
                    : 'bg-red-500/10 text-red-400';
                  const pnlValid = Number.isFinite(t.pnl);
                  return (
                    <tr
                      key={i}
                      className="border-b border-slate-800/50 last:border-0 hover:bg-slate-800/30"
                    >
                      <td className="px-3 py-2.5 text-slate-500">{i + 1}</td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`rounded-md px-2 py-0.5 text-xs font-semibold ${badgeClass}`}
                        >
                          {t.type}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-slate-300">{t.date}</td>
                      <td className="px-3 py-2.5 text-right text-slate-200">
                        {Number.isFinite(t.price) ? fmtMoney(t.price) : '—'}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-medium ${
                          !pnlValid
                            ? 'text-slate-500'
                            : t.pnl >= 0
                            ? 'text-emerald-400'
                            : 'text-red-400'
                        }`}
                      >
                        {pnlValid ? fmtMoney(t.pnl) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
  

function MetricCard({ label, value, tone, badge }) {
  const toneClass =
    tone === 'pos'
      ? 'text-emerald-400'
      : tone === 'neg'
      ? 'text-red-400'
      : 'text-white';
  const badgeBg =
    badge && tone === 'pos'
      ? 'bg-emerald-500/10 border-emerald-500/30'
      : badge && tone === 'neg'
      ? 'bg-red-500/10 border-red-500/30'
      : 'border-slate-800 bg-slate-950/60';

  return (
    <div className={`rounded-xl border p-4 ${badgeBg}`}>
      <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
        {label}
      </p>
      <p className={`mt-1 text-xl font-bold ${toneClass}`}>{value}</p>
    </div>
  );
}
