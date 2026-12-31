import { useState } from 'react';

interface AllocationItem {
  id: string;
  label: string;
  value: number;
  color: string;
}

interface Props {
  googlePreTaxEur: number;
  otherStocksEur: number;
  btcAllEur: number;
  totalCashEur: number;
  pensionsEur: number;
  realEstateEur: number;
  totalLiquidAll: number;
  totalAssets: number;
  privacyMode: boolean;
}

function fmtCompactEur(n: number): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1e6) return `${sign}€${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}€${(abs / 1e3).toFixed(1)}k`;
  return `${sign}€${Math.round(abs)}`;
}

export function AllocationCard({
  googlePreTaxEur,
  otherStocksEur,
  btcAllEur,
  totalCashEur,
  pensionsEur,
  realEstateEur,
  totalLiquidAll,
  totalAssets,
  privacyMode,
}: Props) {
  const [mode, setMode] = useState<'liquid' | 'total'>('liquid');
  const [hovered, setHovered] = useState<string | null>(null);

  const liquidItems: AllocationItem[] = [
    ...(googlePreTaxEur > 0
      ? [{ id: 'google', label: 'Google shares', value: googlePreTaxEur, color: '#0ea5e9' }]
      : []),
    { id: 'stocks', label: 'Other stocks', value: otherStocksEur, color: '#6366f1' },
    { id: 'cash', label: 'Cash', value: totalCashEur, color: '#10b981' },
    { id: 'btc', label: 'Bitcoin (all)', value: btcAllEur, color: '#f59e0b' },
  ].filter((item) => item.value > 0);

  const allItems: AllocationItem[] = [
    { id: 're', label: 'Real estate', value: realEstateEur, color: '#64748b' },
    { id: 'pensions', label: 'Pensions', value: pensionsEur, color: '#8b5cf6' },
    ...liquidItems,
  ].filter((item) => item.value > 0);

  const items = mode === 'liquid' ? liquidItems : allItems;
  const denom = mode === 'liquid' ? totalLiquidAll : totalAssets;

  const r = 68;
  const cx = 90;
  const cy = 90;
  const circ = 2 * Math.PI * r;

  let runningOffset = 0;
  const segments = items.map((item) => {
    const share = denom > 0 ? item.value / denom : 0;
    const dash = share * circ;
    const gap = Math.max(0, circ - dash);
    const offset = runningOffset;
    runningOffset += dash;
    return { ...item, dash, gap, offset };
  });

  const activeItem = items.find((i) => i.id === hovered);
  const moneyCls = privacyMode ? 'privacy-blur' : '';

  return (
    <article className="xl:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4 shadow-sm">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              3 · Allocation
            </div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
              Asset Class Mix
            </h2>
          </div>

          <div className="inline-flex rounded-lg p-0.5 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => {
                setMode('liquid');
                setHovered(null);
              }}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                mode === 'liquid'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Liquid
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('total');
                setHovered(null);
              }}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                mode === 'total'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Total Assets
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row xl:flex-col 2xl:flex-row items-center gap-4">
          <div className="relative shrink-0 w-44 h-44 flex items-center justify-center">
            <svg
              viewBox="0 0 180 180"
              className="w-44 h-44 -rotate-90 overflow-visible"
              aria-label="Asset allocation donut chart"
            >
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill="none"
                className="stroke-slate-100 dark:stroke-slate-800"
                strokeWidth="20"
              />
              {segments.map((seg) => (
                <circle
                  key={seg.id}
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={hovered === seg.id ? 24 : 20}
                  strokeDasharray={`${Math.max(0, seg.dash - 1.5)} ${seg.gap + 1.5}`}
                  strokeDashoffset={-seg.offset}
                  style={{ opacity: hovered && hovered !== seg.id ? 0.4 : 1 }}
                  className="donut-segment"
                  onMouseEnter={() => setHovered(seg.id)}
                  onMouseLeave={() => setHovered(null)}
                />
              ))}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
              <span className="text-xs text-slate-500 dark:text-slate-400 leading-tight">
                {activeItem ? activeItem.label : mode === 'liquid' ? 'Liquid Assets' : 'Total Assets'}
              </span>
              <span
                className={`text-base font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5 ${moneyCls}`}
              >
                {fmtCompactEur(activeItem ? activeItem.value : denom)}
              </span>
              <span className="text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400">
                {activeItem
                  ? `${((activeItem.value / denom) * 100).toFixed(1)}%`
                  : mode === 'liquid' && totalAssets > 0
                  ? `${((totalLiquidAll / totalAssets) * 100).toFixed(1)}% of total`
                  : '100.0%'}
              </span>
            </div>
          </div>

          <div className="w-full space-y-1.5 min-w-0">
            {items.map((item) => {
              const pctMode = denom > 0 ? (item.value / denom) * 100 : 0;
              const pctTotal = totalAssets > 0 ? (item.value / totalAssets) * 100 : 0;
              const isActive = hovered === item.id;
              return (
                <div
                  key={item.id}
                  onMouseEnter={() => setHovered(item.id)}
                  onMouseLeave={() => setHovered(null)}
                  className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer text-xs ${
                    isActive
                      ? 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                      : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {item.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 tabular-nums font-mono">
                    <span className={`text-slate-700 dark:text-slate-300 ${moneyCls}`}>
                      {fmtCompactEur(item.value)}
                    </span>
                    <span className="w-12 text-right font-semibold text-slate-900 dark:text-slate-100">
                      {pctMode.toFixed(1)}%
                    </span>
                    {mode === 'liquid' && (
                      <span className="hidden sm:inline w-14 text-right text-slate-500 dark:text-slate-400">
                        {pctTotal.toFixed(1)}% tot
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
        Liquid includes Google shares, other stocks, all Bitcoin, and cash (normalized to 100%).
      </p>
    </article>
  );
}
