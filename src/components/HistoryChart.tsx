import { useState } from 'react';
import { History, PlusCircle } from 'lucide-react';
import { HistoryPoint } from '../services/portfolioSheets';
import { fmtCompactEur, fmtEurSigned } from '../utils/format';

interface Props {
  history: HistoryPoint[];
  hasHistoryTab: boolean;
  privacyMode: boolean;
  onLogSnapshot: () => void;
}

export function HistoryChart({ history, hasHistoryTab, privacyMode, onLogSnapshot }: Props) {
  const [metric, setMetric] = useState<'netWorth' | 'liquid'>('netWorth');
  const moneyCls = privacyMode ? 'privacy-blur' : '';

  const points = history.slice(-24);
  const values = points.map((p) =>
    metric === 'netWorth' ? p.netWorthEur : p.postWorksLiquidEur
  );

  const firstVal = values[0] ?? 0;
  const lastVal = values[values.length - 1] ?? 0;
  const delta = values.length >= 2 ? lastVal - firstVal : 0;
  const deltaPct = values.length >= 2 && firstVal > 0 ? (delta / firstVal) * 100 : 0;

  const width = 560;
  const height = 150;
  const padX = 16;
  const padY = 18;

  const minVal = values.length > 0 ? Math.min(...values) : 0;
  const maxVal = values.length > 0 ? Math.max(...values) : 1;
  const span = maxVal - minVal || Math.max(1, maxVal * 0.05);
  const yMin = minVal - span * 0.12;
  const yMax = maxVal + span * 0.12;

  const coords = points.map((p, idx) => {
    const x =
      points.length === 1
        ? width / 2
        : padX + (idx / (points.length - 1)) * (width - padX * 2);
    const val = metric === 'netWorth' ? p.netWorthEur : p.postWorksLiquidEur;
    const y = height - padY - ((val - yMin) / (yMax - yMin)) * (height - padY * 2);
    return { x, y, val, date: p.date };
  });

  const linePath = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    coords.length >= 2
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${height - padY} L ${coords[0].x.toFixed(1)} ${height - padY} Z`
      : '';

  return (
    <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <History className="w-3.5 h-3.5" />
            Wealth Trend
          </div>
          <h2 className="text-base font-semibold mt-0.5">
            {metric === 'netWorth' ? 'Net Worth History' : 'Post-Works Liquid History'}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {points.length > 0 && (
            <div className="inline-flex rounded-lg p-0.5 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setMetric('netWorth')}
                className={`px-2.5 py-1 rounded-md font-medium ${
                  metric === 'netWorth'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                Net Worth
              </button>
              <button
                type="button"
                onClick={() => setMetric('liquid')}
                className={`px-2.5 py-1 rounded-md font-medium ${
                  metric === 'liquid'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                Liquid
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onLogSnapshot}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 transition-colors"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            {hasHistoryTab ? 'Log Snapshot' : 'Start History Tab'}
          </button>
        </div>
      </div>

      {points.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 px-4 py-6 text-center space-y-1.5">
          <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
            No historical snapshots recorded yet
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Click <strong>{hasHistoryTab ? 'Log Snapshot' : 'Start History Tab'}</strong> once a month to save today&apos;s Net Worth, Liquid Portfolio, Debt, and BTC into a <code className="font-mono">History</code> tab and plot your wealth trend here.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {points.length >= 2 && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span>
                {points[0].date} → {points[points.length - 1].date} ({points.length} snapshots)
              </span>
              <span
                className={`font-semibold ${
                  delta >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                <span className={moneyCls}>{fmtEurSigned(delta)}</span> (
                {delta >= 0 ? '+' : ''}
                {deltaPct.toFixed(1)}%)
              </span>
            </div>
          )}

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full h-36 min-w-[300px]"
              aria-label="Wealth history line chart"
            >
              <defs>
                <linearGradient id="histFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#6366f1" stopOpacity="0.01" />
                </linearGradient>
              </defs>
              {areaPath && <path d={areaPath} fill="url(#histFill)" />}
              {coords.length >= 2 && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="#6366f1"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {coords.map((c) => (
                <g key={c.date}>
                  <circle cx={c.x} cy={c.y} r="4" fill="#6366f1" />
                  <title>{`${c.date}: ${fmtCompactEur(c.val)}`}</title>
                </g>
              ))}
            </svg>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span>
              {points[0].date}:{' '}
              <strong className={`text-slate-800 dark:text-slate-200 ${moneyCls}`}>
                {fmtCompactEur(firstVal)}
              </strong>
            </span>
            {points.length > 1 && (
              <span>
                Latest ({points[points.length - 1].date}):{' '}
                <strong className={`text-slate-800 dark:text-slate-200 ${moneyCls}`}>
                  {fmtCompactEur(lastVal)}
                </strong>
              </span>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
