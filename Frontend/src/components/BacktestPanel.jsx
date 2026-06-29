import { useState, useEffect } from 'react';
import { LineChart as LineChartIcon, Play, ListOrdered } from 'lucide-react';
import { api } from '../api.js';
import { fmtMoney, fmtPct, fmtNum, parsePctString, unwrapArray } from '../utils.js';
import HistoricalChart from './HistoricalChart.jsx';


// Normalize timeline response.
function normalizeTimeline(raw) {
  const arr = unwrapArray(raw);
  return arr.map((row) => ({
    date: row.date || '',
    close: Number(row.close),
    sma20: row.sma20 == null ? null : Number(row.sma20),
    sma50: row.sma50 == null ? null : Number(row.sma50),
  }));
}

// Normalize backtest response
function normalizeBacktest(raw) {
  if (!raw) return null;
  return {
    strategy: raw.strategy || '20/50 SMA Crossover',
    ticker: raw.ticker,
    initial: Number(raw.initial_capital) || 10000,
    finalValue: Number(raw.final_value),
    netProfit: Number(raw.net_profit),
    returnPct: parsePctString(raw.return_percentage),
    totalTrades: Number(raw.total_trades) || 0,
    trades: Array.isArray(raw.trades)
      ? raw.trades.map((t) => ({
          type: String(t.type || '').toUpperCase(),
          date: t.date || '',
          price: Number(t.price),
          // trade_p_l only exists on SELL and LIQUIDATE_END
          pnl: t.trade_p_l != null ? Number(t.trade_p_l) : null,
          remainingCash: Number(t.remaining_cash),
        }))
      : [],
  };
}

export default function BacktestPanel() {
  const [symbol, setSymbol] = useState('AAPL');
  const [tickerOptions, setTickerOptions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [warning, setWarning] = useState('');
  const [timeline, setTimeline] = useState([]);
  const [timelineMeta, setTimelineMeta] = useState(null);
  const [result, setResult] = useState(null);


useEffect(() => {
    async function loadLiveTickers() {
      try {
        // Hits your backend route that runs: SELECT symbol FROM equities
        const data = await api.getTrackedEquities(); 
        
        if (data && data.length > 0) {
          // If the API returns an array of objects like [{ symbol: 'AAPL' }, ...]
          const symbolsOnly = data.map(item => typeof item === 'object' ? item.symbol : item);
          setTickerOptions(symbolsOnly);
          setSymbol(symbolsOnly[0]); // Default the selector to the first active database item
        } else {
          // Safe fallback if the table is completely empty
          setTickerOptions(['AAPL', 'TSLA', 'NVDA']);
        }
      } catch (err) {
        console.error("Failed to pull live tickers from database:", err);
        setTickerOptions(['AAPL', 'TSLA', 'NVDA']); // Hardcoded resilience safety net
      }
    }
    loadLiveTickers();
  }, []);

  async function run() {
    setLoading(true);
    setError('');
    setWarning('');
    setResult(null);
    setTimeline([]);
    setTimelineMeta(null);

    // Fetch timeline and backtest in parallel, but handle them independently
    // so one failure doesn't kill the other.
    const [timelineSettled, backtestSettled] = await Promise.allSettled([
      api.timeline(symbol),
      api.backtest(symbol),
    ]);

    if (timelineSettled.status === 'fulfilled') {
      const data = timelineSettled.value;
      setTimeline(normalizeTimeline(data));
      setTimelineMeta({
        ticker: data?.ticker,
        totalBars: data?.total_historical_bars,
      });
    } else {
      setWarning(
        `Couldn't load chart timeline: ${timelineSettled.reason?.message || 'unknown error'}. The chart needs historical data in daily_market_data — your friend may need to run sync_historical_data for ${symbol}.`
      );
    }

    if (backtestSettled.status === 'fulfilled') {
      setResult(normalizeBacktest(backtestSettled.value));
    } else {
      setError(
        `Backtest failed: ${backtestSettled.reason?.message || 'unknown error'}.`
      );
    }
    setLoading(false);
  }

  const returnPositive = result && result.netProfit >= 0;

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
      <div className="mb-1 flex items-center gap-2">
        <LineChartIcon className="h-5 w-5 text-emerald-400" />
        <h2 className="text-lg font-semibold text-white">
          Strategy Backtester — 20/50 SMA Crossover
        </h2>
      </div>
      <p className="mb-5 text-xs text-slate-400">
        Simulates buying on a Golden Cross (SMA 20 ↑ above SMA 50) and selling on a
        Death Cross. Starting with $10,000.
      </p>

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
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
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
      )}

      {timeline.length > 0 && (
        <>
          {timelineMeta && timelineMeta.totalBars > timeline.length && (
            <p className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300">
            </p>
          )}
          <div className="mt-6 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <HistoricalChart data={timeline} />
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
