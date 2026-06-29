import { useState } from 'react';
import { Bug, ChevronDown, ChevronUp } from 'lucide-react';
import { api } from '../api.js';

const ENDPOINTS = [
  { name: '/init', call: () => api.init() },
  { name: '/portfolio', call: () => api.getPortfolio() },
  { name: '/test-timeline/AAPL', call: () => api.timeline('AAPL') },
  { name: '/backtest/AAPL', call: () => api.backtest('AAPL') },
];

export default function DebugConnection() {
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState({});
  const [running, setRunning] = useState(false);

  async function testAll() {
    setRunning(true);
    const out = {};
    for (const ep of ENDPOINTS) {
      try {
        const data = await ep.call();
        out[ep.name] = { ok: true, data };
      } catch (err) {
        out[ep.name] = { ok: false, error: err.message, status: err.status };
      }
    }
    setResults(out);
    setRunning(false);
  }

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/40 p-4">
      <button
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-300">
          <Bug className="h-4 w-4 text-amber-400" />
          Backend Connection Debugger
          <span className="text-xs font-normal text-slate-500">
            (use this to verify the backend is reachable and check response shapes)
          </span>
        </div>
        {open ? (
          <ChevronUp className="h-4 w-4 text-slate-400" />
        ) : (
          <ChevronDown className="h-4 w-4 text-slate-400" />
        )}
      </button>

      {open && (
        <div className="mt-4 space-y-3">
          <button
            onClick={testAll}
            disabled={running}
            className="rounded-lg bg-amber-500/20 px-4 py-2 text-sm font-semibold text-amber-300 transition hover:bg-amber-500/30 disabled:opacity-50"
          >
            {running ? 'Testing…' : 'Test All Endpoints'}
          </button>

          {Object.entries(results).map(([name, res]) => (
            <details
              key={name}
              className="rounded-lg border border-slate-800 bg-slate-950/60 p-3"
              open
            >
              <summary className="cursor-pointer text-sm">
                <span
                  className={`mr-2 inline-block rounded px-2 py-0.5 text-xs font-bold ${
                    res.ok
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'bg-red-500/15 text-red-400'
                  }`}
                >
                  {res.ok ? 'OK' : `FAIL${res.status ? ' ' + res.status : ''}`}
                </span>
                <code className="text-slate-300">{name}</code>
              </summary>
              <pre className="mt-2 max-h-72 overflow-auto rounded-md bg-black/40 p-2 text-[11px] leading-snug text-slate-300">
                {res.ok
                  ? JSON.stringify(res.data, null, 2)
                  : `Error: ${res.error}`}
              </pre>
            </details>
          ))}
        </div>
      )}
    </section>
  );
}
