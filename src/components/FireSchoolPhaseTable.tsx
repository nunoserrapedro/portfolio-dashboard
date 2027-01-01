import { GraduationCap } from 'lucide-react';
import { ComputedMetrics, fmtEur, fmtEurSigned } from '../utils/format';

interface Props {
  computed: ComputedMetrics;
  drawdownRate: number;
  totalRemainingTuitionCashEur: number;
  impliedPermanentCapitalEur: number;
  privacyMode: boolean;
}

export function FireSchoolPhaseTable({
  computed,
  drawdownRate,
  totalRemainingTuitionCashEur,
  impliedPermanentCapitalEur,
  privacyMode,
}: Props) {
  const moneyCls = privacyMode ? 'privacy-blur' : '';
  const phases = computed.firePhases;
  if (phases.length === 0) return null;

  const remainingTuition = totalRemainingTuitionCashEur || 48401;
  const impliedCapital = impliedPermanentCapitalEur || 453762;
  const overstatement = Math.max(0, impliedCapital - remainingTuition);

  return (
    <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 inline-flex items-center gap-1.5">
            <GraduationCap className="w-3.5 h-3.5" />
            Projected FIRE by School Phase
          </div>
          <h2 className="text-base font-semibold mt-0.5">
            Net Rent + {(drawdownRate * 100).toFixed(1)}% Post-Works Liquid (Pensions Excluded)
          </h2>
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          Rent:{' '}
          <strong className={`text-slate-900 dark:text-slate-100 ${moneyCls}`}>
            {fmtEur(computed.fireMonthlyIncomeBase)}/mo
          </strong>
          {' · '}
          {(drawdownRate * 100).toFixed(1)}% Liquid:{' '}
          <strong className={`text-indigo-600 dark:text-indigo-400 ${moneyCls}`}>
            {fmtEur(computed.fireMonthlyLiquidDrawdown)}/mo
          </strong>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <th className="py-2 pr-3 font-semibold">Phase</th>
              <th className="py-2 px-2 text-right font-semibold whitespace-nowrap">
                Expenses (€/mo)
              </th>
              <th className="py-2 px-2 text-right font-semibold whitespace-nowrap">
                Rent-Only Gap (€/mo)
              </th>
              <th className="py-2 px-2 text-right font-semibold whitespace-nowrap">
                With {(drawdownRate * 100).toFixed(0)}% Liquid (€/mo)
              </th>
              <th className="py-2 pl-2 text-right font-semibold whitespace-nowrap">
                Tuition Cash (€)
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {phases.map((phase) => {
              const isSurplus = phase.withLiquidDrawdownEur >= 0;
              return (
                <tr
                  key={phase.label}
                  className={
                    isSurplus ? 'bg-emerald-50/40 dark:bg-emerald-950/20' : ''
                  }
                >
                  <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100">
                    <div>{phase.label}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {phase.kidsCount > 0
                        ? `${phase.kidsCount} in private${
                            phase.monthsInPhase > 0 ? ` · ${phase.monthsInPhase} mos` : ''
                          }`
                        : '0 in private · Steady State'}
                    </div>
                  </td>
                  <td
                    className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap ${moneyCls}`}
                  >
                    {fmtEur(phase.expensesMonthlyEur)}
                  </td>
                  <td
                    className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap ${
                      phase.rentOnlyGapEur >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-600 dark:text-slate-300'
                    } ${moneyCls}`}
                  >
                    {fmtEurSigned(phase.rentOnlyGapEur)}
                  </td>
                  <td
                    className={`py-2.5 px-2 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                      isSurplus
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    } ${moneyCls}`}
                  >
                    {fmtEurSigned(phase.withLiquidDrawdownEur)}
                  </td>
                  <td
                    className={`py-2.5 pl-2 text-right font-mono tabular-nums whitespace-nowrap text-slate-600 dark:text-slate-300 ${moneyCls}`}
                  >
                    {fmtEur(phase.remainingTuitionCashEur)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Footer KPI */}
      <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
        <div className="font-medium text-slate-800 dark:text-slate-200">
          Total Remaining Tuition Cash (Jan 2027 – Aug 2032):{' '}
          <strong className={`text-indigo-600 dark:text-indigo-400 font-mono ${moneyCls}`}>
            {fmtEur(remainingTuition)}
          </strong>
        </div>
        <div className="text-slate-500 dark:text-slate-400">
          vs. <strong className={`font-mono ${moneyCls}`}>{fmtEur(impliedCapital)}</strong> implied
          permanent {(drawdownRate * 100).toFixed(0)}% SWR capital (
          <span className={`text-emerald-600 dark:text-emerald-400 font-semibold ${moneyCls}`}>
            {fmtEur(overstatement)}
          </span>{' '}
          saved)
        </div>
      </div>
    </article>
  );
}
