import { useCallback, useEffect, useState } from 'react'
import PortfolioHeader from './components/PortfolioHeader.jsx'
import AssetsTable from './components/AssetsTable.jsx'
import OrderDesk from './components/OrderDesk.jsx'
import BacktestPanel from './components/BacktestPanel.jsx'
import AuthForm from './components/AuthForm.jsx'
import { api } from './api.js'
import { supabase } from './supabaseClient.js'

export default function App() {
  const [session, setSession] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [portfolio, setPortfolio] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadPortfolio = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const data = await api.getPortfolio()
      setPortfolio(data)
    } catch {
      setError('Portfolio data is temporarily unavailable.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setAuthLoading(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setAuthLoading(false)
    })

    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) {
      setPortfolio(null)
      return
    }

    const initialiseDashboard = async () => {
      try {
        await api.init()
      } catch {
        // Initialisation failure should not block the dashboard.
      }

      await loadPortfolio()
    }

    initialiseDashboard()
  }, [session, loadPortfolio])

  const handleSignOut = async () => {
    await supabase.auth.signOut()
  }

  if (authLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center text-slate-300">
        Checking your session...
      </main>
    )
  }

  if (!session) {
    return <AuthForm />
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:py-10">
      <div className="mb-4 flex items-center justify-between gap-4">
        <p className="truncate text-sm text-slate-400">
          Signed in as {session.user.email}
        </p>

        <button
          type="button"
          onClick={handleSignOut}
          className="rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:border-slate-500 hover:text-white"
        >
          Sign Out
        </button>
      </div>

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
  )
}
