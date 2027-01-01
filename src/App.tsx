import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  RefreshCw,
  Eye,
  EyeOff,
  PencilLine,
  LogOut,
  ExternalLink,
  Sun,
  Moon,
  CheckCircle2,
  ShieldCheck,
  MoreHorizontal,
  LayoutDashboard,
  Flame,
  Receipt,
  PieChart,
  Sparkles,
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
  HistoryPoint,
  findPortfolioSpreadsheets,
  fetchPortfolioFromSheet,
  applySheetUpdates,
  logHistorySnapshot,
  buildLiquidPctFormulaFix,
} from './services/portfolioSheets';
import { ComputedMetrics, fmtUsd } from './utils/format';
import { GoogleAuthorizeButton } from './components/GoogleAuthorizeButton';
import { OverviewTab } from './components/OverviewTab';
import { FireGoalsTab } from './components/FireGoalsTab';
import { ExpensesTab } from './components/ExpensesTab';
import { PortfolioTab } from './components/PortfolioTab';
import { AnalysisTab } from './components/AnalysisTab';
import { UpdateDrawer } from './components/UpdateDrawer';
import { ConfirmWriteModal } from './components/ConfirmWriteModal';

const UNI_FUND_DEFAULT_AMOUNT = 90_000;

type AppTab = 'overview' | 'fire' | 'expenses' | 'portfolio' | 'analysis';

type PendingWriteAction =
  | {
      kind: 'cells';
      actionDescription: string;
      updates: SheetCellUpdate[];
    }
  | {
      kind: 'snapshot';
      actionDescription: string;
      updates: SheetCellUpdate[];
      snapshot: HistoryPoint;
    };

function extractSpreadsheetId(input: string): string {
  const match = input.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return (match ? match[1] : input).trim();
}

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() =>
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches
  );
  const [activeTab, setActiveTab] = useState<AppTab>(() => {
    if (typeof window !== 'undefined') {
      const qs = new URLSearchParams(window.location.search);
      if (
        qs.get('bank_callback') === '1' ||
        qs.get('tab') === 'expenses' ||
        (qs.get('code') && qs.get('state'))
      ) {
        return 'expenses';
      }
    }
    return 'overview';
  });
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const [clientIdInput, setClientIdInput] = useState<string>(() => resolveClientId());
  const [spreadsheetInput, setSpreadsheetInput] = useState<string>(() => getSavedSpreadsheetId());
  const [showManualSheet, setShowManualSheet] = useState<boolean>(false);
  const [availableSheets, setAvailableSheets] = useState<DriveSpreadsheet[]>([]);
  const [data, setData] = useState<PortfolioData | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [needsAuth, setNeedsAuth] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Display & What-If state
  const [privacyMode, setPrivacyMode] = useState<boolean>(false);
  const [showZeroRows, setShowZeroRows] = useState<boolean>(false);
  const [btcUsdSim, setBtcUsdSim] = useState<number>(50000);
  const [stocksPctSim, setStocksPctSim] = useState<number>(0);
  const [includeUniFund, setIncludeUniFund] = useState<boolean>(false);
  const [mortgagesPaidOff, setMortgagesPaidOff] = useState<boolean>(false);
  const [includeDrawdown, setIncludeDrawdown] = useState<boolean>(true);

  // Edit drawer & confirmation modal
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [pendingWrite, setPendingWrite] = useState<PendingWriteAction | null>(null);
  const [savingWrite, setSavingWrite] = useState<boolean>(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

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

  const resetSim = useCallback((source: PortfolioData | null = data) => {
    if (!source) return;
    setBtcUsdSim(Math.round(source.btcUsd));
    setStocksPctSim(0);
    setIncludeUniFund(source.uniFundEur > 0);
    setMortgagesPaidOff(false);
    setIncludeDrawdown(true);
  }, [data]);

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
        setMortgagesPaidOff(false);
        setIncludeDrawdown(true);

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

  const computed = useMemo<ComputedMetrics | null>(() => {
    if (!data) return null;

    const btcDeltaRatio = data.btcUsd > 0 ? btcUsdSim / data.btcUsd : 1;
    const isBtcModified = Math.abs(btcUsdSim - Math.round(data.btcUsd)) > 25;
    const isStocksModified = stocksPctSim !== 0;
    const baseUniIncluded = data.uniFundEur > 0;
    const isUniModified = includeUniFund !== baseUniIncluded;
    const isModified =
      isBtcModified || isStocksModified || isUniModified || mortgagesPaidOff || !includeDrawdown;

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

    // FIRE monthly cashflow aligned with revamped Dashboard Section 4 (4% Post-Works Liquid)
    const fireMonthlyIncomeBase =
      data.fire.incomes
        .filter((i) => !i.isDrawdown)
        .reduce((s, i) => s + i.monthlyEur, 0) || data.fire.totalMonthlyIncome;
    const fireMonthlyLiquidDrawdown =
      Math.max(0, postWorksLiquid * data.fire.drawdownRate) / 12;
    const fireMonthlyIncomeTotal =
      fireMonthlyIncomeBase + (includeDrawdown ? fireMonthlyLiquidDrawdown : 0);
    const mortgageOffset = mortgagesPaidOff ? data.fire.mortgageMonthlyExpense : 0;
    const fireMonthlyExpensesEffective = Math.max(
      0,
      data.fire.totalMonthlyExpenses - mortgageOffset
    );
    const fireRentOnlySurplus = fireMonthlyIncomeBase - fireMonthlyExpensesEffective;
    const fireMonthlySurplus = fireMonthlyIncomeTotal - fireMonthlyExpensesEffective;
    const fireCoveragePct =
      fireMonthlyExpensesEffective > 0
        ? (fireMonthlyIncomeTotal / fireMonthlyExpensesEffective) * 100
        : 100;
    const fireRentOnlyCoveragePct =
      fireMonthlyExpensesEffective > 0
        ? (fireMonthlyIncomeBase / fireMonthlyExpensesEffective) * 100
        : 100;
    const firePostMortgageSurplus =
      fireMonthlyIncomeTotal -
      Math.max(0, data.fire.totalMonthlyExpenses - data.fire.mortgageMonthlyExpense);

    // Dynamic School Step-Down Phases responding to What-If sliders
    const firePhases = data.fire.phases.map((p) => {
      const expensesMonthlyEur = Math.max(0, p.totalExpensesMonthlyEur - mortgageOffset);
      const rentOnlyGapEur = fireMonthlyIncomeBase - expensesMonthlyEur;
      const withLiquidDrawdownEur = rentOnlyGapEur + fireMonthlyLiquidDrawdown;
      return {
        label: p.label,
        kidsCount: p.kidsCount,
        tuitionMonthlyEur: p.tuitionMonthlyEur,
        expensesMonthlyEur,
        rentOnlyGapEur,
        withLiquidDrawdownEur,
        monthsInPhase: p.monthsInPhase,
        remainingTuitionCashEur: p.remainingTuitionCashEur,
      };
    });

    const lastPhase = firePhases[firePhases.length - 1];
    const steadyExpenses = lastPhase
      ? lastPhase.expensesMonthlyEur
      : Math.max(0, fireMonthlyExpensesEffective - data.fire.tuitionMonthlyExpense);
    const fireSteadyStateSurplus = lastPhase
      ? includeDrawdown
        ? lastPhase.withLiquidDrawdownEur
        : lastPhase.rentOnlyGapEur
      : fireMonthlyIncomeTotal - steadyExpenses;
    const fireSteadyStateCoveragePct =
      steadyExpenses > 0 ? (fireMonthlyIncomeTotal / steadyExpenses) * 100 : 100;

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
      fireMonthlyIncomeBase,
      fireMonthlyLiquidDrawdown,
      fireMonthlyIncomeTotal,
      fireMonthlyExpensesEffective,
      fireRentOnlySurplus,
      fireMonthlySurplus,
      fireCoveragePct,
      fireRentOnlyCoveragePct,
      firePostMortgageSurplus,
      fireSteadyStateSurplus,
      fireSteadyStateCoveragePct,
      firePhases,
    };
  }, [data, btcUsdSim, stocksPctSim, includeUniFund, mortgagesPaidOff, includeDrawdown]);

  const handleRequestLogSnapshot = () => {
    if (!data || !computed) return;
    const today = new Date().toISOString().slice(0, 10);
    // Always log baseline live values (not simulated sliders)
    const baseNetWorth = computed.netWorth - computed.nwDelta;
    const basePostWorks =
      data.companySharesAfterTaxEur +
      data.otherStocksEur +
      data.btcPersonalEur +
      data.cashBrokersEur +
      data.earmarkedCashEur -
      (data.worksOutOfPocketEur + data.shortTermTaxesEur);
    const baseFireGap = data.fire.totalMonthlyIncome - data.fire.totalMonthlyExpenses;

    const snapshot: HistoryPoint = {
      date: today,
      netWorthEur: baseNetWorth,
      postWorksLiquidEur: basePostWorks,
      totalDebtEur: computed.totalLiabilities,
      btcUsd: data.btcUsd,
      fireMonthlyGapEur: baseFireGap,
    };

    const existing = data.history.find((h) => h.date === today);
    setPendingWrite({
      kind: 'snapshot',
      actionDescription: data.hasHistoryTab
        ? existing
          ? `Update today's (${today}) History snapshot`
          : `Append new monthly snapshot (${today}) to History tab`
        : `Create 'History' tab and log first snapshot (${today})`,
      snapshot,
      updates: [
        {
          range: data.hasHistoryTab ? `'History'!A:F (${today})` : `New tab 'History' · Row 2`,
          label: 'Net Worth snapshot',
          oldValue: existing ? Math.round(existing.netWorthEur) : 'none',
          newValue: Math.round(snapshot.netWorthEur),
          unit: 'EUR',
        },
        {
          range: `'History' · Post-Works Liquid`,
          label: 'Post-Works Liquid',
          oldValue: existing ? Math.round(existing.postWorksLiquidEur) : 'none',
          newValue: Math.round(snapshot.postWorksLiquidEur),
          unit: 'EUR',
        },
      ],
    });
  };

  const handleRequestFixFormula = () => {
    if (!data) return;
    setPendingWrite({
      kind: 'cells',
      actionDescription: `Fix '% of liquid' formulas on ${data.dashboardTabName} (C39:C42)`,
      updates: buildLiquidPctFormulaFix(data.dashboardTabName),
    });
  };

  const handleConfirmWrite = async () => {
    if (!pendingWrite || !data) return;
    setSavingWrite(true);
    setErrorMsg(null);
    try {
      if (pendingWrite.kind === 'snapshot') {
        await logHistorySnapshot(
          data.spreadsheetId,
          data.hasHistoryTab,
          data.history,
          pendingWrite.snapshot
        );
      } else {
        await applySheetUpdates(data.spreadsheetId, pendingWrite.updates);
      }
      const desc = pendingWrite.actionDescription;
      setPendingWrite(null);
      setDrawerOpen(false);
      await syncSheet(true, data.spreadsheetId);
      setToastMsg(`Saved: ${desc}`);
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
    setMenuOpen(false);
    setErrorMsg(null);
  };

  const hasBakedClientId = Boolean(
    (import.meta.env?.VITE_GOOGLE_CLIENT_ID || '').trim() &&
      !(import.meta.env?.VITE_GOOGLE_CLIENT_ID || '').trim().startsWith('YOUR_CLIENT_ID')
  );
  const canSignIn = isClientIdConfigured(clientIdInput);

  // Standalone auth-gated Expenses view (handles ?bank_callback=1 or direct Expenses entry without requiring Google Sheets sign-in first)
  if (!data && activeTab === 'expenses') {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5">
          <header className="flex items-center justify-between gap-3 pb-3.5 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h1 className="text-lg sm:text-xl font-semibold tracking-tight">
                Expenses (Actual vs. Budget)
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Private PSD2 Open Banking · Protected by Supabase Auth &amp; RLS
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('overview')}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                ← Portfolio Sheet
              </button>
              <button
                type="button"
                onClick={() => setPrivacyMode((p) => !p)}
                className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                aria-label="Toggle privacy blur"
              >
                {privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                aria-label="Toggle theme"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </header>
          <ExpensesTab privacyMode={privacyMode} />
        </div>
      </div>
    );
  }

  // Unauthenticated Sign-In Screen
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
            <button
              type="button"
              onClick={() => setActiveTab('expenses')}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 transition-colors"
            >
              <Receipt className="w-3.5 h-3.5 text-indigo-500" />
              Open Private Expenses (Actual vs. Budget)
            </button>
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

  const sheetUrl = `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}/edit`;
  const navItems: Array<{ id: AppTab; label: string; shortLabel: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Overview', shortLabel: 'Overview', icon: LayoutDashboard },
    { id: 'fire', label: 'FIRE & Goals', shortLabel: 'FIRE', icon: Flame },
    { id: 'expenses', label: 'Expenses', shortLabel: 'Expenses', icon: Receipt },
    { id: 'portfolio', label: 'Portfolio', shortLabel: 'Portfolio', icon: PieChart },
    { id: 'analysis', label: 'Analysis', shortLabel: 'Analysis', icon: Sparkles },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-20 md:pb-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5">
        {/* Compact Responsive Header */}
        <header className="flex items-center justify-between gap-3 pb-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-lg sm:text-xl font-semibold tracking-tight truncate">
                Portfolio
              </h1>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Live
              </span>
              {computed.isModified && (
                <button
                  type="button"
                  onClick={() => resetSim()}
                  className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-900 shrink-0"
                  title="Click to reset What-If scenario"
                >
                  What-If ×
                </button>
              )}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5 truncate">
              USD→EUR <strong className="text-slate-700 dark:text-slate-300">{data.usdToEur.toFixed(4)}</strong>
              {' · '}
              BTC <strong className="text-slate-700 dark:text-slate-300">{fmtUsd(btcUsdSim)}</strong>
              <span className="hidden sm:inline">
                {' · '}
                {data.spreadsheetTitle}
              </span>
            </div>
          </div>

          {/* Primary Actions + Compact Overflow Menu */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm transition-colors"
            >
              <PencilLine className="w-3.5 h-3.5" />
              <span>Update</span>
            </button>

            <button
              type="button"
              onClick={() => syncSheet(true, data.spreadsheetId)}
              disabled={loading}
              className="p-2 sm:px-3 sm:py-1.5 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 disabled:opacity-50"
              aria-label="Refresh from Google Sheets"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                className="p-2 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800"
                aria-label="More options"
                aria-expanded={menuOpen}
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {menuOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl py-1.5 z-30 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setPrivacyMode((p) => !p);
                      setMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between"
                  >
                    <span className="inline-flex items-center gap-2">
                      {privacyMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      {privacyMode ? 'Show € values' : 'Hide € values'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDarkMode((d) => !d);
                      setMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2"
                  >
                    {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                    {darkMode ? 'Light mode' : 'Dark mode'}
                  </button>

                  <a
                    href={sheetUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setMenuOpen(false)}
                    className="w-full px-3.5 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 text-indigo-600 dark:text-indigo-400"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open Google Sheet
                  </a>

                  {availableSheets.length > 1 && (
                    <div className="px-3.5 py-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
                      <label className="text-[11px] text-slate-400 block">Switch Sheet</label>
                      <select
                        value={data.spreadsheetId}
                        onChange={(e) => {
                          setSpreadsheetInput(e.target.value);
                          setMenuOpen(false);
                          syncSheet(true, e.target.value);
                        }}
                        className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs"
                      >
                        {availableSheets.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="border-t border-slate-100 dark:border-slate-800 mt-1 pt-1">
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-full px-3.5 py-2 text-left hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center gap-2"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Desktop Tab Pills */}
        <nav
          aria-label="Dashboard sections"
          className="hidden md:flex items-center justify-between gap-4"
        >
          <div className="inline-flex rounded-xl p-1 bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    active
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>

          <span className="text-xs text-slate-400 tabular-nums">
            Synced{' '}
            {new Date(data.syncedAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
        </nav>

        {/* Alerts / Toast */}
        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs text-rose-700 dark:text-rose-300 flex flex-wrap items-center justify-between gap-2"
          >
            <span>{errorMsg}</span>
            {needsAuth && (
              <GoogleAuthorizeButton
                onClick={() => syncSheet(true, data.spreadsheetId)}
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

        {/* Active View */}
        {activeTab === 'overview' && (
          <OverviewTab
            data={data}
            computed={computed}
            privacyMode={privacyMode}
            onNavigate={setActiveTab}
            onLogSnapshot={handleRequestLogSnapshot}
          />
        )}

        {activeTab === 'fire' && (
          <FireGoalsTab
            data={data}
            computed={computed}
            privacyMode={privacyMode}
            showZeroRows={showZeroRows}
            btcUsdSim={btcUsdSim}
            stocksPctSim={stocksPctSim}
            includeUniFund={includeUniFund}
            mortgagesPaidOff={mortgagesPaidOff}
            includeDrawdown={includeDrawdown}
            onChangeBtcUsd={setBtcUsdSim}
            onChangeStocksPct={setStocksPctSim}
            onToggleUniFund={setIncludeUniFund}
            onToggleMortgagesPaidOff={setMortgagesPaidOff}
            onToggleDrawdown={setIncludeDrawdown}
            onResetSim={() => resetSim()}
          />
        )}

        {activeTab === 'expenses' && (
          <ExpensesTab privacyMode={privacyMode} />
        )}

        {activeTab === 'portfolio' && (
          <PortfolioTab
            data={data}
            computed={computed}
            privacyMode={privacyMode}
            showZeroRows={showZeroRows}
            onToggleZeroRows={() => setShowZeroRows((z) => !z)}
          />
        )}

        {activeTab === 'analysis' && (
          <AnalysisTab
            data={data}
            computed={computed}
            privacyMode={privacyMode}
            onFixLiquidFormula={handleRequestFixFormula}
            onLogSnapshot={handleRequestLogSnapshot}
          />
        )}
      </div>

      {/* Sticky Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-t border-slate-200 dark:border-slate-800 px-1.5 py-1.5"
      >
        <div className="grid grid-cols-5 gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg text-[10px] font-medium transition-colors ${
                  active
                    ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50/70 dark:bg-indigo-950/50'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <UpdateDrawer
        open={drawerOpen}
        data={data}
        onClose={() => setDrawerOpen(false)}
        onRequestSave={(actionDescription, updates) =>
          setPendingWrite({ kind: 'cells', actionDescription, updates })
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
