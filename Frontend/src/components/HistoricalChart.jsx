import {
  ComposedChart,
  LineChart,
  Line,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
} from 'recharts';

// 1. High-precision trade signal marker anchored directly to (cx, cy)
const TradeMarker = (props) => {
  const { cx, cy, payload } = props;
  if (!payload || !payload.tradeType) return null;

  const isBuy = payload.tradeType === 'BUY';
  const isLiquidate = payload.tradeType === 'LIQUIDATE_END';

  // --- BUY MARKER (Green ▲ anchored above node) ---
  if (isBuy) {
    return (
      <g>
        {/* Vertical anchor line hitting exact price point */}
        <line x1={cx} y1={cy} x2={cx} y2={cy - 28} stroke="#10b981" strokeWidth="1.5" strokeDasharray="2 2" />
        
        {/* Precision Node Dot on Line */}
        <circle cx={cx} cy={cy} r="4" fill="#10b981" stroke="#0f172a" strokeWidth="2" />

        {/* Floating Badge */}
        <g transform={`translate(${cx}, ${cy - 28})`}>
          {/* Arrowhead */}
          <polygon points="0,-2 -6,-10 6,-10" fill="#10b981" />
          
          {/* Text Badge */}
          <rect x="-18" y="-24" width="36" height="14" rx="3" fill="#065f46" stroke="#10b981" strokeWidth="1" />
          <text x="0" y="-14" textAnchor="middle" fill="#34d399" fontSize="9" fontWeight="bold">
            BUY
          </text>
        </g>
      </g>
    );
  }

  // --- SELL / LIQUIDATE MARKER (Red/Amber ▼ anchored below node) ---
  const primaryColor = isLiquidate ? '#f59e0b' : '#ef4444';
  const badgeBg = isLiquidate ? '#78350f' : '#991b1b';
  const label = isLiquidate ? 'END' : 'SELL';

  return (
    <g>
      {/* Vertical anchor line hitting exact price point */}
      <line x1={cx} y1={cy} x2={cx} y2={cy + 28} stroke={primaryColor} strokeWidth="1.5" strokeDasharray="2 2" />
      
      {/* Precision Node Dot on Line */}
      <circle cx={cx} cy={cy} r="4" fill={primaryColor} stroke="#0f172a" strokeWidth="2" />

      {/* Floating Badge */}
      <g transform={`translate(${cx}, ${cy + 28})`}>
        {/* Arrowhead */}
        <polygon points="0,2 -6,10 6,10" fill={primaryColor} />
        
        {/* Text Badge */}
        <rect x="-18" y="10" width="36" height="14" rx="3" fill={badgeBg} stroke={primaryColor} strokeWidth="1" />
        <text x="0" y="21" textAnchor="middle" fill="#fecaca" fontSize="9" fontWeight="bold">
          {label}
        </text>
      </g>
    </g>
  );
};

// 2. Main Historical Chart Export
export default function HistoricalChart({ data = [], indicators = {} }) {
  if (!data || data.length === 0) {
    return (
      <div className="flex h-72 items-center justify-center text-sm text-slate-500">
        No timeline data to display.
      </div>
    );
  }

  // Fallback defaults
  const sma = indicators?.sma ?? true;
  const bollinger = indicators?.bollinger ?? false;
  const rsi = indicators?.rsi ?? false;
  const macd = indicators?.macd ?? false;
  const benchmark = indicators?.benchmark ?? false;

  return (
    <div className="flex flex-col gap-6 w-full">
      
      {/* 1. MAIN PRICE & BENCHMARK CHART */}
      <div className="h-80 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 12, left: -10, bottom: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
            <XAxis
              dataKey="date"
              tick={{ fill: '#64748b', fontSize: 11 }}
              tickLine={{ stroke: '#334155' }}
              axisLine={{ stroke: '#334155' }}
              minTickGap={30}
            />
            <YAxis
              tick={{ fill: '#64748b', fontSize: 11 }}
              tickLine={{ stroke: '#334155' }}
              axisLine={{ stroke: '#334155' }}
              domain={['auto', 'auto']}
              tickFormatter={(v) => `$${Math.round(v)}`}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#0f172a',
                border: '1px solid #334155',
                borderRadius: 8,
                color: '#e2e8f0',
                fontSize: 12,
              }}
              labelStyle={{ color: '#94a3b8' }}
              formatter={(value, name) => {
                if (value == null || typeof value === 'object') return ['—', name];
                return [`$${Number(value).toFixed(2)}`, name];
              }}
            />
            <Legend wrapperStyle={{ fontSize: 12, paddingTop: 4 }} iconType="line" />

            {/* Base Stock Price Line WITH PRECISION TRADE MARKERS */}
            <Line
              type="monotone"
              dataKey="close"
              name="Close"
              stroke="#34d399"
              strokeWidth={2}
              dot={<TradeMarker />}
              isAnimationActive={false}
            />

            {/* S&P 500 Benchmark Line Overlay */}
            {benchmark && (
              <Line
                type="monotone"
                dataKey="sp500Equity"
                name="S&P 500 ($10k Base)"
                stroke="#ec4899"
                strokeWidth={2}
                strokeDasharray="4 4"
                dot={false}
                connectNulls={true}
                isAnimationActive={false}
              />
            )}

            {/* SMA 20 */}
            {sma && (
              <Line
                type="monotone"
                dataKey="sma20"
                name="SMA 20"
                stroke="#a78bfa"
                strokeWidth={2}
                dot={false}
                connectNulls={true}
                isAnimationActive={false}
              />
            )}

            {/* SMA 50 */}
            {sma && (
              <Line
                type="monotone"
                dataKey="sma50"
                name="SMA 50"
                stroke="#fbbf24"
                strokeWidth={2}
                dot={false}
                connectNulls={true}
                isAnimationActive={false}
              />
            )}

            {/* Bollinger Upper Band */}
            {bollinger && (
              <Line
                type="monotone"
                dataKey="bollinger.upper"
                name="Upper BB"
                stroke="#38bdf8"
                strokeWidth={1.5}
                strokeDasharray="3 3"
                dot={false}
                connectNulls={true}
                isAnimationActive={false}
              />
            )}

            {/* Bollinger Middle Band */}
            {bollinger && (
              <Line
                type="monotone"
                dataKey="bollinger.middle"
                name="Middle BB"
                stroke="#0284c7"
                strokeWidth={1.5}
                dot={false}
                connectNulls={true}
                isAnimationActive={false}
              />
            )}

            {/* Bollinger Lower Band */}
            {bollinger && (
              <Line
                type="monotone"
                dataKey="bollinger.lower"
                name="Lower BB"
                stroke="#38bdf8"
                strokeWidth={1.5}
                strokeDasharray="3 3"
                dot={false}
                connectNulls={true}
                isAnimationActive={false}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* 2. RSI (14) SUB-PANEL */}
      {rsi && (
        <div className="h-36 w-full rounded-xl border border-slate-800/80 bg-slate-950/40 p-3">
          <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Relative Strength Index (RSI 14)
          </span>
          <ResponsiveContainer width="100%" height="85%">
            <LineChart data={data} margin={{ top: 5, right: 12, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="date" hide />
              <YAxis domain={[0, 100]} ticks={[30, 70]} tick={{ fill: '#64748b', fontSize: 10 }} />
              <Tooltip contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #334155', borderRadius: 8 }} />
              <ReferenceLine y={70} stroke="#f43f5e" strokeDasharray="3 3" label={{ value: '70 (Overbought)', fill: '#f43f5e', fontSize: 10 }} />
              <ReferenceLine y={30} stroke="#34d399" strokeDasharray="3 3" label={{ value: '30 (Oversold)', fill: '#34d399', fontSize: 10 }} />
              <Line type="monotone" dataKey="rsi" name="RSI" stroke="#f59e0b" strokeWidth={1.5} dot={false} connectNulls={true} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* 3. MACD SUB-PANEL */}
      {macd && (
        <div className="h-36 w-full rounded-xl border border-slate-800/80 bg-slate-950/40 p-3">
          <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
            MACD (12, 26, 9)
          </span>
          <ResponsiveContainer width="100%" height="85%">
            <ComposedChart data={data} margin={{ top: 5, right: 12, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 10 }} minTickGap={30} />
              <YAxis domain={['auto', 'auto']} tick={{ fill: '#64748b', fontSize: 10 }} />
              <Tooltip contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #334155', borderRadius: 8 }} />
              <ReferenceLine y={0} stroke="#475569" />
              <Bar dataKey="macd.histogram" fill="#06b6d4" name="Histogram" isAnimationActive={false} />
              <Line type="monotone" dataKey="macd.MACD" stroke="#3b82f6" strokeWidth={1.5} dot={false} name="MACD" connectNulls={true} isAnimationActive={false} />
              <Line type="monotone" dataKey="macd.signal" stroke="#f97316" strokeWidth={1.5} dot={false} name="Signal" connectNulls={true} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}

    </div>
  );
}