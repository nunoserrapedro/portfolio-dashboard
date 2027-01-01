import { ArrowRight, Sparkles } from 'lucide-react';
import { PortfolioData } from '../services/portfolioSheets';
import { ComputedMetrics, fmtCompactEur, fmtEur, fmtEurSigned, fmtUsd } from '../utils/format';
import { HistoryChart } from './HistoryChart';
import { FireSchoolPhaseTable } from './FireSchoolPhaseTable';

type AppTab = 'overview' | 'fire' | 'expenses' | 'portfolio' | 'analysis';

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
      : computed.fireCoveragePct >= 85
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

  const steadyTone =
    computed.fireSteadyStateSurplus >= 0
      ? 'emerald'
      : computed.fireSteadyStateCoveragePct >= 90
      ? 'amber'
      : 'rose';
  const steadyTextCls =
    steadyTone === 'emerald'
      ? 'text-emerald-600 dark:text-emerald-400'
      : steadyTone === 'amber'
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-rose-600 dark:text-rose-400';
  const steadyBgCls =
    steadyTone === 'emerald'
      ? 'bg-emerald-500'
      : steadyTone === 'amber'
      ? 'bg-amber-500'
      : 'bg-rose-500';

  const lastPhase = computed.firePhases[computed.firePhases.length - 1];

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
              {(data.fire.drawdownRate * 100).toFixed(0)}% ={' '}
              <span className={moneyCls}>{fmtEur(computed.fireMonthlyLiquidDrawdown)}/mo</span>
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
              : `+${computed.growthNeeded.toFixed(2)}% total liquid${
                  computed.breakevenBtcUsd ? ` · or BTC ${fmtUsd(computed.breakevenBtcUsd)}` : ''
                }`}
          </div>
        </article>

        <article
          onClick={() => onNavigate('fire')}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 p-4 flex flex-col justify-between gap-2 shadow-sm cursor-pointer transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              FIRE (Rent + {(data.fire.drawdownRate * 100).toFixed(0)}%)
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
            Rent-only: <span className={moneyCls}>{fmtEurSigned(computed.fireRentOnlySurplus)}</span>
            {lastPhase ? (
              <>
                {' · '}Steady:{' '}
                <strong className={`${steadyTextCls} ${moneyCls}`}>
                  {fmtEurSigned(computed.fireSteadyStateSurplus)}
                </strong>
              </>
            ) : null}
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
              School Timeline &amp; What-If <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-4">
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

            {data.fire.totalMonthlyExpenses > 0 && (
              <>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      FIRE Today · Rent + {(data.fire.drawdownRate * 100).toFixed(0)}% Liquid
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

                {lastPhase && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="font-medium text-slate-700 dark:text-slate-300 truncate pr-2">
                        FIRE Steady State · Post-Tuition
                      </span>
                      <span className={`font-semibold shrink-0 ${steadyTextCls}`}>
                        {computed.fireSteadyStateCoveragePct.toFixed(1)}%{' '}
                        <span className="font-normal">
                          (
                          <span className={moneyCls}>
                            {fmtEurSigned(computed.fireSteadyStateSurplus)}/mo
                          </span>
                          )
                        </span>
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-200 ${steadyBgCls}`}
                        style={{
                          width: `${Math.min(100, Math.max(0, computed.fireSteadyStateCoveragePct))}%`,
                        }}
                      />
                    </div>
                  </div>
                )}
              </>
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
                      <strong className={moneyCls}>
                        {fmtEur(Math.abs(computed.longTermSurplus))}
                      </strong>{' '}
                      (+{computed.growthNeeded.toFixed(2)}% total liquid) left to full debt freedom
                      {computed.breakevenBtcUsd
                        ? ` — or BTC alone at ${fmtUsd(computed.breakevenBtcUsd)}.`
                        : '.'}
                    </>
                  )}
                </span>
              </li>

              {data.fire.totalMonthlyExpenses > 0 && (
                <li className="flex items-start gap-2">
                  <span className={`w-1.5 h-1.5 rounded-full mt-2 shrink-0 ${steadyBgCls}`} />
                  <span>
                    Rent + {(data.fire.drawdownRate * 100).toFixed(0)}% liquid drawdown brings the
                    monthly gap to{' '}
                    <strong className={`${fireTextCls} ${moneyCls}`}>
                      {fmtEurSigned(computed.fireMonthlySurplus)}/mo
                    </strong>{' '}
                    today and reaches{' '}
                    <strong className={`${steadyTextCls} ${moneyCls}`}>
                      {fmtEurSigned(computed.fireSteadyStateSurplus)}/mo
                    </strong>{' '}
                    in steady state
                    {data.fire.totalRemainingTuitionCashEur > 0 ? (
                      <>
                        {' '}
                        (only{' '}
                        <strong className={moneyCls}>
                          {fmtCompactEur(data.fire.totalRemainingTuitionCashEur)}
                        </strong>{' '}
                        total tuition cash remaining).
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
                  Liquid wealth (
                  <strong className={moneyCls}>{fmtCompactEur(computed.totalLiquidAll)}</strong>) is{' '}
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
            <span>Explore Allocation, Properties, Stocks &amp; Insurance</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </article>
      </section>

      {/* Projected FIRE by School Phase */}
      <FireSchoolPhaseTable
        computed={computed}
        drawdownRate={data.fire.drawdownRate}
        totalRemainingTuitionCashEur={data.fire.totalRemainingTuitionCashEur}
        impliedPermanentCapitalEur={data.fire.impliedPermanentCapitalEur}
        privacyMode={privacyMode}
      />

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
