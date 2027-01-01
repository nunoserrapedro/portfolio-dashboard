import {
  Sparkles,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Wrench,
  History,
} from 'lucide-react';
import { PortfolioData } from '../services/portfolioSheets';
import { ComputedMetrics, fmtCompactEur, fmtEur, fmtEurSigned, fmtUsd } from '../utils/format';

interface Props {
  data: PortfolioData;
  computed: ComputedMetrics;
  privacyMode: boolean;
  onFixLiquidFormula: () => void;
  onLogSnapshot: () => void;
}

export function AnalysisTab({
  data,
  computed,
  privacyMode,
  onFixLiquidFormula,
  onLogSnapshot,
}: Props) {
  const moneyCls = privacyMode ? 'privacy-blur' : '';

  const realEstatePct =
    computed.totalAssets > 0 ? (data.realEstateEur / computed.totalAssets) * 100 : 0;
  const liquidPctOfTotal =
    computed.totalAssets > 0 ? (computed.totalLiquidAll / computed.totalAssets) * 100 : 0;
  const usdExposedLiquid = computed.otherStocks + computed.btcAll + data.companySharesPreTaxEur;
  const usdExposedPct =
    computed.totalLiquidAll > 0 ? (usdExposedLiquid / computed.totalLiquidAll) * 100 : 0;
  const fxSwing5PctEur = usdExposedLiquid * 0.05;
  const btcSwing20PctEur = computed.btcAll * 0.2;
  const btcLiquidSharePct =
    computed.totalLiquidAll > 0 ? (computed.btcAll / computed.totalLiquidAll) * 100 : 0;

  const totalStocks = data.holdings.reduce((s, h) => s + h.valueEur, 0) || 1;
  const concentratedStocks = [...data.holdings]
    .map((h) => ({ ...h, weightPct: (h.valueEur / totalStocks) * 100 }))
    .filter((h) => h.weightPct >= 10)
    .sort((a, b) => b.weightPct - a.weightPct);

  const firstPositivePhase = computed.firePhases.find((p) => p.withLiquidDrawdownEur >= 0);

  const actions: Array<{
    id: string;
    severity: 'warn' | 'info' | 'ok';
    title: string;
    detail: string;
    ctaLabel?: string;
    onCta?: () => void;
  }> = [];

  if (data.hasLiquidPctFormulaBug) {
    actions.push({
      id: 'formula-bug',
      severity: 'warn',
      title: 'Sheet Allocation % of Liquid formula omits rows 41–42',
      detail:
        'Column C on your Dashboard tab filters ROW()<=40, hiding Bitcoin & Cash from "% of liquid". Patch those 4 formula cells in one click.',
      ctaLabel: 'Fix Sheet Formula',
      onCta: onFixLiquidFormula,
    });
  }

  if (!data.hasHistoryTab || data.history.length === 0) {
    actions.push({
      id: 'history-tab',
      severity: 'info',
      title: 'Start monthly Net Worth tracking',
      detail:
        'Create a History tab and log today’s baseline so your dashboard plots Net Worth and Liquid wealth over time.',
      ctaLabel: 'Log First Snapshot',
      onCta: onLogSnapshot,
    });
  }

  if (computed.difVsWorks < -50) {
    actions.push({
      id: 'works-gap',
      severity: 'warn',
      title: `Earmarked works cash is ${fmtEur(Math.abs(computed.difVsWorks))} below out-of-pocket need`,
      detail: `Easily covered by your ${fmtEur(data.cashBrokersEur)} cash at brokers (${(
        computed.totalAvailableLiquid / Math.max(1, computed.totalNearTermNeeds)
      ).toFixed(1)}× total liquid coverage).`,
    });
  }

  if (data.fire.tuitionOverstatementEur > 0) {
    actions.push({
      id: 'tuition-capital',
      severity: 'ok',
      title: `School step-down avoids ${fmtCompactEur(data.fire.tuitionOverstatementEur)} in overstated FIRE capital`,
      detail: `Only ${fmtEur(data.fire.totalRemainingTuitionCashEur)} in remaining private tuition cash is needed before steady state — compared to ${fmtEur(data.fire.impliedPermanentCapitalEur)} if capitalized forever at ${(data.fire.drawdownRate * 100).toFixed(0)}% SWR.`,
    });
  }

  if (data.uniFundEur === 0) {
    actions.push({
      id: 'uni-zero',
      severity: 'info',
      title: 'Education reserve is currently €0 in Long-Term Target',
      detail:
        'Use the "+ €90k Edu" toggle on the FIRE & Goals tab to stress-test your debt-free target with university costs included.',
    });
  }

  const staleDates = [
    ...data.pensions.filter((p) => p.asOf).map((p) => `${p.plan}: ${p.asOf}`),
    ...(data.mortgagesAsOf.toLowerCase().includes('as of') ? [data.mortgagesAsOf] : []),
  ];
  if (staleDates.length > 0) {
    actions.push({
      id: 'stale-dates',
      severity: 'info',
      title: 'Periodic manual balances to review quarterly',
      detail: `Last noted dates in your Sheet: ${staleDates.join(' · ')}. Use "Update" whenever you refresh mortgage principal or pension statements.`,
    });
  }

  return (
    <div className="space-y-5">
      {/* Executive Summary */}
      <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              Live Executive Brief
            </div>
            <h2 className="text-base font-semibold mt-0.5">Portfolio Health Summary</h2>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Auto-calculated from live Sheet
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs sm:text-sm">
          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              1 · Debt Freedom
            </div>
            <p className="text-slate-800 dark:text-slate-200 leading-relaxed">
              You are{' '}
              <strong className="tabular-nums">{computed.fundedPct.toFixed(1)}%</strong> funded
              toward clearing all mortgages{' '}
              {computed.uniFund > 0 ? '+ education reserve' : '(excluding pensions)'}.{' '}
              {computed.longTermSurplus >= 0 ? (
                <>
                  Target exceeded by{' '}
                  <strong className={`text-emerald-600 dark:text-emerald-400 ${moneyCls}`}>
                    {fmtEurSigned(computed.longTermSurplus)}
                  </strong>
                  .
                </>
              ) : (
                <>
                  Gap is{' '}
                  <strong className={`text-amber-600 dark:text-amber-400 ${moneyCls}`}>
                    {fmtEur(Math.abs(computed.longTermSurplus))}
                  </strong>{' '}
                  (+{computed.growthNeeded.toFixed(2)}% total liquid
                  {computed.breakevenBtcUsd
                    ? `, or BTC alone at ${fmtUsd(computed.breakevenBtcUsd)}`
                    : ''}
                  ).
                </>
              )}
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              2 · FIRE Trajectory
            </div>
            <p className="text-slate-800 dark:text-slate-200 leading-relaxed">
              Today&apos;s rent + {(data.fire.drawdownRate * 100).toFixed(0)}% liquid drawdown (
              <strong className={moneyCls}>{fmtEur(computed.fireMonthlyIncomeTotal)}/mo</strong>)
              covers{' '}
              <strong className="tabular-nums">{computed.fireCoveragePct.toFixed(1)}%</strong> of
              expenses (
              <strong className={moneyCls}>
                {fmtEur(computed.fireMonthlyExpensesEffective)}/mo
              </strong>
              ).{' '}
              {firstPositivePhase ? (
                <>
                  Cashflow turns positive (
                  <strong className={`text-emerald-600 dark:text-emerald-400 ${moneyCls}`}>
                    {fmtEurSigned(firstPositivePhase.withLiquidDrawdownEur)}/mo
                  </strong>
                  ) at <strong>{firstPositivePhase.label}</strong>.
                </>
              ) : (
                <>
                  Clearing mortgages shifts cashflow to{' '}
                  <strong className={`text-emerald-600 dark:text-emerald-400 ${moneyCls}`}>
                    {fmtEurSigned(computed.firePostMortgageSurplus)}/mo
                  </strong>
                  .
                </>
              )}
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              3 · Balance Sheet Strength
            </div>
            <p className="text-slate-800 dark:text-slate-200 leading-relaxed">
              Net equity stands at{' '}
              <strong className="tabular-nums">{computed.equityRatio.toFixed(1)}%</strong> of total
              assets (debt-to-assets{' '}
              <strong className="tabular-nums">{computed.debtRatio.toFixed(1)}%</strong>), leaving{' '}
              <strong className={moneyCls}>{fmtCompactEur(computed.postWorksLiquid)}</strong> in
              post-works liquid reserves plus{' '}
              <strong className={moneyCls}>{fmtCompactEur(data.pensionsEur)}</strong> in pensions.
            </p>
          </div>
        </div>
      </article>

      {/* Risk & Sensitivity Radar */}
      <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5" />
            Risk &amp; Sensitivity Radar
          </div>
          <h2 className="text-base font-semibold mt-0.5">Concentration &amp; Market Stress Tests</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
            <div className="text-xs text-slate-500 dark:text-slate-400">Real Estate Weight</div>
            <div className="text-xl font-semibold tabular-nums">{realEstatePct.toFixed(1)}%</div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Liquid assets represent <strong>{liquidPctOfTotal.toFixed(1)}%</strong> of total
              wealth.
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
            <div className="text-xs text-slate-500 dark:text-slate-400">USD Liquid Exposure</div>
            <div className="text-xl font-semibold tabular-nums">{usdExposedPct.toFixed(1)}%</div>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              ±5% USD→EUR move ={' '}
              <strong className={`text-slate-800 dark:text-slate-200 ${moneyCls}`}>
                ±{fmtCompactEur(fxSwing5PctEur)}
              </strong>
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
            <div className="text-xs text-slate-500 dark:text-slate-400">BTC Liquid Volatility</div>
            <div className="text-xl font-semibold tabular-nums">
              {btcLiquidSharePct.toFixed(1)}% of liquid
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              ±20% BTC move ={' '}
              <strong className={`text-slate-800 dark:text-slate-200 ${moneyCls}`}>
                ±{fmtCompactEur(btcSwing20PctEur)}
              </strong>
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Top Stock Concentrations (&gt;10%)
            </div>
            {concentratedStocks.length > 0 ? (
              <>
                <div className="text-sm font-semibold tabular-nums">
                  {concentratedStocks
                    .slice(0, 3)
                    .map((s) => `${s.ticker} (${s.weightPct.toFixed(1)}%)`)
                    .join(' · ')}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Top {concentratedStocks.length} position
                  {concentratedStocks.length === 1 ? '' : 's'} ={' '}
                  <strong>
                    {concentratedStocks.reduce((acc, s) => acc + s.weightPct, 0).toFixed(1)}%
                  </strong>{' '}
                  of equities.
                </p>
              </>
            ) : (
              <div className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                Well diversified (&lt;10% each)
              </div>
            )}
          </div>
        </div>
      </article>

      {/* Action & Data Hygiene Checklist */}
      <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3.5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Action &amp; Hygiene Checklist
            </div>
            <h2 className="text-base font-semibold mt-0.5">Live Spreadsheet &amp; Portfolio Checks</h2>
          </div>
          {data.hasHistoryTab && (
            <button
              type="button"
              onClick={onLogSnapshot}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
            >
              <History className="w-3.5 h-3.5" />
              Log Today&apos;s Snapshot
            </button>
          )}
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {actions.map((item) => (
            <div
              key={item.id}
              className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                {item.severity === 'warn' ? (
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                ) : item.severity === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                ) : (
                  <Wrench className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
                )}
                <div className="space-y-0.5 min-w-0">
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {item.title}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {item.detail}
                  </p>
                </div>
              </div>

              {item.ctaLabel && item.onCta && (
                <button
                  type="button"
                  onClick={item.onCta}
                  className="shrink-0 self-start sm:self-center px-3.5 py-1.5 rounded-lg text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 transition-colors"
                >
                  {item.ctaLabel}
                </button>
              )}
            </div>
          ))}
        </div>
      </article>
    </div>
  );
}
