// Defensive formatters + field accessors.

export function fmtMoney(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '—';
  return v.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function fmtPct(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '—';
  return `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`;
}

export function fmtNum(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '—';
  return v.toLocaleString('en-US');
}

// The backend returns return_percentage as a STRING with "%" appended,
// e.g. "-12.24%". This strips the % and returns a number.
export function parsePctString(s) {
  if (typeof s === 'number') return s;
  if (typeof s !== 'string') return NaN;
  return parseFloat(s.replace('%', '').trim());
}

export function pick(obj, ...candidates) {
  if (!obj) return undefined;
  for (const c of candidates) {
    if (obj[c] !== undefined && obj[c] !== null) return obj[c];
  }
  return undefined;
}

export function unwrapArray(res) {
  if (Array.isArray(res)) return res;
  if (!res) return [];
  return (
    res.latest_sample_analysis ||
    res.timeline ||
    res.data ||
    res.results ||
    res.trades ||
    res.holdings ||
    []
  );
}
