import { useEffect, useState, useCallback } from 'react';
import PortfolioHeader from './components/PortfolioHeader.jsx';
import AssetsTable from './components/AssetsTable.jsx';
import OrderDesk from './components/OrderDesk.jsx';
import BacktestPanel from './components/BacktestPanel.jsx';
import { api } from './api.js';

export default function App() {
  const [portfolio, setPortfolio] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadPortfolio = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.getPortfolio();
      setPortfolio(data);
    } catch {
      setError('Portfolio data is temporarily unavailable.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        await api.init();
      } catch {
        // silent
      }
      await loadPortfolio();
    })();
  }, [loadPortfolio]);

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:py-10">
      <PortfolioHeader
        portfolio={portfolio}
        loading={loading}
        error={error}
        onRefresh={loadPortfolio}
      />

      <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
        <OrderDesk onTradeSuccess={loadPortfolio} />
        <AssetsTable portfolio={portfolio} loading={loading} />
      </div>

      <div className="mt-6">
        <BacktestPanel />
      </div>

      <footer className="mt-10 text-center text-xs text-slate-600">
        StonksGuru
      </footer>
    </main>
  );
}
