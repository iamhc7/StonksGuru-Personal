import { Wallet, TrendingUp, RefreshCw } from 'lucide-react';
import { fmtMoney } from '../utils.js';

export default function PortfolioHeader({ portfolio, loading, error, onRefresh }) {
  const cash = portfolio?.cash;
  const totalValue = portfolio?.total_value;

  return (
    <section className="rounded-2xl border border-violet-500/20 bg-gradient-to-br from-slate-900 to-slate-900/60 p-6 shadow-lg">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-400">
            Beginner Trading Simulator
          </p>
          <h1 className="mt-1 text-4xl font-extrabold tracking-tight text-white">
            Stonks<span className="text-emerald-400">Guru</span>
          </h1>
        </div>
        <button
          onClick={onRefresh}
          disabled={loading}
          className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/60 px-3 py-2 text-sm text-slate-300 transition hover:border-emerald-500/50 hover:text-white disabled:opacity-50"
          title="Refresh portfolio"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <p className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-300">
          ⚠ {error}
        </p>
      )}

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <StatCard
          icon={<TrendingUp className="h-5 w-5 text-emerald-400" />}
          label="Net Portfolio Value"
          value={loading && totalValue == null ? '…' : fmtMoney(totalValue)}
          accent="emerald"
        />
        <StatCard
          icon={<Wallet className="h-5 w-5 text-violet-400" />}
          label="Available Buying Power"
          value={loading && cash == null ? '…' : fmtMoney(cash)}
          accent="violet"
        />
      </div>
    </section>
  );
}

function StatCard({ icon, label, value, accent }) {
  const accents = {
    emerald: 'border-emerald-500/20 bg-emerald-500/5',
    violet: 'border-violet-500/20 bg-violet-500/5',
  };
  return (
    <div className={`rounded-xl border p-4 ${accents[accent] || ''}`}>
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
        {icon}
        {label}
      </div>
      <p className="mt-2 text-3xl font-bold text-white">{value}</p>
    </div>
  );
}
