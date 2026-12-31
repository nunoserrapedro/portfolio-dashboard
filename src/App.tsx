import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  RefreshCw,
  SlidersHorizontal,
  Eye,
  EyeOff,
  PencilLine,
  LogOut,
  ExternalLink,
  Sun,
  Moon,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import {
  initGoogleAuth,
  resolveClientId,
  saveClientId,
  isClientIdConfigured,
  revokeAccessToken,
  clearAccessToken,
} from './services/googleAuth';
import {
  getSavedSpreadsheetId,
  saveSpreadsheetId,
  DriveSpreadsheet,
  PortfolioData,
  SheetCellUpdate,
  findPortfolioSpreadsheets,
  fetchPortfolioFromSheet,
  applySheetUpdates,
} from './services/portfolioSheets';
import { GoogleAuthorizeButton } from './components/GoogleAuthorizeButton';
import { AllocationCard } from './components/AllocationCard';
import { UpdateDrawer } from './components/UpdateDrawer';
import { ConfirmWriteModal } from './components/ConfirmWriteModal';

const UNI_FUND_DEFAULT_AMOUNT = 90_000;

function fmtEur(n: number): string {
  const sign = n < 0 ? '-' : '';
  return `${sign}€${Math.round(Math.abs(n)).toLocaleString('en-US')}`;
}

function fmtEurSigned(n: number): string {
  const sign = n > 0 ? '+' : n < 0 ? '-' : '';
  return `${sign}€${Math.round(Math.abs(n)).toLocaleString('en-US')}`;
}

function fmtCompactEur(n: number): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1e6) return `${sign}€${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}€${(abs / 1e3).toFixed(1)}k`;
  return `${sign}€${Math.round(abs)}`;
}

function fmtUsd(n: number): string {
  return `$${Math.round(n).toLocaleString('en-US')}`;
}

function extractSpreadsheetId(input: string): string {
  const match = input.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return (match ? match[1] : input).trim();
}

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() =>
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches
  );
  const [clientIdInput, setClientIdInput] = useState<string>(() => resolveClientId());
  const [spreadsheetInput, setSpreadsheetInput] = useState<string>(() => getSavedSpreadsheetId());
  const [showManualSheet, setShowManualSheet] = useState<boolean>(false);
  const [availableSheets, setAvailableSheets] = useState<DriveSpreadsheet[]>([]);
  const [data, setData] = useState<PortfolioData | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [needsAuth, setNeedsAuth] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [privacyMode, setPrivacyMode] = useState<boolean>(false);
  const [simulatorOpen, setSimulatorOpen] = useState<boolean>(false);
  const [btcUsdSim, setBtcUsdSim] = useState<number>(50000);
  const [stocksPctSim, setStocksPctSim] = useState<number>(0);
  const [includeUniFund, setIncludeUniFund] = useState<boolean>(false);

  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [pendingWrite, setPendingWrite] = useState<{
    actionDescription: string;
    updates: SheetCellUpdate[];
  } | null>(null);
  const [savingWrite, setSavingWrite] = useState<boolean>(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (window.google?.accounts?.oauth2) {
        if (isClientIdConfigured(clientIdInput)) {
          initGoogleAuth(clientIdInput);
        }
        window.clearInterval(timer);
      }
    }, 200);
    return () => window.clearInterval(timer);
  }, [clientIdInput]);

  const syncSheet = useCallback(
    async (interactive: boolean, overrideSheetId?: string) => {
      const activeClientId = clientIdInput.trim();
      if (!isClientIdConfigured(activeClientId)) {
        if (interactive) {
          setErrorMsg('Please enter your Google OAuth Client ID.');
        }
        return;
      }

      saveClientId(activeClientId);
      setLoading(true);
      setErrorMsg(null);
      try {
        let targetSheetId = extractSpreadsheetId(overrideSheetId ?? spreadsheetInput);

        // Auto-discover Portfolio spreadsheet via Google Drive metadata if none saved yet
        if (!targetSheetId) {
          const sheets = await findPortfolioSpreadsheets({
            interactive,
            clientId: activeClientId,
          });
          setAvailableSheets(sheets);
          setNeedsAuth(false);

          const bestMatch = sheets.find((s) => s.name.toLowerCase().includes('portfolio'));
          if (bestMatch) {
            targetSheetId = bestMatch.id;
            setSpreadsheetInput(bestMatch.id);
          } else {
            if (sheets.length === 0) {
              setErrorMsg('No Google Sheets found in your Drive. Paste a Sheet URL below to open one.');
              setShowManualSheet(true);
            }
            return;
          }
        }

        saveSpreadsheetId(targetSheetId);
        const fresh = await fetchPortfolioFromSheet(targetSheetId, {
          interactive,
          clientId: activeClientId,
        });
        setData(fresh);
        setNeedsAuth(false);
        setBtcUsdSim(Math.round(fresh.btcUsd));
        setStocksPctSim(0);
        setIncludeUniFund(fresh.uniFundEur > 0);

        // Load list of available sheets silently in the background for the switcher
        findPortfolioSpreadsheets({ interactive: false, clientId: activeClientId })
          .then((list) => {
            if (list.length > 0) setAvailableSheets(list);
          })
          .catch(() => {});
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (
          msg.includes('Not authenticated') ||
          msg.includes('interaction_required') ||
          msg.includes('popup_blocked') ||
          msg.includes('401 Unauthorized')
        ) {
          setNeedsAuth(true);
          if (msg.includes('401')) {
            clearAccessToken();
            setErrorMsg('Your Google session expired. Please sign in again.');
          }
        } else {
          setErrorMsg(msg);
        }
      } finally {
        setLoading(false);
      }
    },
    [spreadsheetInput, clientIdInput]
  );

  useEffect(() => {
    syncSheet(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleConfirmWrite = async () => {
    if (!pendingWrite || !data) return;
    setSavingWrite(true);
    setErrorMsg(null);
    try {
      await applySheetUpdates(data.spreadsheetId, pendingWrite.updates);
      const count = pendingWrite.updates.length;
      setPendingWrite(null);
      setDrawerOpen(false);
      await syncSheet(true, data.spreadsheetId);
      setToastMsg(`Updated ${count} ${count === 1 ? 'cell' : 'cells'} in ${data.spreadsheetTitle}.`);
      window.setTimeout(() => setToastMsg(null), 5000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('401')) {
        clearAccessToken();
        setNeedsAuth(true);
      }
      setErrorMsg(msg);
    } finally {
      setSavingWrite(false);
    }
  };

  const handleSignOut = () => {
    revokeAccessToken();
    setData(null);
    setAvailableSheets([]);
    setNeedsAuth(true);
    setDrawerOpen(false);
    setPendingWrite(null);
    setErrorMsg(null);
  };

  const computed = useMemo(() => {
    if (!data) return null;

    const btcDeltaRatio = data.btcUsd > 0 ? btcUsdSim / data.btcUsd : 1;
    const isBtcModified = Math.abs(btcUsdSim - Math.round(data.btcUsd)) > 25;
    const isStocksModified = stocksPctSim !== 0;
    const baseUniIncluded = data.uniFundEur > 0;
    const isUniModified = includeUniFund !== baseUniIncluded;
    const isModified = isBtcModified || isStocksModified || isUniModified;

    const otherStocks = data.otherStocksEur * (1 + stocksPctSim / 100);
    const btcPersonal = isBtcModified
      ? data.btcPersonalQty * btcUsdSim * data.usdToEur
      : data.btcPersonalEur;
    const btcLongTerm = isBtcModified
      ? data.btcLongTermQty * btcUsdSim * data.usdToEur
      : data.btcLongTermEur;
    const btcAll = isBtcModified ? btcPersonal + btcLongTerm : data.btcAllEur * btcDeltaRatio;

    const totalNearTermNeeds = data.worksOutOfPocketEur + data.shortTermTaxesEur;
    const totalAvailableLiquid =
      data.companySharesAfterTaxEur +
      otherStocks +
      btcPersonal +
      data.cashBrokersEur +
      data.earmarkedCashEur;
    const difVsWorks =
      data.companySharesAfterTaxEur + data.earmarkedCashEur - data.worksOutOfPocketEur;
    const worksEarmarkPct =
      data.worksOutOfPocketEur > 0
        ? ((data.companySharesAfterTaxEur + data.earmarkedCashEur) / data.worksOutOfPocketEur) * 100
        : 100;
    const postWorksLiquid = totalAvailableLiquid - totalNearTermNeeds;

    const totalMortgages = data.mortgage1Eur + data.mortgage2Eur + data.mortgage3Eur;
    const uniFund = includeUniFund
      ? data.uniFundEur > 0
        ? data.uniFundEur
        : UNI_FUND_DEFAULT_AMOUNT
      : 0;
    const totalLongTermNeeds = totalMortgages + uniFund;
    const totalLongTermAvailable = postWorksLiquid + btcLongTerm;
    const longTermSurplus = totalLongTermAvailable - totalLongTermNeeds;
    const fundedPct =
      totalLongTermNeeds > 0 ? (totalLongTermAvailable / totalLongTermNeeds) * 100 : 100;
    const growthNeeded =
      longTermSurplus < 0 && totalLongTermAvailable > 0
        ? (-longTermSurplus / totalLongTermAvailable) * 100
        : 0;

    const totalBtcQty = data.btcPersonalQty + data.btcLongTermQty;
    const breakevenBtcUsd =
      longTermSurplus < 0 && totalBtcQty * data.usdToEur > 0
        ? btcUsdSim + -longTermSurplus / (totalBtcQty * data.usdToEur)
        : null;

    const totalAssets =
      data.companySharesPreTaxEur +
      otherStocks +
      btcAll +
      data.totalCashEur +
      data.pensionsEur +
      data.realEstateEur;
    const totalLiabilities =
      totalMortgages + data.worksOutOfPocketEur + data.estTaxGainsEur + data.shortTermTaxesEur;
    const netWorth = totalAssets - totalLiabilities;
    const debtRatio = totalAssets > 0 ? (totalLiabilities / totalAssets) * 100 : 0;
    const equityRatio = 100 - debtRatio;
    const totalLiquidAll = data.companySharesPreTaxEur + otherStocks + btcAll + data.totalCashEur;

    const baseTotalAvailable =
      data.companySharesAfterTaxEur +
      data.otherStocksEur +
      data.btcPersonalEur +
      data.cashBrokersEur +
      data.earmarkedCashEur;
    const basePostWorks = baseTotalAvailable - totalNearTermNeeds;
    const baseLtSurplus =
      basePostWorks + data.btcLongTermEur - (totalMortgages + data.uniFundEur);
    const baseTotalAssets =
      data.companySharesPreTaxEur +
      data.otherStocksEur +
      data.btcAllEur +
      data.totalCashEur +
      data.pensionsEur +
      data.realEstateEur;
    const baseNetWorth = baseTotalAssets - totalLiabilities;

    return {
      isModified,
      otherStocks,
      btcPersonal,
      btcLongTerm,
      btcAll,
      totalNearTermNeeds,
      totalAvailableLiquid,
      difVsWorks,
      worksEarmarkPct,
      postWorksLiquid,
      totalMortgages,
      uniFund,
      totalLongTermNeeds,
      totalLongTermAvailable,
      longTermSurplus,
      fundedPct,
      growthNeeded,
      breakevenBtcUsd,
      totalAssets,
      totalLiabilities,
      netWorth,
      debtRatio,
      equityRatio,
      totalLiquidAll,
      nwDelta: netWorth - baseNetWorth,
      gapDelta: longTermSurplus - baseLtSurplus,
    };
  }, [data, btcUsdSim, stocksPctSim, includeUniFund]);

  const moneyCls = privacyMode ? 'privacy-blur' : '';
  const hasBakedClientId = Boolean(
    (import.meta.env?.VITE_GOOGLE_CLIENT_ID || '').trim() &&
      !(import.meta.env?.VITE_GOOGLE_CLIENT_ID || '').trim().startsWith('YOUR_CLIENT_ID')
  );
  const canSignIn = isClientIdConfigured(clientIdInput);

  // Unauthenticated Sign-In Screen (1-tap Google Sign-In, zero mock data, zero personal IDs)
  if (!data) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-4 py-12 bg-slate-50 dark:bg-slate-950">
        <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-7 shadow-lg space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                Portfolio Dashboard
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Private executive view synced directly with your Google Sheet.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          {!hasBakedClientId && (
            <div className="space-y-1.5">
              <label
                htmlFor="client-id-input"
                className="text-xs font-medium text-slate-600 dark:text-slate-400"
              >
                Google OAuth Client ID
              </label>
              <input
                id="client-id-input"
                type="text"
                value={clientIdInput}
                onChange={(e) => setClientIdInput(e.target.value)}
                placeholder="123456789-abc....apps.googleusercontent.com"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          )}

          {availableSheets.length > 0 && !needsAuth && (
            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Select your portfolio spreadsheet
              </div>
              <div className="max-h-52 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                {availableSheets.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setSpreadsheetInput(s.id);
                      syncSheet(true, s.id);
                    }}
                    className="w-full px-3.5 py-2.5 text-left text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2"
                  >
                    <span className="truncate">{s.name}</span>
                    <span className="text-indigo-600 dark:text-indigo-400 shrink-0">Open →</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs text-rose-700 dark:text-rose-300"
            >
              {errorMsg}
            </div>
          )}

          <div className="flex flex-col gap-3">
            <GoogleAuthorizeButton
              onClick={() => syncSheet(true)}
              label={loading ? 'Connecting...' : 'Sign in with Google'}
              disabled={loading || !canSignIn}
            />
            <div className="flex items-center justify-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>Automatically finds your Portfolio sheet · zero backend storage</span>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowManualSheet((v) => !v)}
              className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
            >
              {showManualSheet ? 'Hide manual Sheet URL' : 'Or specify a custom Sheet URL'}
            </button>
            {showManualSheet && (
              <div className="mt-2.5 space-y-1.5">
                <input
                  id="sheet-id-input"
                  type="text"
                  value={spreadsheetInput}
                  onChange={(e) => setSpreadsheetInput(e.target.value)}
                  placeholder="Optional: paste Google Sheets URL or ID"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                {spreadsheetInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setSpreadsheetInput('');
                      saveSpreadsheetId('');
                    }}
                    className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                  >
                    Clear saved sheet (auto-detect instead)
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!computed) return null;

  const freedomTone =
    computed.longTermSurplus >= 0
      ? 'emerald'
      : computed.fundedPct >= 90
      ? 'amber'
      : 'rose';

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

  const sheetUrl = `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}/edit`;
  const L = data.labels;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-5">
        {/* Top Bar */}
        <header className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">
                Portfolio Dashboard
              </h1>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Live Sync
              </span>
              {computed.isModified && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-900">
                  What-If Active
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              {availableSheets.length > 1 ? (
                <select
                  aria-label="Select spreadsheet"
                  value={data.spreadsheetId}
                  onChange={(e) => {
                    setSpreadsheetInput(e.target.value);
                    syncSheet(true, e.target.value);
                  }}
                  className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2 py-0.5 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  {availableSheets.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              ) : (
                <span>{data.spreadsheetTitle}</span>
              )}
              <span>·</span>
              <a
                href={sheetUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Open Sheet <ExternalLink className="w-3 h-3" />
              </a>
              <span>·</span>
              <span>
                Synced{' '}
                {new Date(data.syncedAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-3 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs tabular-nums">
              <span className="text-slate-500 dark:text-slate-400">
                USD→EUR{' '}
                <strong className="text-slate-900 dark:text-slate-100">
                  {data.usdToEur.toFixed(4)}
                </strong>
              </span>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <span className="text-slate-500 dark:text-slate-400">
                BTC{' '}
                <strong className="text-slate-900 dark:text-slate-100">
                  {fmtUsd(btcUsdSim)}
                </strong>
              </span>
            </div>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm transition-colors"
            >
              <PencilLine className="w-3.5 h-3.5" />
              Update Balances
            </button>

            <button
              type="button"
              onClick={() => syncSheet(true)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>

            <button
              type="button"
              onClick={() => setSimulatorOpen((o) => !o)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                simulatorOpen || computed.isModified
                  ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              What-If
            </button>

            <button
              type="button"
              onClick={() => setPrivacyMode((p) => !p)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800"
              title="Toggle privacy blur"
            >
              {privacyMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{privacyMode ? 'Show €' : 'Hide €'}</span>
            </button>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="p-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800"
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              className="p-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-500 hover:text-rose-600 border border-slate-200 dark:border-slate-800"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs text-rose-700 dark:text-rose-300 flex flex-wrap items-center justify-between gap-2"
          >
            <span>{errorMsg}</span>
            {needsAuth && (
              <GoogleAuthorizeButton
                onClick={() => syncSheet(true)}
                label="Re-authorize Google"
              />
            )}
          </div>
        )}

        {toastMsg && (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toastMsg}</span>
          </div>
        )}

        {simulatorOpen && (
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  What-If Scenario Simulator
                </span>
                {computed.isModified && (
                  <span className="text-xs font-medium tabular-nums px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                    vs Live Sheet: {fmtEurSigned(computed.nwDelta)} Net Worth ·{' '}
                    {fmtEurSigned(computed.gapDelta)} Target Gap
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setBtcUsdSim(Math.round(data.btcUsd));
                    setStocksPctSim(0);
                    setIncludeUniFund(data.uniFundEur > 0);
                  }}
                  className="px-2.5 py-1 rounded-md text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
                >
                  Reset to Live
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBtcUsdSim(Math.round(data.btcUsd));
                    setStocksPctSim(0);
                    setIncludeUniFund(true);
                  }}
                  className="px-2.5 py-1 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  + €90k Education
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBtcUsdSim(75000);
                    setStocksPctSim(0);
                    setIncludeUniFund(false);
                  }}
                  className="px-2.5 py-1 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  BTC $75k
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBtcUsdSim(100000);
                    setStocksPctSim(0);
                    setIncludeUniFund(true);
                  }}
                  className="px-2.5 py-1 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  BTC $100k + Edu
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
                  onChange={(e) => setBtcUsdSim(Number(e.target.value))}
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
                  <label
                    htmlFor="stocks-sim"
                    className="text-slate-500 dark:text-slate-400 font-medium"
                  >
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
                  onChange={(e) => setStocksPctSim(Number(e.target.value))}
                  className="w-full accent-indigo-600 cursor-pointer"
                />
                <div className="flex justify-between text-xs text-slate-400 tabular-nums">
                  <span>-40%</span>
                  <span>0%</span>
                  <span>+60%</span>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium">Include {L.uniFund}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Model €90,000 education reserve in target
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={includeUniFund}
                      onChange={(e) => setIncludeUniFund(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 rounded-full bg-slate-300 dark:bg-slate-700 peer-checked:bg-indigo-600 transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-transform peer-checked:after:translate-x-5" />
                  </label>
                </div>
                <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">
                    Sheet default: {fmtEur(data.uniFundEur)}
                  </span>
                  <span className="font-medium tabular-nums text-indigo-600 dark:text-indigo-400">
                    {includeUniFund ? `Included (${fmtEur(computed.uniFund)})` : 'Excluded (€0)'}
                  </span>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Executive KPI Strip */}
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-2 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Net Worth
              </span>
              <span className="text-xs font-medium tabular-nums px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                {computed.debtRatio.toFixed(1)}% debt
              </span>
            </div>
            <div className={`text-2xl font-semibold tracking-tight tabular-nums ${moneyCls}`}>
              {fmtEur(computed.netWorth)}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span className={moneyCls}>{fmtCompactEur(computed.totalAssets)}</span> assets ·{' '}
              <span className={moneyCls}>{fmtCompactEur(computed.totalLiabilities)}</span>{' '}
              liabilities
            </div>
          </article>

          <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-2 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Post-Works Liquid
              </span>
              <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                Net of near-term
              </span>
            </div>
            <div className={`text-2xl font-semibold tracking-tight tabular-nums ${moneyCls}`}>
              {fmtEur(computed.postWorksLiquid)}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span className={moneyCls}>{fmtCompactEur(computed.totalAvailableLiquid)}</span>{' '}
              liquid −{' '}
              <span className={moneyCls}>{fmtCompactEur(computed.totalNearTermNeeds)}</span> needs
            </div>
          </article>

          <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-2 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Earmarked Cash vs Needs
              </span>
              <span
                className={`text-xs font-semibold tabular-nums px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 ${
                  computed.difVsWorks >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {computed.worksEarmarkPct.toFixed(1)}%
              </span>
            </div>
            <div
              className={`text-2xl font-semibold tracking-tight tabular-nums ${
                computed.difVsWorks >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-400'
              } ${moneyCls}`}
            >
              {fmtEurSigned(computed.difVsWorks)}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span className={moneyCls}>
                {fmtCompactEur(data.companySharesAfterTaxEur + data.earmarkedCashEur)}
              </span>{' '}
              earmarked vs{' '}
              <span className={moneyCls}>{fmtCompactEur(data.worksOutOfPocketEur)}</span> needed
            </div>
          </article>

          <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-2 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Long-Term Target
              </span>
              <span
                className={`text-xs font-semibold tabular-nums px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 ${freedomTextCls}`}
              >
                {computed.fundedPct.toFixed(1)}% funded
              </span>
            </div>
            <div
              className={`text-2xl font-semibold tracking-tight tabular-nums ${freedomTextCls} ${moneyCls}`}
            >
              {fmtEurSigned(computed.longTermSurplus)}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {computed.longTermSurplus >= 0
                ? 'Target exceeded'
                : `+${computed.growthNeeded.toFixed(2)}% portfolio growth needed`}
            </div>
          </article>
        </section>

        {/* Two-Horizon Goals Row */}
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
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  <span>
                    Earmarked:{' '}
                    <strong className={`text-slate-900 dark:text-slate-100 ${moneyCls}`}>
                      {fmtEur(data.companySharesAfterTaxEur + data.earmarkedCashEur)}
                    </strong>
                  </span>
                  <span>
                    Needed:{' '}
                    <strong className={`text-slate-900 dark:text-slate-100 ${moneyCls}`}>
                      {fmtEur(data.worksOutOfPocketEur)}
                    </strong>
                  </span>
                  <span>
                    Broker cash:{' '}
                    <strong className={`text-slate-900 dark:text-slate-100 ${moneyCls}`}>
                      {fmtEur(data.cashBrokersEur)}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 pb-1 border-b border-slate-100 dark:border-slate-800">
                    Needs
                  </div>
                  <div className="space-y-1.5 text-xs sm:text-sm">
                    <div className="flex justify-between gap-2">
                      <span>{L.worksNeed}</span>
                      <span className={`font-mono tabular-nums font-medium ${moneyCls}`}>
                        {fmtEur(data.worksOutOfPocketEur)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2 text-slate-500 dark:text-slate-400">
                      <span>{L.shortTermTaxes}</span>
                      <span className={`font-mono tabular-nums ${moneyCls}`}>
                        {fmtEur(data.shortTermTaxesEur)}
                      </span>
                    </div>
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
                    <div className="flex justify-between gap-2">
                      <span>{L.otherStocks}</span>
                      <span className={`font-mono tabular-nums font-medium ${moneyCls}`}>
                        {fmtEur(computed.otherStocks)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>{L.earmarkedCash}</span>
                      <span className={`font-mono tabular-nums font-medium ${moneyCls}`}>
                        {fmtEur(data.earmarkedCashEur)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>
                        {L.btcPersonal}{' '}
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          ({data.btcPersonalQty.toFixed(3)})
                        </span>
                      </span>
                      <span className={`font-mono tabular-nums font-medium ${moneyCls}`}>
                        {fmtEur(computed.btcPersonal)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>{L.cashBrokers}</span>
                      <span className={`font-mono tabular-nums font-medium ${moneyCls}`}>
                        {fmtEur(data.cashBrokersEur)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2 text-slate-500 dark:text-slate-400">
                      <span>{L.companySharesAfterTax}</span>
                      <span className={`font-mono tabular-nums ${moneyCls}`}>
                        {fmtEur(data.companySharesAfterTaxEur)}
                      </span>
                    </div>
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
                  <span className="font-semibold tabular-nums">
                    {computed.fundedPct.toFixed(1)}%
                  </span>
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
                  {computed.breakevenBtcUsd !== null ? (
                    <span>
                      BTC breakeven:{' '}
                      <strong className="text-slate-900 dark:text-slate-100">
                        {fmtUsd(computed.breakevenBtcUsd)}
                      </strong>
                    </span>
                  ) : (
                    <span>
                      Buffer:{' '}
                      <strong className={`text-emerald-600 dark:text-emerald-400 ${moneyCls}`}>
                        {fmtEurSigned(computed.longTermSurplus)}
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
                    <div className="flex justify-between gap-2">
                      <span>{L.mortgage2}</span>
                      <span className={`font-mono tabular-nums font-medium ${moneyCls}`}>
                        {fmtEur(data.mortgage2Eur)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>{L.mortgage3}</span>
                      <span className={`font-mono tabular-nums font-medium ${moneyCls}`}>
                        {fmtEur(data.mortgage3Eur)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>{L.mortgage1}</span>
                      <span className={`font-mono tabular-nums font-medium ${moneyCls}`}>
                        {fmtEur(data.mortgage1Eur)}
                      </span>
                    </div>
                    <div
                      className={`flex justify-between gap-2 ${
                        includeUniFund ? '' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <span>{L.uniFund}</span>
                      <span
                        className={`font-mono tabular-nums ${includeUniFund ? 'font-medium' : ''} ${moneyCls}`}
                      >
                        {fmtEur(computed.uniFund)}
                      </span>
                    </div>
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
                      <span>Post-works liquid portfolio</span>
                      <span className={`font-mono tabular-nums font-medium ${moneyCls}`}>
                        {fmtEur(computed.postWorksLiquid)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>
                        {L.btcLongTerm}{' '}
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          ({data.btcLongTermQty.toFixed(2)} BTC)
                        </span>
                      </span>
                      <span className={`font-mono tabular-nums font-medium ${moneyCls}`}>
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

        {/* Balance Sheet & Allocation */}
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <article className="xl:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  2 · Balance Sheet
                </div>
                <h2 className="text-base font-semibold mt-0.5">Assets vs. Liabilities</h2>
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-500 dark:text-slate-400">Equity Ratio</div>
                <div className="text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {computed.equityRatio.toFixed(1)}% net equity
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
                  <div className="flex justify-between gap-2">
                    <span>{L.realEstate}</span>
                    <span className={`font-mono tabular-nums font-medium ${moneyCls}`}>
                      {fmtEur(data.realEstateEur)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>{L.pensions}</span>
                    <span className={`font-mono tabular-nums font-medium ${moneyCls}`}>
                      {fmtEur(data.pensionsEur)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>{L.otherStocks}</span>
                    <span className={`font-mono tabular-nums font-medium ${moneyCls}`}>
                      {fmtEur(computed.otherStocks)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>Cash</span>
                    <span className={`font-mono tabular-nums font-medium ${moneyCls}`}>
                      {fmtEur(data.totalCashEur)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>Bitcoin (all)</span>
                    <span className={`font-mono tabular-nums font-medium ${moneyCls}`}>
                      {fmtEur(computed.btcAll)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2 text-slate-500 dark:text-slate-400">
                    <span>{L.companySharesPreTax}</span>
                    <span className={`font-mono tabular-nums ${moneyCls}`}>
                      {fmtEur(data.companySharesPreTaxEur)}
                    </span>
                  </div>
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
                    <div className="flex justify-between gap-2">
                      <span>{L.mortgage2}</span>
                      <span className={`font-mono tabular-nums font-medium ${moneyCls}`}>
                        {fmtEur(data.mortgage2Eur)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>{L.worksNeed}</span>
                      <span className={`font-mono tabular-nums font-medium ${moneyCls}`}>
                        {fmtEur(data.worksOutOfPocketEur)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>{L.mortgage3}</span>
                      <span className={`font-mono tabular-nums font-medium ${moneyCls}`}>
                        {fmtEur(data.mortgage3Eur)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>{L.mortgage1}</span>
                      <span className={`font-mono tabular-nums font-medium ${moneyCls}`}>
                        {fmtEur(data.mortgage1Eur)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2 text-slate-500 dark:text-slate-400">
                      <span>{L.estTaxGains}</span>
                      <span className={`font-mono tabular-nums ${moneyCls}`}>
                        {fmtEur(data.estTaxGainsEur)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2 text-slate-500 dark:text-slate-400">
                      <span>{L.shortTermTaxes}</span>
                      <span className={`font-mono tabular-nums ${moneyCls}`}>
                        {fmtEur(data.shortTermTaxesEur)}
                      </span>
                    </div>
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
      </div>

      <UpdateDrawer
        open={drawerOpen}
        data={data}
        onClose={() => setDrawerOpen(false)}
        onRequestSave={(actionDescription, updates) =>
          setPendingWrite({ actionDescription, updates })
        }
      />

      <ConfirmWriteModal
        open={Boolean(pendingWrite)}
        spreadsheetTitle={data.spreadsheetTitle}
        actionDescription={pendingWrite?.actionDescription || ''}
        updates={pendingWrite?.updates || []}
        saving={savingWrite}
        onCancel={() => setPendingWrite(null)}
        onConfirm={handleConfirmWrite}
      />
    </div>
  );
}
