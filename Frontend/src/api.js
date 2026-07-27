import { supabase } from './supabaseClient.js'

// Centralized API helper.
// All requests go through Vite's proxy: /api/* -> http://localhost:3000/*
// (see vite.config.js). When deploying, override with VITE_API_URL env var.

const BASE = import.meta.env.VITE_API_URL || '/api';

async function request(path, options = {}) {
  const {
    data: { session },
  } = await supabase.auth.getSession()

  const headers = new Headers(options.headers || {})

  if (session?.access_token) {
    headers.set('Authorization', `Bearer ${session.access_token}`)
  }

  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers,
  })

  let data;
  try {
    data = await res.json();
  } catch {
    data = {};
  }
  if (!res.ok) {
    const msg = data?.error || data?.message || `Request failed (${res.status})`;
    const err = new Error(msg);
    err.status = res.status;
    err.payload = data;
    throw err;
  }
  return data;
}

// ---------- Endpoints (match backend spec) ----------

export const api = {
  // System init
  init: () => request('/init'),

  // Trading
  buy: (symbol, quantity) =>
    request(`/trade/buy/${encodeURIComponent(symbol)}/${quantity}`),
  sell: (symbol, quantity) =>
    request(`/trade/sell/${encodeURIComponent(symbol)}/${quantity}`),

  getPortfolio: () => request('/portfolio'),

  getTrackedEquities: () => request('/equities'),

  // Historical timeline with SMA20/SMA50
  timeline: (symbol) => request(`/test-timeline/${encodeURIComponent(symbol)}`),

  // Strategy backtest
  backtest: (symbol, strategy = 'sma_crossover') =>
    request(`/backtest/${encodeURIComponent(symbol)}?strategy=${encodeURIComponent(strategy)}`),


  // Raw request helper for the debug panel
  raw: (path) => request(path),
};
