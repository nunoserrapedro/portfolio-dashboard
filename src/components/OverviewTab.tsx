import { ArrowRight, Sparkles } from 'lucide-react';
import { PortfolioData } from '../services/portfolioSheets';
import { ComputedMetrics, fmtCompactEur, fmtEur, fmtEurSigned, fmtUsd } from '../utils/format';
import { HistoryChart } from './HistoryChart';

type AppTab = 'overview' | 'fire' | 'portfolio' | 'analysis';

interface Props {
  data: PortfolioData;
  computed: ComputedMetrics;
  privacyMode: boolean;
  onNavigate: (tab: AppTab) => void;
  onLogSnapshot: () => void;
}

export function OverviewTab({
  data,
  computed,
  privacyMode,
  onNavigate,
  onLogSnapshot,
}: Props) {
  const moneyCls = privacyMode ? 'privacy-blur' : '';

  const freedomTone =
    computed.longTermSurplus >= 0 ? 'emerald' : computed.fundedPct >= 90 ? 'amber' : 'rose';
  const freedomTextCls =
    freedomTone === 'emerald'
      ? 'text-emerald-600 dark:text-emerald-400'
      : freedomTone === 'amber'
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-rose-600 dark:text-rose-400';
  const freedomBgCls =
    freedomTone === 'emerald'
      ? 'bg-emerald-500'
      : freedomTone === 'amber'
      ? 'bg-amber-500'
      : 'bg-rose-500';

  const fireTone =
    computed.fireMonthlySurplus >= 0
      ? 'emerald'
      : computed.fireCoveragePct >= 90
      ? 'amber'
      : 'rose';
  const fireTextCls =
    fireTone === 'emerald'
      ? 'text-emerald-600 dark:text-emerald-400'
      : fireTone === 'amber'
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-rose-600 dark:text-rose-400';
  const fireBgCls =
    fireTone === 'emerald'
      ? 'bg-emerald-500'
      : fireTone === 'amber'
      ? 'bg-amber-500'
      : 'bg-rose-500';

  return (
    <div className="space-y-5">
      {/* Executive 4-KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-2 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Net Worth
            </span>
            <span className="text-xs font-medium tabular-nums px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {computed.equityRatio.toFixed(1)}% equity
            </span>
          </div>
          <div className={`text-2xl font-semibold tracking-tight tabular-nums ${moneyCls}`}>
            {fmtEur(computed.netWorth)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span className={moneyCls}>{fmtCompactEur(computed.totalAssets)}</span> assets ·{' '}
            <span className={moneyCls}>{fmtCompactEur(computed.totalLiabilities)}</span> debt
          </div>
        </article>

        <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-2 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Post-Works Liquid
            </span>
            <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 tabular-nums">
              {computed.worksEarmarkPct.toFixed(0)}% works cash
            </span>
          </div>
          <div className={`text-2xl font-semibold tracking-tight tabular-nums ${moneyCls}`}>
            {fmtEur(computed.postWorksLiquid)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span className={moneyCls}>{fmtCompactEur(computed.totalAvailableLiquid)}</span> liquid −{' '}
            <span className={moneyCls}>{fmtCompactEur(computed.totalNearTermNeeds)}</span> needs
          </div>
        </article>

        <article
          onClick={() => onNavigate('fire')}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 p-4 flex flex-col justify-between gap-2 shadow-sm cursor-pointer transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Debt-Free Target
            </span>
            <span
              className={`text-xs font-semibold tabular-nums px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 ${freedomTextCls}`}
            >
              {computed.fundedPct.toFixed(1)}%
            </span>
          </div>
          <div
            className={`text-2xl font-semibold tracking-tight tabular-nums ${freedomTextCls} ${moneyCls}`}
          >
            {fmtEurSigned(computed.longTermSurplus)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {computed.longTermSurplus >= 0
              ? 'Debt-free target exceeded'
              : `+${computed.growthNeeded.toFixed(2)}% growth${
                  computed.breakevenBtcUsd ? ` · BTC ${fmtUsd(computed.breakevenBtcUsd)}` : ''
                }`}
          </div>
        </article>

        <article
          onClick={() => onNavigate('fire')}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 p-4 flex flex-col justify-between gap-2 shadow-sm cursor-pointer transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Monthly FIRE
            </span>
            <span
              className={`text-xs font-semibold tabular-nums px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 ${fireTextCls}`}
            >
              {computed.fireCoveragePct.toFixed(1)}%
            </span>
          </div>
          <div
            className={`text-2xl font-semibold tracking-tight tabular-nums ${fireTextCls} ${moneyCls}`}
          >
            {fmtEurSigned(computed.fireMonthlySurplus)}/mo
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span className={moneyCls}>{fmtEur(computed.fireMonthlyIncomeTotal)}</span> in ·{' '}
            <span className={moneyCls}>{fmtEur(computed.fireMonthlyExpensesEffective)}</span> out
          </div>
        </article>
      </section>

      {/* Progress Bars & Live Takeaways */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <article className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Milestones
              </div>
              <h2 className="text-base font-semibold mt-0.5">Goal Readiness</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('fire')}
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Open What-If <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-4">
            {/* Works Runway */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  1A · Earmarked Cash vs Near-Term Works
                </span>
                <span className="font-semibold">
                  {computed.worksEarmarkPct.toFixed(1)}%{' '}
                  <span className="text-slate-500 dark:text-slate-400 font-normal">
                    (<span className={moneyCls}>{fmtEurSigned(computed.difVsWorks)}</span>)
                  </span>
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-indigo-500 transition-all duration-200"
                  style={{ width: `${Math.min(100, Math.max(0, computed.worksEarmarkPct))}%` }}
                />
              </div>
            </div>

            {/* Debt-Free Target */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  1B · Long-Term Debt-Free Target
                </span>
                <span className={`font-semibold ${freedomTextCls}`}>
                  {computed.fundedPct.toFixed(1)}%{' '}
                  <span className="font-normal">
                    (<span className={moneyCls}>{fmtEurSigned(computed.longTermSurplus)}</span>)
                  </span>
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-200 ${freedomBgCls}`}
                  style={{ width: `${Math.min(100, Math.max(0, computed.fundedPct))}%` }}
                />
              </div>
            </div>

            {/* Monthly FIRE */}
            {data.fire.totalMonthlyExpenses > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    FIRE · Passive Income Coverage
                  </span>
                  <span className={`font-semibold ${fireTextCls}`}>
                    {computed.fireCoveragePct.toFixed(1)}%{' '}
                    <span className="font-normal">
                      (<span className={moneyCls}>{fmtEurSigned(computed.fireMonthlySurplus)}/mo</span>)
                    </span>
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${fireBgCls}`}
                    style={{ width: `${Math.min(100, Math.max(0, computed.fireCoveragePct))}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </article>

        {/* Quick Live Takeaways Card */}
        <article className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4 shadow-sm">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Live Brief
              </div>
              <button
                type="button"
                onClick={() => onNavigate('analysis')}
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Full Analysis <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <ul className="space-y-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
              <li className="flex items-start gap-2">
                <span className={`w-1.5 h-1.5 rounded-full mt-2 shrink-0 ${freedomBgCls}`} />
                <span>
                  {computed.longTermSurplus >= 0 ? (
                    <>
                      Debt-free target cleared with{' '}
                      <strong className={`text-emerald-600 dark:text-emerald-400 ${moneyCls}`}>
                        {fmtEurSigned(computed.longTermSurplus)}
                      </strong>{' '}
                      surplus.
                    </>
                  ) : (
                    <>
                      Only{' '}
                      <strong className={moneyCls}>
                        {fmtEur(Math.abs(computed.longTermSurplus))}
                      </strong>{' '}
                      (+{computed.growthNeeded.toFixed(2)}%) left to full debt freedom
                      {computed.breakevenBtcUsd
                        ? ` — BTC at ${fmtUsd(computed.breakevenBtcUsd)} closes it.`
                        : '.'}
                    </>
                  )}
                </span>
              </li>

              {data.fire.totalMonthlyExpenses > 0 && (
                <li className="flex items-start gap-2">
                  <span className={`w-1.5 h-1.5 rounded-full mt-2 shrink-0 ${fireBgCls}`} />
                  <span>
                    Passive rent covers{' '}
                    <strong>{computed.fireCoveragePct.toFixed(1)}%</strong> of monthly costs now
                    {data.fire.mortgageMonthlyExpense > 0 ? (
                      <>
                        {' '}
                        and turns into{' '}
                        <strong className={`text-emerald-600 dark:text-emerald-400 ${moneyCls}`}>
                          {fmtEurSigned(computed.firePostMortgageSurplus)}/mo
                        </strong>{' '}
                        once mortgages are paid off.
                      </>
                    ) : (
                      '.'
                    )}
                  </span>
                </li>
              )}

              <li className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 rounded-full mt-2 shrink-0 bg-indigo-500" />
                <span>
                  Liquid wealth (<strong className={moneyCls}>{fmtCompactEur(computed.totalLiquidAll)}</strong>
                  ) is{' '}
                  <strong>
                    {computed.totalLiquidAll > 0
                      ? ((computed.otherStocks / computed.totalLiquidAll) * 100).toFixed(0)
                      : 0}
                    %
                  </strong>{' '}
                  stocks,{' '}
                  <strong>
                    {computed.totalLiquidAll > 0
                      ? ((data.totalCashEur / computed.totalLiquidAll) * 100).toFixed(0)
                      : 0}
                    %
                  </strong>{' '}
                  cash,{' '}
                  <strong>
                    {computed.totalLiquidAll > 0
                      ? ((computed.btcAll / computed.totalLiquidAll) * 100).toFixed(0)
                      : 0}
                    %
                  </strong>{' '}
                  Bitcoin.
                </span>
              </li>
            </ul>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('portfolio')}
            className="w-full rounded-xl bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center justify-between transition-colors"
          >
            <span>Explore Allocation, Stocks &amp; Properties</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </article>
      </section>

      {/* Wealth History Trend */}
      <HistoryChart
        history={data.history}
        hasHistoryTab={data.hasHistoryTab}
        privacyMode={privacyMode}
        onLogSnapshot={onLogSnapshot}
      />
    </div>
  );
}
