import { useMemo } from 'react';
import { Building2, Bitcoin, TrendingUp, Shield } from 'lucide-react';
import { PortfolioData } from '../services/portfolioSheets';
import { AllocationCard } from './AllocationCard';
import { ComputedMetrics, fmtCompactEur, fmtEur } from '../utils/format';

interface Props {
  data: PortfolioData;
  computed: ComputedMetrics;
  privacyMode: boolean;
  showZeroRows: boolean;
  onToggleZeroRows: () => void;
}

export function PortfolioTab({
  data,
  computed,
  privacyMode,
  showZeroRows,
  onToggleZeroRows,
}: Props) {
  const moneyCls = privacyMode ? 'privacy-blur' : '';
  const L = data.labels;

  const brokerGroups = useMemo(() => {
    const groups = new Map<string, typeof data.holdings>();
    data.holdings.forEach((h) => {
      const list = groups.get(h.broker) || [];
      list.push(h);
      groups.set(h.broker, list);
    });
    return Array.from(groups.entries()).map(([broker, items]) => {
      const sorted = [...items].sort((a, b) => b.valueEur - a.valueEur);
      const totalEur = sorted.reduce((s, i) => s + i.valueEur, 0);
      return { broker, items: sorted, totalEur };
    });
  }, [data.holdings]);

  const totalStocksBase = data.holdings.reduce((s, h) => s + h.valueEur, 0) || computed.otherStocks;

  const assetRows = [
    { label: L.realEstate, value: data.realEstateEur },
    { label: L.pensions, value: data.pensionsEur },
    { label: L.otherStocks, value: computed.otherStocks },
    { label: 'Cash', value: data.totalCashEur },
    { label: 'Bitcoin (all)', value: computed.btcAll },
    { label: L.companySharesPreTax, value: data.companySharesPreTaxEur },
  ].filter((r) => showZeroRows || Math.abs(r.value) > 0.5);

  const liabilityRows = [
    { label: L.mortgage2, value: data.mortgage2Eur },
    { label: L.worksNeed, value: data.worksOutOfPocketEur },
    { label: L.mortgage3, value: data.mortgage3Eur },
    { label: L.mortgage1, value: data.mortgage1Eur },
    { label: L.estTaxGains, value: data.estTaxGainsEur },
    { label: L.shortTermTaxes, value: data.shortTermTaxesEur },
  ].filter((r) => showZeroRows || Math.abs(r.value) > 0.5);

  const hiddenZeroCount =
    [
      data.companySharesPreTaxEur,
      data.estTaxGainsEur,
      data.shortTermTaxesEur,
    ].filter((v) => Math.abs(v) <= 0.5).length;

  return (
    <div className="space-y-5">
      {/* Row 1: Balance Sheet & Allocation Donut */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <article className="xl:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Balance Sheet
              </div>
              <h2 className="text-base font-semibold mt-0.5">Assets vs. Liabilities</h2>
            </div>
            <div className="flex items-center gap-3">
              {hiddenZeroCount > 0 && (
                <button
                  type="button"
                  onClick={onToggleZeroRows}
                  className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 underline underline-offset-2"
                >
                  {showZeroRows ? 'Hide €0 rows' : `Show €0 rows (${hiddenZeroCount})`}
                </button>
              )}
              <div className="text-right">
                <div className="text-xs text-slate-500 dark:text-slate-400">Equity Ratio</div>
                <div className="text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {computed.equityRatio.toFixed(1)}%
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="w-full h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
              <div
                className="h-full bg-indigo-500 transition-all duration-200"
                style={{ width: `${computed.equityRatio.toFixed(2)}%` }}
              />
              <div
                className="h-full bg-rose-500/80 transition-all duration-200"
                style={{ width: `${computed.debtRatio.toFixed(2)}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-sm bg-indigo-500" />
                Net Worth:{' '}
                <strong className={`text-slate-900 dark:text-slate-100 ${moneyCls}`}>
                  {fmtEur(computed.netWorth)}
                </strong>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-sm bg-rose-500/80" />
                Liabilities:{' '}
                <strong className={`text-slate-900 dark:text-slate-100 ${moneyCls}`}>
                  {fmtEur(computed.totalLiabilities)}
                </strong>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-1">
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 pb-1 border-b border-slate-100 dark:border-slate-800">
                <span>Assets</span>
                <span>EUR</span>
              </div>
              <div className="space-y-1.5 text-xs sm:text-sm">
                {assetRows.map((row) => (
                  <div
                    key={row.label}
                    className={`flex justify-between gap-2 ${
                      Math.abs(row.value) <= 0.5 ? 'text-slate-400' : ''
                    }`}
                  >
                    <span className="truncate">{row.label}</span>
                    <span className={`font-mono tabular-nums font-medium shrink-0 ${moneyCls}`}>
                      {fmtEur(row.value)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-between text-xs sm:text-sm font-semibold">
                <span>Total Assets</span>
                <span className={`font-mono tabular-nums ${moneyCls}`}>
                  {fmtEur(computed.totalAssets)}
                </span>
              </div>
            </div>

            <div className="space-y-2 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex justify-between text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 pb-1 border-b border-slate-100 dark:border-slate-800">
                  <span>Liabilities</span>
                  <span>EUR</span>
                </div>
                <div className="space-y-1.5 text-xs sm:text-sm">
                  {liabilityRows.map((row) => (
                    <div
                      key={row.label}
                      className={`flex justify-between gap-2 ${
                        Math.abs(row.value) <= 0.5 ? 'text-slate-400' : ''
                      }`}
                    >
                      <span className="truncate">{row.label}</span>
                      <span className={`font-mono tabular-nums font-medium shrink-0 ${moneyCls}`}>
                        {fmtEur(row.value)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-between text-xs sm:text-sm font-semibold">
                <span>Total Liabilities</span>
                <span className={`font-mono tabular-nums ${moneyCls}`}>
                  {fmtEur(computed.totalLiabilities)}
                </span>
              </div>
            </div>
          </div>
        </article>

        <AllocationCard
          googlePreTaxEur={data.companySharesPreTaxEur}
          otherStocksEur={computed.otherStocks}
          btcAllEur={computed.btcAll}
          totalCashEur={data.totalCashEur}
          pensionsEur={data.pensionsEur}
          realEstateEur={data.realEstateEur}
          totalLiquidAll={computed.totalLiquidAll}
          totalAssets={computed.totalAssets}
          privacyMode={privacyMode}
        />
      </section>

      {/* Row 2: Real Estate Portfolio */}
      {data.properties.length > 0 && (
        <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5" />
                Real Estate
              </div>
              <h2 className="text-base font-semibold mt-0.5">Properties, Equity &amp; Net Yields</h2>
            </div>
            {data.rentalPortfolioYield > 0 && (
              <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 tabular-nums">
                Rental net yield: {(data.rentalPortfolioYield * 100).toFixed(2)}%
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {data.properties.map((prop) => {
              const eqPct = prop.valueEur > 0 ? (prop.equityEur / prop.valueEur) * 100 : 100;
              return (
                <div
                  key={prop.name}
                  className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                      {prop.name}
                    </div>
                    <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shrink-0 tabular-nums">
                      {prop.isOwnHome ? 'Own home' : `${(prop.netYield * 100).toFixed(1)}%`}
                    </span>
                  </div>

                  <div className="space-y-1 text-xs tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">Valuation</span>
                      <span className={`font-mono font-medium ${moneyCls}`}>
                        {fmtCompactEur(prop.valueEur)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">Equity</span>
                      <span
                        className={`font-mono font-medium text-emerald-600 dark:text-emerald-400 ${moneyCls}`}
                      >
                        {fmtCompactEur(prop.equityEur)} ({eqPct.toFixed(0)}%)
                      </span>
                    </div>
                    {prop.debtEur > 0 && (
                      <div className="flex justify-between">
                        <span className="text-slate-500 dark:text-slate-400">Debt</span>
                        <span className={`font-mono text-rose-600 dark:text-rose-400 ${moneyCls}`}>
                          {fmtCompactEur(prop.debtEur)}
                        </span>
                      </div>
                    )}
                    {!prop.isOwnHome && prop.netRentMonthlyEur > 0 && (
                      <div className="flex justify-between pt-1 border-t border-slate-200 dark:border-slate-800">
                        <span className="text-slate-500 dark:text-slate-400">Net rent</span>
                        <span className={`font-mono font-semibold ${moneyCls}`}>
                          {fmtEur(prop.netRentMonthlyEur)}/mo
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </article>
      )}

      {/* Row 3: Stocks by Broker & Bitcoin Wallets */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {brokerGroups.length > 0 && (
          <article className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5" />
                  Equities
                </div>
                <h2 className="text-base font-semibold mt-0.5">
                  Stocks by Broker ({data.holdings.length} positions)
                </h2>
              </div>
              <span className={`text-sm font-semibold font-mono tabular-nums ${moneyCls}`}>
                {fmtEur(totalStocksBase)}
              </span>
            </div>

            <div className="space-y-4">
              {brokerGroups.map((group) => (
                <div key={group.broker} className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 pb-1 border-b border-slate-100 dark:border-slate-800">
                    <span>{group.broker}</span>
                    <span className={`font-mono tabular-nums ${moneyCls}`}>
                      {fmtEur(group.totalEur)} (
                      {totalStocksBase > 0
                        ? ((group.totalEur / totalStocksBase) * 100).toFixed(0)
                        : 0}
                      %)
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {group.items.map((h) => {
                      const pct = totalStocksBase > 0 ? (h.valueEur / totalStocksBase) * 100 : 0;
                      return (
                        <div
                          key={h.cellRange}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950/50 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {h.ticker}
                            </span>
                            <span className="text-slate-500 dark:text-slate-400 tabular-nums truncate">
                              {h.shares} sh
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                            <span className={moneyCls}>{fmtCompactEur(h.valueEur)}</span>
                            <span
                              className={`w-10 text-right ${
                                pct >= 10
                                  ? 'font-semibold text-amber-600 dark:text-amber-400'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {pct.toFixed(1)}%
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </article>
        )}

        {data.crypto.length > 0 && (
          <article className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Bitcoin className="w-3.5 h-3.5" />
                  Crypto
                </div>
                <h2 className="text-base font-semibold mt-0.5">Bitcoin Wallets</h2>
              </div>
              <span className="text-xs font-mono font-semibold tabular-nums px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
                {(data.btcPersonalQty + data.btcLongTermQty).toFixed(3)} BTC
              </span>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.crypto.map((c) => {
                const liveEur =
                  data.btcPersonalQty + data.btcLongTermQty > 0
                    ? (c.btc / (data.btcPersonalQty + data.btcLongTermQty)) * computed.btcAll
                    : c.valueEur;
                return (
                  <div
                    key={c.cellRange}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {c.wallet}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">{c.earmark}</div>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className={`font-semibold ${moneyCls}`}>{fmtEur(liveEur)}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">{c.btc} BTC</div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-semibold">
              <span>Total Bitcoin</span>
              <span className={`font-mono tabular-nums ${moneyCls}`}>{fmtEur(computed.btcAll)}</span>
            </div>
          </article>
        )}
      </section>

      {/* Row 4: Insurance Summary (Personal vs Company) */}
      {data.insurance.byType.length > 0 && (
        <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5" />
                Protection
              </div>
              <h2 className="text-base font-semibold mt-0.5">Insurance Summary</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
              <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                Personal:{' '}
                <strong className={moneyCls}>
                  {fmtEur(data.insurance.personalAnnualEur)}/yr
                </strong>
              </span>
              {data.insurance.companyAnnualEur > 0 && (
                <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  Company:{' '}
                  <strong className={moneyCls}>
                    {fmtEur(data.insurance.companyAnnualEur)}/yr
                  </strong>
                </span>
              )}
              <span className="px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold">
                Total:{' '}
                <span className={moneyCls}>{fmtEur(data.insurance.totalAnnualEur / 12)}/mo</span>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {data.insurance.byType.map((row) => (
              <div
                key={row.type}
                className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {row.type}
                  </span>
                  <span className={`text-xs font-mono font-semibold tabular-nums ${moneyCls}`}>
                    {fmtEur(row.totalMonthlyEur)}/mo
                  </span>
                </div>
                <div className="space-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  <div className="flex justify-between">
                    <span>Personal</span>
                    <span className={`font-mono text-slate-700 dark:text-slate-300 ${moneyCls}`}>
                      {fmtEur(row.personalAnnualEur)}/yr
                    </span>
                  </div>
                  {row.companyAnnualEur > 0 && (
                    <div className="flex justify-between">
                      <span>Company</span>
                      <span className={`font-mono text-slate-700 dark:text-slate-300 ${moneyCls}`}>
                        {fmtEur(row.companyAnnualEur)}/yr
                      </span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </article>
      )}
    </div>
  );
}
