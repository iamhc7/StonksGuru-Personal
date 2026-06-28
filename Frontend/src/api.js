// Centralized API helper.
// All requests go through Vite's proxy: /api/* -> http://localhost:3000/*
// (see vite.config.js). When deploying, override with VITE_API_URL env var.

const BASE = import.meta.env.VITE_API_URL || '/api';

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, options);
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

// ---------- Endpoints (match friend's backend spec) ----------

export const api = {
  // System init
  init: () => request('/init'),

  // Trading
  buy: (symbol, quantity) =>
    request(`/trade/buy/${encodeURIComponent(symbol)}/${quantity}`),
  sell: (symbol, quantity) =>
    request(`/trade/sell/${encodeURIComponent(symbol)}/${quantity}`),

  // Portfolio — friend's spec mentions "portfolio routes" but didn't list a
  // specific GET endpoint. Trying common patterns; if your friend's route is
  // different, change this line.
  getPortfolio: () => request('/portfolio'),

  // Historical timeline with SMA20/SMA50
  timeline: (symbol) => request(`/test-timeline/${encodeURIComponent(symbol)}`),

  // Strategy backtest
  backtest: (symbol) => request(`/backtest/${encodeURIComponent(symbol)}`),

  // Raw request helper for the debug panel
  raw: (path) => request(path),
};
