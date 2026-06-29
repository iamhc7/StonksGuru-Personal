import { Briefcase } from 'lucide-react';
import { fmtMoney, fmtNum } from '../utils.js';

export default function AssetsTable({ portfolio, loading }) {
  const holdings = portfolio?.holdings || [];

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
      <div className="mb-4 flex items-center gap-2">
        <Briefcase className="h-5 w-5 text-emerald-400" />
        <h2 className="text-lg font-semibold text-white">Owned Assets</h2>
      </div>

      {loading && holdings.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-400">Loading…</p>
      ) : holdings.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-400">
          No assets yet. Place a buy order to get started.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
                <th className="pb-3 pr-3 text-left font-semibold">Ticker</th>
                <th className="pb-3 pr-3 text-right font-semibold">Shares</th>
                <th className="pb-3 text-right font-semibold">Total Value</th>
              </tr>
            </thead>
            <tbody>
              {holdings.map((h, i) => (
                <tr
                  key={(h.symbol || '') + i}
                  className="border-b border-slate-800/50 last:border-0 hover:bg-slate-800/30"
                >
                  <td className="py-3 pr-3 font-semibold text-white">
                    {h.symbol || '—'}
                  </td>
                  <td className="py-3 pr-3 text-right text-slate-200">
                    {fmtNum(h.shares)}
                  </td>
                  <td className="py-3 text-right text-slate-200">
                    {fmtMoney(h.total_value)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
