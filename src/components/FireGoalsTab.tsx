import { useState } from 'react';
import { Flame, SlidersHorizontal, GraduationCap } from 'lucide-react';
import { PortfolioData } from '../services/portfolioSheets';
import { ComputedMetrics, fmtCompactEur, fmtEur, fmtEurSigned, fmtUsd } from '../utils/format';

interface Props {
  data: PortfolioData;
  computed: ComputedMetrics;
  privacyMode: boolean;
  showZeroRows: boolean;
  btcUsdSim: number;
  stocksPctSim: number;
  includeUniFund: boolean;
  mortgagesPaidOff: boolean;
  includeDrawdown: boolean;
  onChangeBtcUsd: (val: number) => void;
  onChangeStocksPct: (val: number) => void;
  onToggleUniFund: (val: boolean) => void;
  onToggleMortgagesPaidOff: (val: boolean) => void;
  onToggleDrawdown: (val: boolean) => void;
  onResetSim: () => void;
}

export function FireGoalsTab({
  data,
  computed,
  privacyMode,
  showZeroRows,
  btcUsdSim,
  stocksPctSim,
  includeUniFund,
  mortgagesPaidOff,
  includeDrawdown,
  onChangeBtcUsd,
  onChangeStocksPct,
  onToggleUniFund,
  onToggleMortgagesPaidOff,
  onToggleDrawdown,
  onResetSim,
}: Props) {
  const [showAllExpenses, setShowAllExpenses] = useState(false);
  const moneyCls = privacyMode ? 'privacy-blur' : '';
  const L = data.labels;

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

  const sortedExpenses = [...data.fire.expenses]
    .filter((e) => !(mortgagesPaidOff && e.isMortgage))
    .sort((a, b) => b.monthlyEur - a.monthlyEur);
  const visibleExpenses = showAllExpenses ? sortedExpenses : sortedExpenses.slice(0, 8);

  const nearTermNeeds = [
    { label: L.worksNeed, value: data.worksOutOfPocketEur },
    { label: L.shortTermTaxes, value: data.shortTermTaxesEur },
  ].filter((r) => showZeroRows || Math.abs(r.value) > 0.5);

  const nearTermLiquid = [
    { label: L.otherStocks, value: computed.otherStocks },
    { label: L.earmarkedCash, value: data.earmarkedCashEur },
    { label: `${L.btcPersonal} (${data.btcPersonalQty.toFixed(3)})`, value: computed.btcPersonal },
    { label: L.cashBrokers, value: data.cashBrokersEur },
    { label: L.companySharesAfterTax, value: data.companySharesAfterTaxEur },
  ].filter((r) => showZeroRows || Math.abs(r.value) > 0.5);

  const longTermNeeds = [
    { label: L.mortgage2, value: data.mortgage2Eur },
    { label: L.mortgage3, value: data.mortgage3Eur },
    { label: L.mortgage1, value: data.mortgage1Eur },
    { label: L.uniFund, value: computed.uniFund },
  ].filter((r) => showZeroRows || Math.abs(r.value) > 0.5);

  return (
    <div className="space-y-5">
      {/* What-If Simulator */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              What-If Simulator
            </span>
            {computed.isModified && (
              <span className="text-xs font-medium tabular-nums px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                vs Live: {fmtEurSigned(computed.nwDelta)} NW · {fmtEurSigned(computed.gapDelta)} Target
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onResetSim}
              className="px-2.5 py-1 rounded-md text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={() => {
                onChangeBtcUsd(Math.round(data.btcUsd));
                onChangeStocksPct(0);
                onToggleUniFund(true);
              }}
              className="px-2.5 py-1 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              + €90k Edu
            </button>
            <button
              type="button"
              onClick={() => {
                onChangeBtcUsd(75000);
                onChangeStocksPct(0);
                onToggleUniFund(false);
              }}
              className="px-2.5 py-1 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              BTC $75k
            </button>
            <button
              type="button"
              onClick={() => {
                onChangeBtcUsd(100000);
                onChangeStocksPct(0);
                onToggleUniFund(true);
                onToggleMortgagesPaidOff(true);
              }}
              className="px-2.5 py-1 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Debt-Free + $100k BTC
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="btc-sim" className="text-slate-500 dark:text-slate-400 font-medium">
                BTC Price ({(data.btcPersonalQty + data.btcLongTermQty).toFixed(3)} BTC)
              </label>
              <span className="font-mono font-semibold tabular-nums">{fmtUsd(btcUsdSim)}</span>
            </div>
            <input
              id="btc-sim"
              type="range"
              min={25000}
              max={150000}
              step={500}
              value={btcUsdSim}
              onChange={(e) => onChangeBtcUsd(Number(e.target.value))}
              className="w-full accent-indigo-600 cursor-pointer"
            />
            <div className="flex justify-between text-xs text-slate-400 tabular-nums">
              <span>$25k</span>
              <span>Live: {fmtUsd(data.btcUsd)}</span>
              <span>$150k</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="stocks-sim" className="text-slate-500 dark:text-slate-400 font-medium">
                Stocks Move
              </label>
              <span className="font-mono font-semibold tabular-nums">
                {stocksPctSim > 0 ? `+${stocksPctSim}%` : `${stocksPctSim}%`} (
                {fmtCompactEur(computed.otherStocks)})
              </span>
            </div>
            <input
              id="stocks-sim"
              type="range"
              min={-40}
              max={60}
              step={1}
              value={stocksPctSim}
              onChange={(e) => onChangeStocksPct(Number(e.target.value))}
              className="w-full accent-indigo-600 cursor-pointer"
            />
            <div className="flex justify-between text-xs text-slate-400 tabular-nums">
              <span>-40%</span>
              <span>0%</span>
              <span>+60%</span>
            </div>
          </div>

          <label className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <div className="text-xs font-medium">Include €90k Education</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Add university reserve to 1B target
              </div>
            </div>
            <input
              type="checkbox"
              checked={includeUniFund}
              onChange={(e) => onToggleUniFund(e.target.checked)}
              className="h-4 w-4 accent-indigo-600 rounded"
            />
          </label>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 space-y-2">
            <label className="flex items-center justify-between gap-2 cursor-pointer text-xs">
              <span className="font-medium">Mortgages paid off</span>
              <input
                type="checkbox"
                checked={mortgagesPaidOff}
                onChange={(e) => onToggleMortgagesPaidOff(e.target.checked)}
                className="h-4 w-4 accent-indigo-600 rounded"
              />
            </label>
            <label className="flex items-center justify-between gap-2 cursor-pointer text-xs pt-1.5 border-t border-slate-200 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-400">
                + {(data.fire.drawdownRate * 100).toFixed(0)}% post-works liquid
              </span>
              <input
                type="checkbox"
                checked={includeDrawdown}
                onChange={(e) => onToggleDrawdown(e.target.checked)}
                className="h-4 w-4 accent-indigo-600 rounded"
              />
            </label>
          </div>
        </div>
      </section>

      {/* Projected FIRE by School Phase (NEW from revamped spreadsheet!) */}
      {computed.firePhases.length > 0 && (
        <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 inline-flex items-center gap-1.5">
                <GraduationCap className="w-3.5 h-3.5" />
                FIRE Timeline · School Step-Down
              </div>
              <h2 className="text-base font-semibold mt-0.5">
                Projected Monthly Cashflow by School Phase
              </h2>
            </div>
            {data.fire.totalRemainingTuitionCashEur > 0 && (
              <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 tabular-nums">
                Total remaining tuition:{' '}
                <strong className={moneyCls}>
                  {fmtEur(data.fire.totalRemainingTuitionCashEur)}
                </strong>
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {computed.firePhases.map((phase, idx) => {
              const effectiveGap = includeDrawdown
                ? phase.withLiquidDrawdownEur
                : phase.rentOnlyGapEur;
              const isSurplus = effectiveGap >= 0;
              const isSteady = idx === computed.firePhases.length - 1;
              return (
                <div
                  key={phase.label}
                  className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 ${
                    isSurplus
                      ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/60'
                      : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Phase {idx + 1}
                        {isSteady ? ' · Steady State' : ''}
                      </span>
                      {phase.monthsInPhase > 0 && (
                        <span className="text-[11px] text-slate-400 tabular-nums">
                          {phase.monthsInPhase} mo
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                      {phase.label}
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">Expenses</span>
                      <span className={`font-mono font-medium ${moneyCls}`}>
                        {fmtEur(phase.expensesMonthlyEur)}/mo
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">Rent-only</span>
                      <span
                        className={`font-mono ${
                          phase.rentOnlyGapEur >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-600 dark:text-slate-300'
                        } ${moneyCls}`}
                      >
                        {fmtEurSigned(phase.rentOnlyGapEur)}/mo
                      </span>
                    </div>
                    <div className="flex justify-between pt-1.5 border-t border-slate-200/80 dark:border-slate-800 font-semibold">
                      <span>With {(data.fire.drawdownRate * 100).toFixed(0)}% liquid</span>
                      <span
                        className={`font-mono ${
                          phase.withLiquidDrawdownEur >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        } ${moneyCls}`}
                      >
                        {fmtEurSigned(phase.withLiquidDrawdownEur)}/mo
                      </span>
                    </div>
                    {phase.remainingTuitionCashEur > 0 && (
                      <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                        <span>Tuition cash</span>
                        <span className={`font-mono ${moneyCls}`}>
                          {fmtEur(phase.remainingTuitionCashEur)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {data.fire.impliedPermanentCapitalEur > 0 && (
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              <span>
                Treating tuition as permanent @ {(data.fire.drawdownRate * 100).toFixed(0)}% SWR
                implies{' '}
                <strong className={moneyCls}>
                  {fmtCompactEur(data.fire.impliedPermanentCapitalEur)}
                </strong>{' '}
                vs. actual remaining cash{' '}
                <strong className={moneyCls}>
                  {fmtCompactEur(data.fire.totalRemainingTuitionCashEur)}
                </strong>
                .
              </span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                Capital saved:{' '}
                <span className={moneyCls}>
                  {fmtCompactEur(data.fire.tuitionOverstatementEur)}
                </span>
              </span>
            </div>
          )}
        </article>
      )}

      {/* Monthly FIRE Cashflow Breakdown */}
      {data.fire.totalMonthlyExpenses > 0 && (
        <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5" />
                Monthly FIRE Snapshot
              </div>
              <h2 className="text-base font-semibold mt-0.5">
                Passive Income vs. Monthly Living Budget
              </h2>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 tabular-nums ${fireTextCls}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${fireBgCls}`} />
              {computed.fireCoveragePct.toFixed(1)}% covered ·{' '}
              <span className={moneyCls}>{fmtEurSigned(computed.fireMonthlySurplus)}/mo</span>
            </span>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs tabular-nums">
              <span className="text-slate-500 dark:text-slate-400">
                {includeDrawdown
                  ? `Net Rent + ${(data.fire.drawdownRate * 100).toFixed(0)}% Post-Works Liquid`
                  : 'Net Rental Income Only'}{' '}
                vs. {mortgagesPaidOff ? 'Debt-Free Budget' : 'Current Budget'}
              </span>
              <span className={`font-semibold ${fireTextCls} ${moneyCls}`}>
                {fmtEur(computed.fireMonthlyIncomeTotal)} /{' '}
                {fmtEur(computed.fireMonthlyExpensesEffective)}
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-200 ${fireBgCls}`}
                style={{ width: `${Math.min(100, Math.max(0, computed.fireCoveragePct))}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span>
                Annual income:{' '}
                <strong className={`text-slate-900 dark:text-slate-100 ${moneyCls}`}>
                  {fmtEur(computed.fireMonthlyIncomeTotal * 12)}/yr
                </strong>
              </span>
              <span>
                Annual budget:{' '}
                <strong className={`text-slate-900 dark:text-slate-100 ${moneyCls}`}>
                  {fmtEur(computed.fireMonthlyExpensesEffective * 12)}/yr
                </strong>
              </span>
              {!mortgagesPaidOff && data.fire.mortgageMonthlyExpense > 0 && (
                <span>
                  Once mortgages cleared:{' '}
                  <strong
                    className={`${
                      computed.firePostMortgageSurplus >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    } ${moneyCls}`}
                  >
                    {fmtEurSigned(computed.firePostMortgageSurplus)}/mo
                  </strong>
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 pb-1 border-b border-slate-100 dark:border-slate-800">
                <span>Monthly Passive Income</span>
                <span>EUR / mo</span>
              </div>
              <div className="space-y-1.5 text-xs sm:text-sm">
                {data.fire.incomes
                  .filter((i) => !i.isDrawdown && (showZeroRows || i.monthlyEur > 0))
                  .map((inc) => (
                    <div key={inc.name} className="flex justify-between gap-2">
                      <span className="truncate">{inc.name}</span>
                      <span className={`font-mono tabular-nums font-medium ${moneyCls}`}>
                        {fmtEur(inc.monthlyEur)}
                      </span>
                    </div>
                  ))}
                {includeDrawdown && (
                  <div className="flex justify-between gap-2 text-indigo-600 dark:text-indigo-400">
                    <span>
                      {(data.fire.drawdownRate * 100).toFixed(1)}% drawdown — Post-Works Liquid
                    </span>
                    <span className={`font-mono tabular-nums font-medium ${moneyCls}`}>
                      {fmtEur(computed.fireMonthlyLiquidDrawdown)}
                    </span>
                  </div>
                )}
              </div>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-between text-xs sm:text-sm font-semibold">
                <span>Total Monthly Income</span>
                <span className={`font-mono tabular-nums ${moneyCls}`}>
                  {fmtEur(computed.fireMonthlyIncomeTotal)}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 pb-1 border-b border-slate-100 dark:border-slate-800">
                <span>Monthly Budget ({sortedExpenses.length} items)</span>
                {sortedExpenses.length > 8 && (
                  <button
                    type="button"
                    onClick={() => setShowAllExpenses((v) => !v)}
                    className="normal-case font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    {showAllExpenses ? 'Show top 8' : `Show all ${sortedExpenses.length}`}
                  </button>
                )}
              </div>
              <div className="space-y-1.5 text-xs sm:text-sm max-h-64 overflow-y-auto pr-1">
                {visibleExpenses.map((exp) => (
                  <div key={exp.name} className="flex justify-between gap-2">
                    <span className="truncate text-slate-700 dark:text-slate-300">{exp.name}</span>
                    <span className={`font-mono tabular-nums font-medium shrink-0 ${moneyCls}`}>
                      {fmtEur(exp.monthlyEur)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-between text-xs sm:text-sm font-semibold">
                <span>Total Monthly Budget</span>
                <span className={`font-mono tabular-nums ${moneyCls}`}>
                  {fmtEur(computed.fireMonthlyExpensesEffective)}
                </span>
              </div>
            </div>
          </div>
        </article>
      )}

      {/* Two-Horizon Goals (1A & 1B) */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4 shadow-sm">
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {L.nearTermTitle}
                </div>
                <h2 className="text-base font-semibold mt-0.5">Near-Term Cash Runway</h2>
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 tabular-nums">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                {computed.totalNearTermNeeds > 0
                  ? `${(computed.totalAvailableLiquid / computed.totalNearTermNeeds).toFixed(1)}×`
                  : '∞'}{' '}
                liquid cover
              </span>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400">
                  Earmarked Cash vs Out-of-Pocket Need
                </span>
                <span className="font-semibold tabular-nums">
                  {computed.worksEarmarkPct.toFixed(1)}%{' '}
                  <span className="text-amber-600 dark:text-amber-400 font-normal">
                    (<span className={moneyCls}>{fmtEurSigned(computed.difVsWorks)}</span>)
                  </span>
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-indigo-500 transition-all duration-200"
                  style={{ width: `${Math.min(100, Math.max(0, computed.worksEarmarkPct))}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div className="space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 pb-1 border-b border-slate-100 dark:border-slate-800">
                  Needs
                </div>
                <div className="space-y-1.5 text-xs sm:text-sm">
                  {nearTermNeeds.map((row) => (
                    <div key={row.label} className="flex justify-between gap-2">
                      <span className="truncate">{row.label}</span>
                      <span className={`font-mono tabular-nums font-medium shrink-0 ${moneyCls}`}>
                        {fmtEur(row.value)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-between text-xs sm:text-sm font-semibold">
                  <span>Total Needs</span>
                  <span className={`font-mono tabular-nums ${moneyCls}`}>
                    {fmtEur(computed.totalNearTermNeeds)}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 pb-1 border-b border-slate-100 dark:border-slate-800">
                  Available Liquid
                </div>
                <div className="space-y-1.5 text-xs sm:text-sm">
                  {nearTermLiquid.map((row) => (
                    <div key={row.label} className="flex justify-between gap-2">
                      <span className="truncate">{row.label}</span>
                      <span className={`font-mono tabular-nums font-medium shrink-0 ${moneyCls}`}>
                        {fmtEur(row.value)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-between text-xs sm:text-sm font-semibold">
                  <span>Total Liquid</span>
                  <span className={`font-mono tabular-nums ${moneyCls}`}>
                    {fmtEur(computed.totalAvailableLiquid)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-slate-100 dark:bg-slate-800/80 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Post-Works Liquid Portfolio
            </span>
            <span className={`text-sm font-semibold font-mono tabular-nums ${moneyCls}`}>
              {fmtEur(computed.postWorksLiquid)}
            </span>
          </div>
        </article>

        <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4 shadow-sm">
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {L.longTermTitle}
                </div>
                <h2 className="text-base font-semibold mt-0.5">Debt-Free &amp; Long-Term Target</h2>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-800 tabular-nums ${freedomTextCls}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${freedomBgCls}`} />
                {computed.longTermSurplus >= 0
                  ? 'Target funded'
                  : `+${computed.growthNeeded.toFixed(2)}% growth to close`}
              </span>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400">
                  Long-Term Available vs Target Needs
                </span>
                <span className="font-semibold tabular-nums">{computed.fundedPct.toFixed(1)}%</span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-200 ${freedomBgCls}`}
                  style={{ width: `${Math.min(100, Math.max(0, computed.fundedPct))}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                <span>
                  Available:{' '}
                  <strong className={`text-slate-900 dark:text-slate-100 ${moneyCls}`}>
                    {fmtEur(computed.totalLongTermAvailable)}
                  </strong>
                </span>
                <span>
                  Target:{' '}
                  <strong className={`text-slate-900 dark:text-slate-100 ${moneyCls}`}>
                    {fmtEur(computed.totalLongTermNeeds)}
                  </strong>
                </span>
                {computed.breakevenBtcUsd !== null && (
                  <span>
                    BTC breakeven:{' '}
                    <strong className="text-slate-900 dark:text-slate-100">
                      {fmtUsd(computed.breakevenBtcUsd)}
                    </strong>
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div className="space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 pb-1 border-b border-slate-100 dark:border-slate-800">
                  Needs
                </div>
                <div className="space-y-1.5 text-xs sm:text-sm">
                  {longTermNeeds.map((row) => (
                    <div key={row.label} className="flex justify-between gap-2">
                      <span className="truncate">{row.label}</span>
                      <span className={`font-mono tabular-nums font-medium shrink-0 ${moneyCls}`}>
                        {fmtEur(row.value)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-between text-xs sm:text-sm font-semibold">
                  <span>Total Target</span>
                  <span className={`font-mono tabular-nums ${moneyCls}`}>
                    {fmtEur(computed.totalLongTermNeeds)}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 pb-1 border-b border-slate-100 dark:border-slate-800">
                  Available
                </div>
                <div className="space-y-1.5 text-xs sm:text-sm">
                  <div className="flex justify-between gap-2">
                    <span>Post-works liquid</span>
                    <span className={`font-mono tabular-nums font-medium ${moneyCls}`}>
                      {fmtEur(computed.postWorksLiquid)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="truncate">
                      {L.btcLongTerm} ({data.btcLongTermQty.toFixed(2)})
                    </span>
                    <span className={`font-mono tabular-nums font-medium shrink-0 ${moneyCls}`}>
                      {fmtEur(computed.btcLongTerm)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2 text-slate-500 dark:text-slate-400">
                    <span>{L.pensions} (excluded)</span>
                    <span className={`font-mono tabular-nums ${moneyCls}`}>
                      {fmtEur(data.pensionsEur)}
                    </span>
                  </div>
                </div>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-between text-xs sm:text-sm font-semibold">
                  <span>Total Available</span>
                  <span className={`font-mono tabular-nums ${moneyCls}`}>
                    {fmtEur(computed.totalLongTermAvailable)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-slate-100 dark:bg-slate-800/80 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Long-Term Surplus / (Shortfall)
            </span>
            <span
              className={`text-sm font-semibold font-mono tabular-nums ${freedomTextCls} ${moneyCls}`}
            >
              {fmtEurSigned(computed.longTermSurplus)}
            </span>
          </div>
        </article>
      </section>
    </div>
  );
}
