import { useState, useEffect, useMemo } from 'react';
import { X, Upload, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  PortfolioData,
  SheetCellUpdate,
  CsvImportResult,
  parseBrokerCsv,
} from '../services/portfolioSheets';

interface Props {
  open: boolean;
  data: PortfolioData;
  onClose: () => void;
  onRequestSave: (actionDescription: string, updates: SheetCellUpdate[]) => void;
}

type DrawerTab = 'stocks' | 'crypto' | 'debt' | 'csv';

export function UpdateDrawer({ open, data, onClose, onRequestSave }: Props) {
  const brokers = useMemo(
    () => Array.from(new Set(data.holdings.map((h) => h.broker))),
    [data.holdings]
  );
  const [tab, setTab] = useState<DrawerTab>('stocks');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [csvBroker, setCsvBroker] = useState<string>('');
  const [csvResult, setCsvResult] = useState<CsvImportResult | null>(null);
  const [csvError, setCsvError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const next: Record<string, string> = {};
    data.holdings.forEach((h) => (next[h.cellRange] = String(h.shares)));
    data.brokerCash.forEach((c) => (next[c.cellRange] = String(c.cashEur)));
    data.crypto.forEach((c) => (next[c.cellRange] = String(c.btc)));
    data.mortgages.forEach((m) => (next[m.cellRange] = String(m.capitalOwedEur)));
    data.pensions.forEach((p) => (next[p.cellRange] = String(p.valueEur)));
    setDrafts(next);
    setCsvBroker((prev) => (prev && brokers.includes(prev) ? prev : brokers[0] || ''));
    setCsvResult(null);
    setCsvError(null);
  }, [open, data, brokers]);

  if (!open) return null;

  const collectManualUpdates = (): SheetCellUpdate[] => {
    const updates: SheetCellUpdate[] = [];

    data.holdings.forEach((h) => {
      const val = Number(drafts[h.cellRange]);
      if (Number.isFinite(val) && Math.abs(val - h.shares) > 1e-6) {
        updates.push({
          range: h.cellRange,
          label: `${h.broker} · ${h.ticker}`,
          oldValue: h.shares,
          newValue: val,
          unit: 'shares',
        });
      }
    });

    data.brokerCash.forEach((c) => {
      const val = Number(drafts[c.cellRange]);
      if (Number.isFinite(val) && Math.abs(val - c.cashEur) > 1e-2) {
        updates.push({
          range: c.cellRange,
          label: `Cash at ${c.broker}`,
          oldValue: c.cashEur,
          newValue: val,
          unit: 'EUR',
        });
      }
    });

    data.crypto.forEach((c) => {
      const val = Number(drafts[c.cellRange]);
      if (Number.isFinite(val) && Math.abs(val - c.btc) > 1e-8) {
        updates.push({
          range: c.cellRange,
          label: `${c.wallet} (${c.earmark})`,
          oldValue: c.btc,
          newValue: val,
          unit: 'BTC',
        });
      }
    });

    data.mortgages.forEach((m) => {
      const val = Number(drafts[m.cellRange]);
      if (Number.isFinite(val) && Math.abs(val - m.capitalOwedEur) > 1e-2) {
        updates.push({
          range: m.cellRange,
          label: `Mortgage · ${m.loan}`,
          oldValue: m.capitalOwedEur,
          newValue: val,
          unit: 'EUR',
        });
      }
    });

    data.pensions.forEach((p) => {
      const val = Number(drafts[p.cellRange]);
      if (Number.isFinite(val) && Math.abs(val - p.valueEur) > 1e-2) {
        updates.push({
          range: p.cellRange,
          label: p.plan,
          oldValue: p.valueEur,
          newValue: val,
          unit: 'EUR',
        });
      }
    });

    return updates;
  };

  const pendingManual = collectManualUpdates();

  const handleFileUpload = async (file: File | undefined) => {
    if (!file || !csvBroker) return;
    setCsvError(null);
    try {
      const text = await file.text();
      const result = parseBrokerCsv(csvBroker, text, data.holdings);
      if (
        result.matchedUpdates.length === 0 &&
        result.unchangedCount === 0 &&
        result.unmatchedTickers.length === 0
      ) {
        setCsvError(
          `Could not find ticker and share-quantity columns in "${file.name}". Export a positions or activity statement CSV from ${csvBroker}.`
        );
        setCsvResult(null);
        return;
      }
      setCsvResult(result);
    } catch (err) {
      setCsvError(err instanceof Error ? err.message : 'Failed to parse CSV file.');
      setCsvResult(null);
    }
  };

  const setField = (range: string, value: string) =>
    setDrafts((prev) => ({ ...prev, [range]: value }));

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-950/50 backdrop-blur-sm">
      <div className="w-full max-w-xl bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 h-full flex flex-col shadow-2xl">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Update Portfolio Balances
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Edits write directly to raw input cells in {data.spreadsheetTitle} after confirmation.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close update drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pt-3 border-b border-slate-200 dark:border-slate-800 flex gap-1 overflow-x-auto whitespace-nowrap">
          {(
            [
              ['stocks', 'Stocks & Cash'],
              ['crypto', 'Bitcoin'],
              ['debt', 'Mortgages & Pensions'],
              ['csv', 'CSV Import'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors ${
                tab === id
                  ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {tab === 'stocks' && (
            <>
              {brokers.map((broker) => {
                const rows = data.holdings.filter((h) => h.broker === broker);
                return (
                  <div key={broker} className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {broker}
                    </h3>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                      {rows.map((h) => (
                        <div
                          key={h.cellRange}
                          className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                              {h.ticker}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              ${h.priceUsd.toFixed(2)} · €{Math.round(h.valueEur).toLocaleString('en-US')}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              step="any"
                              value={drafts[h.cellRange] ?? ''}
                              onChange={(e) => setField(h.cellRange, e.target.value)}
                              className="w-28 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-right text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                              aria-label={`${h.ticker} shares`}
                            />
                            <span className="text-xs text-slate-400 w-6">sh</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}

              {data.brokerCash.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Cash at Brokers (EUR)
                  </h3>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                    {data.brokerCash.map((c) => (
                      <div
                        key={c.cellRange}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {c.broker}
                        </span>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            step="any"
                            value={drafts[c.cellRange] ?? ''}
                            onChange={(e) => setField(c.cellRange, e.target.value)}
                            className="w-32 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-right text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            aria-label={`${c.broker} cash EUR`}
                          />
                          <span className="text-xs text-slate-400 w-6">€</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {tab === 'crypto' && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Bitcoin Wallets (BTC quantity)
              </h3>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                {data.crypto.map((c) => (
                  <div
                    key={c.cellRange}
                    className="px-3.5 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {c.wallet}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {c.earmark} · €{Math.round(c.valueEur).toLocaleString('en-US')}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        step="any"
                        value={drafts[c.cellRange] ?? ''}
                        onChange={(e) => setField(c.cellRange, e.target.value)}
                        className="w-32 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-right text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        aria-label={`${c.wallet} ${c.earmark} BTC`}
                      />
                      <span className="text-xs text-slate-400 w-7">BTC</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'debt' && (
            <div className="space-y-5">
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Mortgages — Capital Owed (EUR)
                </h3>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                  {data.mortgages.map((m) => (
                    <div
                      key={m.cellRange}
                      className="px-3.5 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {m.loan}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {m.property} · €{Math.round(m.monthlyPaymentEur)}/mo
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          step="any"
                          value={drafts[m.cellRange] ?? ''}
                          onChange={(e) => setField(m.cellRange, e.target.value)}
                          className="w-32 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-right text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          aria-label={`${m.loan} balance EUR`}
                        />
                        <span className="text-xs text-slate-400 w-5">€</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Pensions (EUR)
                </h3>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                  {data.pensions.map((p) => (
                    <div
                      key={p.cellRange}
                      className="px-3.5 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {p.plan}
                        </div>
                        {p.asOf && (
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            As of {p.asOf}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          step="any"
                          value={drafts[p.cellRange] ?? ''}
                          onChange={(e) => setField(p.cellRange, e.target.value)}
                          className="w-32 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-right text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          aria-label={`${p.plan} value EUR`}
                        />
                        <span className="text-xs text-slate-400 w-5">€</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'csv' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                  Select Broker
                </label>
                <div className="inline-flex flex-wrap rounded-lg p-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs gap-1">
                  {brokers.map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => {
                        setCsvBroker(b);
                        setCsvResult(null);
                        setCsvError(null);
                      }}
                      className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                        csvBroker === b
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {b}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/40 px-4 py-8 text-center cursor-pointer hover:border-indigo-500 transition-colors">
                <Upload className="w-6 h-6 text-indigo-500" />
                <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  Upload {csvBroker || 'broker'} positions CSV
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Supports IBKR Activity Statements (Open Positions) and flat Symbol/Quantity CSVs
                </div>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => handleFileUpload(e.target.files?.[0])}
                />
              </label>

              {csvError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{csvError}</span>
                </div>
              )}

              {csvResult && (
                <div className="space-y-3">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 text-xs space-y-1">
                    <div className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      <span>
                        {csvResult.matchedUpdates.length} position
                        {csvResult.matchedUpdates.length === 1 ? '' : 's'} changed ·{' '}
                        {csvResult.unchangedCount} unchanged
                      </span>
                    </div>
                    {csvResult.unmatchedTickers.length > 0 && (
                      <p className="text-slate-500 dark:text-slate-400">
                        Not yet in your {csvBroker} rows (add new rows in Sheets if needed):{' '}
                        {csvResult.unmatchedTickers
                          .map((u) => `${u.ticker} (${u.shares})`)
                          .join(', ')}
                      </p>
                    )}
                  </div>

                  {csvResult.matchedUpdates.length > 0 && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                      {csvResult.matchedUpdates.map((u) => (
                        <div
                          key={u.range}
                          className="px-3.5 py-2.5 flex items-center justify-between text-xs"
                        >
                          <span className="font-medium text-slate-900 dark:text-slate-100">
                            {u.label}
                          </span>
                          <span className="font-mono tabular-nums">
                            <span className="text-slate-400 line-through">{u.oldValue}</span>{' '}
                            <span className="text-slate-400">→</span>{' '}
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                              {u.newValue} sh
                            </span>
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between gap-3">
          {tab === 'csv' ? (
            <>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {csvResult?.matchedUpdates.length
                  ? `${csvResult.matchedUpdates.length} update(s) ready`
                  : 'Upload a CSV to preview changes'}
              </span>
              <button
                type="button"
                disabled={!csvResult || csvResult.matchedUpdates.length === 0}
                onClick={() =>
                  csvResult &&
                  onRequestSave(`Import ${csvBroker} CSV share counts`, csvResult.matchedUpdates)
                }
                className="px-4 py-2 rounded-lg text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Review &amp; Save to Sheet
              </button>
            </>
          ) : (
            <>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {pendingManual.length > 0
                  ? `${pendingManual.length} unsaved change${pendingManual.length === 1 ? '' : 's'}`
                  : 'No changes yet'}
              </span>
              <button
                type="button"
                disabled={pendingManual.length === 0}
                onClick={() => onRequestSave('Update portfolio balances', pendingManual)}
                className="px-4 py-2 rounded-lg text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Review &amp; Save ({pendingManual.length})
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
