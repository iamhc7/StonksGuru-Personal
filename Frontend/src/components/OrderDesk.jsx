import { useState } from 'react';
import { ArrowUpCircle, ArrowDownCircle, Search } from 'lucide-react';
import { api } from '../api.js';
import { fmtMoney } from '../utils.js';
import Modal from './Modal.jsx';

export default function OrderDesk({ onTradeSuccess }) {
  const [symbol, setSymbol] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [modal, setModal] = useState({
    open: false,
    kind: 'success',
    title: '',
    message: '',
  });

  function closeModal() {
    setModal((m) => ({ ...m, open: false }));
  }

  async function placeOrder(side) {
    const sym = symbol.trim().toUpperCase();
    if (!sym) {
      setModal({
        open: true,
        kind: 'error',
        title: 'Missing Ticker',
        message: 'Enter a stock symbol first (e.g. AAPL).',
      });
      return;
    }
    if (!quantity || quantity < 1) {
      setModal({
        open: true,
        kind: 'error',
        title: 'Invalid Quantity',
        message: 'Quantity must be a positive whole number.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const res =
        side === 'buy'
          ? await api.buy(sym, quantity)
          : await api.sell(sym, quantity);

      // Friend's response shape:
      //   { success: true, message: "...", totalCost: 371.00 } for buy
      //   { success: true, message: "...", totalCredit: 392.20 } for sell
      const amount = res?.totalCost ?? res?.totalCredit;
      const detail =
        amount != null ? ` (${fmtMoney(amount)})` : '';

      setModal({
        open: true,
        kind: 'success',
        title: 'Order Filled',
        message: `${res?.message || `${side === 'buy' ? 'Bought' : 'Sold'} ${quantity} ${sym}`}${detail}`,
      });
      if (onTradeSuccess) onTradeSuccess();
    } catch (err) {
      // Friend returns { success: false, error: "Insufficient funds..." } with HTTP 400
      // api.js converts this into a thrown Error with err.message = the error string.
      setModal({
        open: true,
        kind: 'error',
        title: side === 'buy' ? 'Buy Order Failed' : 'Sell Order Failed',
        message: err.message || 'Something went wrong. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <h2 className="text-lg font-semibold text-white">Order Desk</h2>
        <p className="mt-1 text-xs text-slate-400">
          Place simulated buy and sell orders at current market price.
        </p>

        <div className="mt-5 space-y-4">
          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Ticker
            </label>
            <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3 focus-within:border-emerald-500">
              <Search className="h-4 w-4 text-slate-500" />
              <input
                value={symbol}
                onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                placeholder="e.g. AAPL, TSLA, NVDA"
                className="w-full bg-transparent py-2.5 text-sm text-white outline-none placeholder:text-slate-500"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Quantity
            </label>
            <input
              type="number"
              min="1"
              step="1"
              value={quantity}
              onChange={(e) => setQuantity(parseInt(e.target.value, 10) || 1)}
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2">
            <button
              onClick={() => placeOrder('buy')}
              disabled={submitting}
              className="flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              <ArrowUpCircle className="h-4 w-4" />
              Place Buy Order
            </button>
            <button
              onClick={() => placeOrder('sell')}
              disabled={submitting}
              className="flex items-center justify-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 font-semibold text-red-300 transition hover:bg-red-500/20 disabled:opacity-50"
            >
              <ArrowDownCircle className="h-4 w-4" />
              Place Sell Order
            </button>
          </div>
        </div>
      </section>

      <Modal
        open={modal.open}
        kind={modal.kind}
        title={modal.title}
        message={modal.message}
        onClose={closeModal}
      />
    </>
  );
}
