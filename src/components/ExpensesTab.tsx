import { useState, useEffect, useCallback, useMemo } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  Lock,
  RefreshCw,
  Landmark,
  LogOut,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  AlertTriangle,
  CheckCircle2,
  Search,
  X,
  Mail,
  KeyRound,
  ShieldCheck,
  Filter,
  Sparkles,
} from 'lucide-react';
import {
  getSupabaseClient,
  isSupabaseConfigured,
  SUPABASE_OWNER_UID,
} from '../services/supabaseClient';
import {
  AiCategorySuggestion,
  BankConnection,
  ExpenseTransaction,
  FireBudgetRow,
  fetchExpensesMonthData,
  startBankAuth,
  completeBankAuth,
  syncBankTransactions,
  updateTransactionCategory,
  requestAiCategorization,
  applyAiSuggestions,
} from '../services/expensesApi';
import { fmtEur, fmtEurSigned } from '../utils/format';

interface Props {
  privacyMode: boolean;
}

const EXCLUDED_OPTION = '__EXCLUDE__';
const NEW_BUILD_WORKS_OPTION = '__NEW_BUILD_WORKS__';
const NEW_BUILD_WORKS_REASON = 'New Build Works';
const UNCATEGORIZED_OPTION = '__UNCATEGORIZED__';
const INCOME_CATEGORIES = ['Income — Rental', 'Income — Other'] as const;

// Lumpy / seasonal / 10-month categories best tracked against their full annual cap
const ANNUAL_CATEGORIES = new Set<string>([
  'Private school ×3 (Salesianos)',
  'Travel',
  'Personal Insurance (Home, Health, Life, Audi)',
  'IMI / Property Taxes',
  'School Extras',
  'Maintenance Reserve',
  'Car Running Costs (Audi maint/tires/IUC/tolls)',
  'Medical & Dental',
  'Condominium (T1 + T2)',
]);

// Day-to-day discretionary categories you actively control (shown prominently at top)
const CONTROLLABLE_CATEGORIES = new Set<string>([
  'Groceries',
  'Dining & Food Delivery',
  'Travel',
  'Shopping',
  'Entertainment & Leisure',
  'Fuel (Audi Q5 + EV charging)',
  'Subscriptions',
  'Other',
  'Uncategorized',
]);

const BANK_PRESETS = [
  { name: 'Novobanco', country: 'PT', subtitle: 'Portugal · Personal Banking (PSD2)' },
  { name: 'Revolut', country: 'PT', subtitle: 'Revolut Bank UAB · Portugal (PSD2)' },
  { name: 'Revolut', country: 'LT', subtitle: 'Revolut Bank UAB · Lithuania (PSD2)' },
];

function currentMonthYm(): string {
  return new Date().toISOString().slice(0, 7);
}

function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function daysUntil(isoDate: string | null): number | null {
  if (!isoDate) return null;
  const diffMs = new Date(isoDate).getTime() - Date.now();
  return Math.ceil(diffMs / 86400_000);
}

export function ExpensesTab({ privacyMode }: Props) {
  const supabase = getSupabaseClient();
  const moneyCls = privacyMode ? 'privacy-blur' : '';

  // Auth state
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [authMode, setAuthMode] = useState<'magic' | 'password'>('magic');
  const [emailInput, setEmailInput] = useState<string>('');
  const [passwordInput, setPasswordInput] = useState<string>('');
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  // Month & data state
  const [monthYm, setMonthYm] = useState<string>(() => currentMonthYm());
  const [periodMode, setPeriodMode] = useState<'MONTH' | 'YTD'>('MONTH');
  const [budgets, setBudgets] = useState<FireBudgetRow[]>([]);
  const [connections, setConnections] = useState<BankConnection[]>([]);
  const [transactions, setTransactions] = useState<ExpenseTransaction[]>([]);
  const [ytdTransactions, setYtdTransactions] = useState<ExpenseTransaction[]>([]);
  const [loadingData, setLoadingData] = useState<boolean>(false);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  // Filters
  const [cadenceFilter, setCadenceFilter] = useState<'ALL' | 'ANNUAL' | 'MONTHLY'>('ALL');
  const [showFixedCategories, setShowFixedCategories] = useState<boolean>(false);
  const [flowFilter, setFlowFilter] = useState<'ALL' | 'EXPENSES' | 'INCOME'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showExcluded, setShowExcluded] = useState<boolean>(false);

  // Inline category editor state
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [draftCategory, setDraftCategory] = useState<string>('');
  const [applyRuleForMerchant, setApplyRuleForMerchant] = useState<boolean>(false);
  const [savingRow, setSavingRow] = useState<boolean>(false);

  // Connect bank modal state
  const [bankModalOpen, setBankModalOpen] = useState<boolean>(false);
  const [customBankName, setCustomBankName] = useState<string>('');
  const [customBankCountry, setCustomBankCountry] = useState<string>('PT');
  const [startingBankAuth, setStartingBankAuth] = useState<boolean>(false);
  const [bankModalError, setBankModalError] = useState<string | null>(null);

  // AI Reviewer modal state
  const [aiModalOpen, setAiModalOpen] = useState<boolean>(false);
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [aiApplying, setAiApplying] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSaveRules, setAiSaveRules] = useState<boolean>(true);
  const [aiDrafts, setAiDrafts] = useState<
    Array<
      AiCategorySuggestion & {
        selected: boolean;
        draftChoice: string;
        merchant_name: string;
        booking_date: string;
        amount_eur: number;
      }
    >
  >([]);

  // Track Supabase session
  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAuthReady(true);
    });

    return () => sub.subscription.unsubscribe();
  }, [supabase]);

  const isAuthorizedOwner = Boolean(
    session && (!SUPABASE_OWNER_UID || session.user.id === SUPABASE_OWNER_UID)
  );

  const loadMonth = useCallback(async () => {
    if (!isAuthorizedOwner) return;
    setLoadingData(true);
    setBannerError(null);
    try {
      const bundle = await fetchExpensesMonthData(monthYm);
      setBudgets(bundle.budgets);
      setConnections(bundle.connections);
      setTransactions(bundle.transactions);
      setYtdTransactions(bundle.ytdTransactions);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Failed to load expenses.');
    } finally {
      setLoadingData(false);
    }
  }, [isAuthorizedOwner, monthYm]);

  useEffect(() => {
    if (isAuthorizedOwner) {
      loadMonth();
    }
  }, [isAuthorizedOwner, loadMonth]);

  // Handle Enable Banking PSD2 OAuth redirect (?code=...&state=...)
  useEffect(() => {
    if (!isAuthorizedOwner || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const state = params.get('state');
    const ebError = params.get('error');
    const isCallback = Boolean((code && state) || (ebError && state) || params.get('bank_callback') === '1');
    if (!isCallback) return;

    // Clean callback params from address bar immediately
    const cleanUrl = `${window.location.pathname}${window.location.hash}`;
    window.history.replaceState({}, document.title, cleanUrl);

    if (ebError) {
      setBannerError(`Bank authorization cancelled or failed: ${ebError}`);
      return;
    }
    if (!code || !state) return;

    setSyncing(true);
    setBannerError(null);
    completeBankAuth(code, state)
      .then((res) => {
        setBannerSuccess(
          `Connected ${res.connection.aspsp_name} (${res.connection.aspsp_country}) — imported ${res.synced_count} transactions (90-day initial pull).`
        );
        return loadMonth();
      })
      .catch((err) => {
        setBannerError(err instanceof Error ? err.message : 'Bank callback failed.');
      })
      .finally(() => setSyncing(false));
  }, [isAuthorizedOwner, loadMonth]);

  // Sign-in handlers
  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !emailInput.trim()) return;
    setAuthLoading(true);
    setAuthError(null);
    setAuthNotice(null);

    try {
      if (authMode === 'magic') {
        const redirectTo = `${window.location.origin}${window.location.pathname}`;
        const { error } = await supabase.auth.signInWithOtp({
          email: emailInput.trim(),
          options: { emailRedirectTo: redirectTo, shouldCreateUser: false },
        });
        if (error) throw error;
        setAuthNotice('Magic link sent! Open the link in your email on this device to unlock Expenses.');
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: emailInput.trim(),
          password: passwordInput,
        });
        if (error) throw error;
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSupabaseSignOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setBudgets([]);
    setConnections([]);
    setTransactions([]);
    setBannerError(null);
    setBannerSuccess(null);
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    setBannerError(null);
    setBannerSuccess(null);
    try {
      const res = await syncBankTransactions(30);
      await loadMonth();
      if (res.expired_connections.length > 0) {
        setBannerError(
          `Consent expired for ${res.expired_connections.join(', ')}. Click "Connect / Renew Bank" to re-approve.`
        );
      } else if (res.errors.length > 0) {
        setBannerError(res.errors.map((e) => `${e.bank}: ${e.error}`).join(' · '));
      } else {
        setBannerSuccess(
          `Synced ${res.synced_connections} bank connection${res.synced_connections === 1 ? '' : 's'} — ${res.inserted_transactions} new transaction${res.inserted_transactions === 1 ? '' : 's'} imported.`
        );
      }
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  const handleConnectBank = async (aspspName: string, aspspCountry: string) => {
    if (!aspspName.trim() || aspspCountry.trim().length !== 2) return;
    setStartingBankAuth(true);
    setBankModalError(null);
    setBannerError(null);
    try {
      const { url } = await startBankAuth(aspspName.trim(), aspspCountry.trim().toUpperCase());
      window.location.href = url;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not initiate bank sign-in.';
      setBankModalError(msg);
      setBannerError(msg);
      setStartingBankAuth(false);
    }
  };

  const handleStartEditRow = (tx: ExpenseTransaction) => {
    setEditingTxId(tx.id);
    setDraftCategory(
      tx.is_excluded
        ? tx.exclusion_reason === NEW_BUILD_WORKS_REASON
          ? NEW_BUILD_WORKS_OPTION
          : EXCLUDED_OPTION
        : tx.category || (tx.amount_eur > 0 ? INCOME_CATEGORIES[0] : UNCATEGORIZED_OPTION)
    );
    setApplyRuleForMerchant(false);
  };

  const handleSaveRowCategory = async (tx: ExpenseTransaction) => {
    setSavingRow(true);
    setBannerError(null);
    try {
      const isWorks = draftCategory === NEW_BUILD_WORKS_OPTION;
      const isExclude = draftCategory === EXCLUDED_OPTION || isWorks;
      const targetCat =
        draftCategory === UNCATEGORIZED_OPTION || isExclude ? null : draftCategory;

      const res = await updateTransactionCategory({
        tx,
        targetCategory: targetCat,
        markExcluded: isExclude,
        exclusionReason: isWorks
          ? NEW_BUILD_WORKS_REASON
          : isExclude
          ? 'Excluded Transfer'
          : null,
        applyRuleForMerchant,
      });

      setEditingTxId(null);
      await loadMonth();
      if (applyRuleForMerchant) {
        setBannerSuccess(
          `Saved merchant rule for "${tx.merchant_name}" and updated ${res.updatedCount} matching transaction${res.updatedCount === 1 ? '' : 's'}.`
        );
      }
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Failed to save category.');
    } finally {
      setSavingRow(false);
    }
  };

  const handleOpenAiReview = async () => {
    setAiModalOpen(true);
    setAiLoading(true);
    setAiError(null);
    setAiDrafts([]);
    try {
      const res = await requestAiCategorization(monthYm);
      const txById = new Map(transactions.map((t) => [t.id, t]));
      const drafts = res.suggestions
        .map((s) => {
          const tx = txById.get(s.tx_id);
          if (!tx) return null;
          const draftChoice = s.mark_excluded
            ? s.exclusion_reason === NEW_BUILD_WORKS_REASON
              ? NEW_BUILD_WORKS_OPTION
              : EXCLUDED_OPTION
            : s.category || UNCATEGORIZED_OPTION;
          const hasProposal = s.mark_excluded || Boolean(s.category);
          return {
            ...s,
            selected: hasProposal && s.confidence !== 'low',
            draftChoice,
            merchant_name: tx.merchant_name,
            booking_date: tx.booking_date,
            amount_eur: tx.amount_eur,
          };
        })
        .filter((d): d is NonNullable<typeof d> => d !== null)
        .sort((a, b) => Math.abs(b.amount_eur) - Math.abs(a.amount_eur));
      setAiDrafts(drafts);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI review failed.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleApplyAiReview = async () => {
    if (!session?.user?.id) return;
    const chosen = aiDrafts.filter(
      (d) => d.selected && d.draftChoice !== UNCATEGORIZED_OPTION
    );
    if (chosen.length === 0) return;

    setAiApplying(true);
    setAiError(null);
    try {
      const res = await applyAiSuggestions({
        userId: session.user.id,
        items: chosen.map((d) => {
          const isWorks = d.draftChoice === NEW_BUILD_WORKS_OPTION;
          const isExclude = d.draftChoice === EXCLUDED_OPTION || isWorks;
          return {
            tx_id: d.tx_id,
            category: isExclude ? null : d.draftChoice,
            mark_excluded: isExclude,
            exclusion_reason: isWorks
              ? NEW_BUILD_WORKS_REASON
              : isExclude
              ? d.exclusion_reason || 'Excluded Transfer'
              : null,
            pattern: d.suggested_pattern || d.merchant_name,
          };
        }),
        saveRules: aiSaveRules,
      });
      setAiModalOpen(false);
      await loadMonth();
      setBannerSuccess(
        `AI Review applied ${res.appliedCount} categorization${res.appliedCount === 1 ? '' : 's'}${
          res.rulesSaved > 0
            ? ` and saved ${res.rulesSaved} reusable merchant rule${res.rulesSaved === 1 ? '' : 's'}.`
            : '.'
        }`
      );
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Failed to apply suggestions.');
    } finally {
      setAiApplying(false);
    }
  };

  // Aggregated metrics (outflows only for spend, inflows & New Build Works tracked separately, transfers excluded)
  const analytics = useMemo(() => {
    const monthsElapsed = Math.max(1, Number(monthYm.split('-')[1]) || 1);
    const periodTxs = periodMode === 'YTD' ? ytdTransactions : transactions;
    const activeTxs = periodTxs.filter((t) => !t.is_excluded);
    const spendTxs = activeTxs.filter((t) => t.amount_eur < 0);
    const totalInflows = activeTxs
      .filter((t) => t.amount_eur > 0)
      .reduce((sum, t) => sum + t.amount_eur, 0);
    const totalNewBuildWorks = periodTxs
      .filter(
        (t) =>
          t.is_excluded &&
          t.exclusion_reason === NEW_BUILD_WORKS_REASON &&
          t.amount_eur < 0
      )
      .reduce((sum, t) => sum + Math.abs(t.amount_eur), 0);

    const spendByCategory = new Map<string, number>();
    let uncategorizedCount = 0;
    let uncategorizedSpend = 0;
    let totalActualSpend = 0;

    for (const tx of spendTxs) {
      const spend = Math.abs(tx.amount_eur);
      totalActualSpend += spend;
      if (!tx.category) {
        uncategorizedCount++;
        uncategorizedSpend += spend;
      } else {
        spendByCategory.set(tx.category, (spendByCategory.get(tx.category) || 0) + spend);
      }
    }

    // Always compute YTD spend per category so lumpy Annual categories show YTD progress in Month view too
    const ytdSpendByCategory = new Map<string, number>();
    for (const tx of ytdTransactions) {
      if (tx.is_excluded || tx.amount_eur >= 0 || !tx.category) continue;
      ytdSpendByCategory.set(
        tx.category,
        (ytdSpendByCategory.get(tx.category) || 0) + Math.abs(tx.amount_eur)
      );
    }

    const categoryRows = budgets.map((b) => {
      const isAnnual = ANNUAL_CATEGORIES.has(b.category);
      const isVariable = b.category.toLowerCase().startsWith('mortgages');
      const annualCap = b.monthly_budget_eur * 12;
      const ytdActual = ytdSpendByCategory.get(b.category) || 0;
      const actual = spendByCategory.get(b.category) || 0;
      const baseBudget =
        periodMode === 'YTD'
          ? isAnnual
            ? annualCap
            : b.monthly_budget_eur * monthsElapsed
          : b.monthly_budget_eur;
      // Variable-rate mortgages track actual payments once posted so Euribor changes never show as overspend
      const budget = isVariable && actual > 0 ? actual : baseBudget;
      const variance = budget - actual;
      const pctUsed = budget > 0 ? (actual / budget) * 100 : 0;
      return {
        category: b.category,
        budget,
        baseBudget,
        actual,
        variance,
        pctUsed,
        isAnnual,
        isVariable,
        annualCap,
        ytdActual,
      };
    });

    const monthlyTotalBudget = budgets.reduce((sum, b) => sum + b.monthly_budget_eur, 0);
    const annualTotalBudget = monthlyTotalBudget * 12;
    const variableDelta = categoryRows.reduce(
      (sum, r) => (r.isVariable && r.actual > 0 ? sum + (r.actual - r.baseBudget) : sum),
      0
    );
    const totalBudget =
      (periodMode === 'YTD' ? monthlyTotalBudget * monthsElapsed : monthlyTotalBudget) +
      variableDelta;
    const varianceEur = totalBudget - totalActualSpend; // positive = under budget
    const variancePct = totalBudget > 0 ? (varianceEur / totalBudget) * 100 : 0;

    if (uncategorizedSpend > 0) {
      categoryRows.push({
        category: 'Uncategorized',
        budget: 0,
        baseBudget: 0,
        actual: uncategorizedSpend,
        variance: -uncategorizedSpend,
        pctUsed: 100,
        isAnnual: false,
        isVariable: false,
        annualCap: 0,
        ytdActual: uncategorizedSpend,
      });
    }

    const maxBarValue = Math.max(
      1,
      ...categoryRows.map((r) => Math.max(r.budget, r.actual))
    );

    const expiringCount = connections.filter((c) => {
      if (c.status === 'expired' || c.status === 'error') return true;
      const d = daysUntil(c.consent_valid_until);
      return d !== null && d <= 14;
    }).length;

    return {
      monthsElapsed,
      annualTotalBudget,
      totalActualSpend,
      totalInflows,
      totalNewBuildWorks,
      totalBudget,
      varianceEur,
      variancePct,
      uncategorizedCount,
      categoryRows,
      maxBarValue,
      expiringCount,
    };
  }, [transactions, ytdTransactions, budgets, connections, periodMode, monthYm]);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const source = periodMode === 'YTD' ? ytdTransactions : transactions;
    return source.filter((tx) => {
      if (categoryFilter === NEW_BUILD_WORKS_OPTION) {
        if (!tx.is_excluded || tx.exclusion_reason !== NEW_BUILD_WORKS_REASON) return false;
      } else {
        if (!showExcluded && tx.is_excluded) return false;
        if (flowFilter === 'EXPENSES' && tx.amount_eur >= 0) return false;
        if (flowFilter === 'INCOME' && tx.amount_eur <= 0) return false;
        if (categoryFilter === UNCATEGORIZED_OPTION) {
          if (tx.amount_eur >= 0 || tx.category || tx.is_excluded) return false;
        } else if (categoryFilter !== 'ALL') {
          if (tx.category !== categoryFilter) return false;
        }
      }
      if (q) {
        const text = `${tx.merchant_name} ${tx.description} ${tx.category || ''} ${tx.exclusion_reason || ''}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, ytdTransactions, periodMode, showExcluded, flowFilter, categoryFilter, searchQuery]);

  // 1. Unconfigured Supabase notice (never crashes the rest of the dashboard)
  if (!isSupabaseConfigured()) {
    return (
      <div className="max-w-lg mx-auto my-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2.5 text-slate-900 dark:text-slate-100">
          <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold">Private Expenses Setup Required</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Supabase environment variables are not yet configured for this deployment.
            </p>
          </div>
        </div>
        <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-4 text-xs text-slate-600 dark:text-slate-300 space-y-2">
          <p>
            Configure <code className="font-mono">VITE_SUPABASE_URL</code> and{' '}
            <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> (plus optional{' '}
            <code className="font-mono">VITE_SUPABASE_OWNER_UID</code>) as GitHub Actions
            Variables and redeploy to unlock live PSD2 bank expense tracking.
          </p>
          <p className="text-slate-500 dark:text-slate-400">
            Zero transaction data or bank credentials are stored in the frontend bundle.
          </p>
        </div>
      </div>
    );
  }

  // 2. Loading session check
  if (!authReady) {
    return (
      <div className="max-w-md mx-auto my-12 text-center text-xs text-slate-500 dark:text-slate-400">
        Verifying private session...
      </div>
    );
  }

  // 3. Locked Auth Gate (unauthenticated OR non-owner user receives ZERO data)
  if (!session || !isAuthorizedOwner) {
    return (
      <div className="max-w-md mx-auto my-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-5">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Private Expenses · Locked
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Actual vs. Budget bank spending is protected by Row-Level Security and restricted to
              the portfolio owner.
            </p>
          </div>
        </div>

        {session && !isAuthorizedOwner ? (
          <div className="space-y-3">
            <div
              role="alert"
              className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs text-rose-700 dark:text-rose-300"
            >
              Signed-in account does not match the authorized owner UID. Zero transaction data is
              accessible.
            </div>
            <button
              type="button"
              onClick={handleSupabaseSignOut}
              className="w-full px-4 py-2 rounded-lg text-xs font-medium bg-slate-900 dark:bg-white text-white dark:text-slate-900"
            >
              Sign out
            </button>
          </div>
        ) : (
          <form onSubmit={handleEmailSignIn} className="space-y-4">
            <div className="inline-flex w-full rounded-lg p-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setAuthMode('magic')}
                className={`flex-1 py-1.5 rounded-md font-medium inline-flex items-center justify-center gap-1.5 ${
                  authMode === 'magic'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                Magic Link
              </button>
              <button
                type="button"
                onClick={() => setAuthMode('password')}
                className={`flex-1 py-1.5 rounded-md font-medium inline-flex items-center justify-center gap-1.5 ${
                  authMode === 'password'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                Password
              </button>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="sb-email"
                className="text-xs font-medium text-slate-600 dark:text-slate-400"
              >
                Owner Email
              </label>
              <input
                id="sb-email"
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="owner@email.com"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {authMode === 'password' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="sb-password"
                  className="text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Password
                </label>
                <input
                  id="sb-password"
                  type="password"
                  required
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            )}

            {authError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300"
              >
                {authError}
              </div>
            )}

            {authNotice && (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
                {authNotice}
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-2.5 px-4 rounded-lg text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 transition-colors"
            >
              {authLoading
                ? 'Signing in...'
                : authMode === 'magic'
                ? 'Send Magic Link'
                : 'Unlock Expenses'}
            </button>

            <div className="flex items-center justify-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>PSD2 keys live strictly on server · RLS enforced per owner UID</span>
            </div>
          </form>
        )}
      </div>
    );
  }

  // 4. Authenticated Owner View
  const variancePositive = analytics.varianceEur >= 0;

  return (
    <div className="space-y-5">
      {/* Expenses Top Control Bar */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMonthYm((m) => shiftMonth(m, -1))}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
              aria-label="Previous month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <input
              type="month"
              value={monthYm}
              onChange={(e) => e.target.value && setMonthYm(e.target.value)}
              aria-label="Select month"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="button"
              onClick={() => setMonthYm((m) => shiftMonth(m, 1))}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
              aria-label="Next month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-0.5 text-xs font-medium">
            {(
              [
                ['MONTH', 'Month'],
                ['YTD', 'YTD'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setPeriodMode(mode)}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  periodMode === mode
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSyncNow}
            disabled={syncing || loadingData}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Syncing...' : 'Sync Now'}
          </button>

          {analytics.uncategorizedCount > 0 && (
            <button
              type="button"
              onClick={handleOpenAiReview}
              disabled={aiLoading || loadingData}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-violet-600 hover:bg-violet-500 text-white disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Review ({analytics.uncategorizedCount})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setBankModalOpen(true)}
            className="relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700"
          >
            <Landmark className="w-3.5 h-3.5" />
            <span>Connect / Renew Bank</span>
            {analytics.expiringCount > 0 && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300">
                <AlertTriangle className="w-3 h-3" />
                {analytics.expiringCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={handleSupabaseSignOut}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-rose-600 border border-slate-200 dark:border-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/30"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Lock</span>
          </button>
        </div>
      </section>

      {bannerError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2"
        >
          <span>{bannerError}</span>
          <button type="button" onClick={() => setBannerError(null)} aria-label="Dismiss error">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {bannerSuccess && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {bannerSuccess}
          </span>
          <button type="button" onClick={() => setBannerSuccess(null)} aria-label="Dismiss notice">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 4 KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-2 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {periodMode === 'YTD' ? `YTD Actual Spend (${monthYm.slice(0, 4)})` : 'Actual Spend'}
            </span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              Excl. transfers
            </span>
          </div>
          <div className={`text-2xl font-semibold tracking-tight tabular-nums ${moneyCls}`}>
            {fmtEur(analytics.totalActualSpend)}
          </div>
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span>
              {analytics.totalBudget > 0
                ? `${((analytics.totalActualSpend / analytics.totalBudget) * 100).toFixed(1)}% of ${
                    periodMode === 'YTD' ? 'YTD' : 'monthly'
                  } budget`
                : 'No budget rows'}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {analytics.totalNewBuildWorks > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setCategoryFilter((prev) =>
                      prev === NEW_BUILD_WORKS_OPTION ? 'ALL' : NEW_BUILD_WORKS_OPTION
                    )
                  }
                  className={`px-2 py-0.5 rounded-full text-[11px] font-medium bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border border-sky-200/80 dark:border-sky-900 shrink-0 ${moneyCls}`}
                  title="Click to view New Build Works capital payments (excluded from FIRE)"
                >
                  Works: {fmtEur(analytics.totalNewBuildWorks)}
                </button>
              )}
              {analytics.totalInflows > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setFlowFilter((prev) => (prev === 'INCOME' ? 'ALL' : 'INCOME'))
                  }
                  className={`px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-900 shrink-0 ${moneyCls}`}
                  title="Click to filter income inflows"
                >
                  +{fmtEur(analytics.totalInflows)} in
                </button>
              )}
            </div>
          </div>
        </article>

        <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-2 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {periodMode === 'YTD'
                ? `YTD FIRE Budget (${analytics.monthsElapsed} mo${analytics.monthsElapsed === 1 ? '' : 's'})`
                : 'Monthly FIRE Budget'}
            </span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 tabular-nums">
              {budgets.length} categories
            </span>
          </div>
          <div className={`text-2xl font-semibold tracking-tight tabular-nums ${moneyCls}`}>
            {fmtEur(analytics.totalBudget)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {periodMode === 'YTD'
              ? `Annual plan: ${fmtEur(analytics.annualTotalBudget)}/yr`
              : `Annual plan: ${fmtEur(analytics.annualTotalBudget)}/yr`}
          </div>
        </article>

        <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-2 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {periodMode === 'YTD' ? 'YTD Budget Variance' : 'Budget Variance'}
            </span>
            <span
              className={`text-xs font-semibold tabular-nums px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 ${
                variancePositive
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {variancePositive ? '+' : ''}
              {analytics.variancePct.toFixed(1)}%
            </span>
          </div>
          <div
            className={`text-2xl font-semibold tracking-tight tabular-nums ${
              variancePositive
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            } ${moneyCls}`}
          >
            {fmtEurSigned(analytics.varianceEur)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {periodMode === 'YTD'
              ? variancePositive
                ? 'Under YTD budget'
                : 'Over YTD budget'
              : variancePositive
              ? 'Under budget this month'
              : 'Over budget this month'}
          </div>
        </article>

        <article
          onClick={() =>
            setCategoryFilter((prev) =>
              prev === UNCATEGORIZED_OPTION ? 'ALL' : UNCATEGORIZED_OPTION
            )
          }
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 p-4 flex flex-col justify-between gap-2 shadow-sm cursor-pointer transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Uncategorized
            </span>
            <span className="text-xs text-indigo-600 dark:text-indigo-400 font-medium">
              {categoryFilter === UNCATEGORIZED_OPTION ? 'Filtered' : 'Click to filter'}
            </span>
          </div>
          <div
            className={`text-2xl font-semibold tracking-tight tabular-nums ${
              analytics.uncategorizedCount > 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {analytics.uncategorizedCount}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {analytics.uncategorizedCount > 0
              ? 'Transactions needing a category'
              : 'All outflows categorized'}
          </div>
        </article>
      </section>

      {/* Category Variance Chart & Table */}
      <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Category Variance · {periodMode === 'YTD' ? `YTD through ${monthYm}` : monthYm}
            </div>
            <h2 className="text-base font-semibold mt-0.5">
              {periodMode === 'YTD'
                ? 'YTD Actual vs. Budget (Annual Cap for Lumpy Categories)'
                : 'Actual vs. Budget by Category'}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-0.5 text-[11px] font-medium">
              {(
                [
                  ['ALL', 'All'],
                  ['ANNUAL', 'Annual'],
                  ['MONTHLY', 'Monthly'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setCadenceFilter(key)}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    cadenceFilter === key
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {categoryFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setCategoryFilter('ALL')}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Clear filter
              </button>
            )}
          </div>
        </div>

        <div className="space-y-4">
          {(() => {
            const visibleRows = analytics.categoryRows.filter((row) => {
              if (cadenceFilter === 'ANNUAL') return row.isAnnual;
              if (cadenceFilter === 'MONTHLY') return !row.isAnnual;
              return true;
            });

            const controllableRows = visibleRows.filter((r) =>
              CONTROLLABLE_CATEGORIES.has(r.category)
            );
            const fixedRows = visibleRows.filter(
              (r) => !CONTROLLABLE_CATEGORIES.has(r.category)
            );

            const controllableActual = controllableRows.reduce((s, r) => s + r.actual, 0);
            const controllableBudget = controllableRows.reduce((s, r) => s + r.budget, 0);
            const controllableVar = controllableBudget - controllableActual;

            const fixedActual = fixedRows.reduce((s, r) => s + r.actual, 0);
            const fixedBudget = fixedRows.reduce((s, r) => s + r.budget, 0);
            const fixedVar = fixedBudget - fixedActual;

            const controllableMax = Math.max(
              1,
              ...controllableRows.map((r) => Math.max(r.budget, r.actual))
            );
            const fixedMax = Math.max(
              1,
              ...fixedRows.map((r) => Math.max(r.budget, r.actual))
            );

            const isFixedSelected = fixedRows.some((r) => r.category === categoryFilter);
            const fixedExpanded =
              showFixedCategories || cadenceFilter === 'ANNUAL' || isFixedSelected;

            const renderCategoryCard = (
              row: (typeof visibleRows)[number],
              sectionMax: number
            ) => {
              const isOver = row.actual > row.budget + 0.01;
              const isOverAnnual = row.isAnnual && row.ytdActual > row.annualCap + 0.01;
              const isSeasonalAmber =
                periodMode === 'MONTH' && row.isAnnual && isOver && !isOverAnnual;
              const filterKey =
                row.category === 'Uncategorized' ? UNCATEGORIZED_OPTION : row.category;
              const isSelected = categoryFilter === filterKey;
              const budgetW = (row.budget / sectionMax) * 100;
              const actualW = (row.actual / sectionMax) * 100;

              return (
                <div
                  key={row.category}
                  onClick={() =>
                    setCategoryFilter((prev) => (prev === filterKey ? 'ALL' : filterKey))
                  }
                  className={`rounded-xl px-3 py-2.5 border transition-colors cursor-pointer space-y-1.5 ${
                    isSelected
                      ? 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-300 dark:border-indigo-700'
                      : 'bg-slate-50/70 dark:bg-slate-950/40 border-slate-100 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {row.category}
                      </span>
                      {row.isAnnual && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200/80 dark:border-sky-900 shrink-0">
                          Annual
                        </span>
                      )}
                      {row.isVariable && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-900 shrink-0">
                          Variable
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 font-mono tabular-nums shrink-0">
                      <span className="text-slate-600 dark:text-slate-300">
                        <strong className={`text-slate-900 dark:text-white ${moneyCls}`}>
                          {fmtEur(row.actual)}
                        </strong>{' '}
                        / <span className={moneyCls}>{fmtEur(row.budget)}</span>
                        {periodMode === 'YTD' && row.isAnnual ? (
                          <span className="text-[10px] text-slate-400"> yr</span>
                        ) : null}
                      </span>
                      <span
                        className={`w-20 text-right font-semibold ${
                          isSeasonalAmber
                            ? 'text-amber-600 dark:text-amber-400'
                            : isOver
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        } ${moneyCls}`}
                      >
                        {row.isVariable && row.actual > 0 ? 'In line' : fmtEurSigned(row.variance)}
                      </span>
                    </div>
                  </div>

                  {row.isVariable && row.actual > 0 && Math.abs(row.actual - row.baseBudget) >= 1 && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      Auto-tracked to payment · Plan baseline:{' '}
                      <span className={`font-mono ${moneyCls}`}>{fmtEur(row.baseBudget)}</span>
                    </div>
                  )}

                  {row.isAnnual && periodMode === 'MONTH' && (
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>
                        YTD:{' '}
                        <strong className={`font-mono text-slate-700 dark:text-slate-200 ${moneyCls}`}>
                          {fmtEur(row.ytdActual)}
                        </strong>{' '}
                        / <span className={`font-mono ${moneyCls}`}>{fmtEur(row.annualCap)}</span> yr
                      </span>
                      {row.category.includes('Salesianos') && (
                        <span className="text-[10px] text-slate-400">
                          10-mo billing (Sep–Jun)
                        </span>
                      )}
                    </div>
                  )}

                  {/* Side-by-side / dual comparison horizontal bars */}
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="w-11 text-[10px] text-slate-400 uppercase">Actual</span>
                      <div className="flex-1 h-2 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-200 ${
                            isSeasonalAmber
                              ? 'bg-amber-500'
                              : isOver
                              ? 'bg-rose-500'
                              : 'bg-emerald-500'
                          }`}
                          style={{ width: `${Math.min(100, actualW)}%` }}
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-11 text-[10px] text-slate-400 uppercase">
                        {periodMode === 'YTD' && row.isAnnual ? 'Annual' : 'Budget'}
                      </span>
                      <div className="flex-1 h-1.5 rounded-full bg-slate-200/60 dark:bg-slate-800/60 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-slate-400 dark:bg-slate-500"
                          style={{ width: `${Math.min(100, budgetW)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            };

            return (
              <>
                {/* Prominent Controllable / Discretionary Spend */}
                {controllableRows.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                          Controllable &amp; Discretionary
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {controllableRows.length} categories
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5 text-xs font-mono tabular-nums">
                        <span className="text-slate-600 dark:text-slate-300">
                          <strong className={`text-slate-900 dark:text-white ${moneyCls}`}>
                            {fmtEur(controllableActual)}
                          </strong>{' '}
                          / <span className={moneyCls}>{fmtEur(controllableBudget)}</span>
                        </span>
                        <span
                          className={`font-semibold ${
                            controllableVar >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          } ${moneyCls}`}
                        >
                          {fmtEurSigned(controllableVar)}
                        </span>
                      </div>
                    </div>
                    <div className="space-y-2">
                      {controllableRows.map((row) => renderCategoryCard(row, controllableMax))}
                    </div>
                  </div>
                )}

                {/* Collapsible Fixed & Committed Spend */}
                {fixedRows.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                    <button
                      type="button"
                      onClick={() => setShowFixedCategories((v) => !v)}
                      className="w-full flex flex-wrap items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        <ChevronDown
                          className={`w-4 h-4 text-slate-400 transition-transform ${
                            fixedExpanded ? 'rotate-0' : '-rotate-90'
                          }`}
                        />
                        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Fixed &amp; Committed
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {fixedRows.length} categories
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5 text-xs font-mono tabular-nums">
                        <span className="text-slate-600 dark:text-slate-300">
                          <strong className={`text-slate-900 dark:text-white ${moneyCls}`}>
                            {fmtEur(fixedActual)}
                          </strong>{' '}
                          / <span className={moneyCls}>{fmtEur(fixedBudget)}</span>
                        </span>
                        <span
                          className={`font-semibold ${
                            fixedVar >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          } ${moneyCls}`}
                        >
                          {fmtEurSigned(fixedVar)}
                        </span>
                      </div>
                    </button>

                    {fixedExpanded && (
                      <div className="space-y-2">
                        {fixedRows.map((row) => renderCategoryCard(row, fixedMax))}
                      </div>
                    )}
                  </div>
                )}
              </>
            );
          })()}
        </div>
      </article>

      {/* Transactions Table */}
      <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Bank Feed · {filteredTransactions.length} shown
            </div>
            <h2 className="text-base font-semibold mt-0.5">Transactions</h2>
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 w-full md:w-auto">
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-0.5 text-[11px] font-medium self-start sm:self-auto">
              {(
                [
                  ['ALL', 'All'],
                  ['EXPENSES', 'Expenses'],
                  ['INCOME', 'Income'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFlowFilter(key)}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    flowFilter === key
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-44">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search merchant..."
                className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs w-full focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="inline-flex items-center gap-1 flex-1 sm:flex-initial min-w-0">
                <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <select
                  aria-label="Filter by category"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs w-full sm:max-w-[180px]"
                >
                  <option value="ALL">All Categories</option>
                  <option value={UNCATEGORIZED_OPTION}>Uncategorized Only</option>
                  <optgroup label="Income">
                    {INCOME_CATEGORIES.map((inc) => (
                      <option key={inc} value={inc}>
                        {inc}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Expenses">
                    {budgets.map((b) => (
                      <option key={b.category} value={b.category}>
                        {b.category}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Capital (Excl. FIRE)">
                    <option value={NEW_BUILD_WORKS_OPTION}>New Build Works</option>
                  </optgroup>
                </select>
              </div>

              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={showExcluded}
                  onChange={(e) => setShowExcluded(e.target.checked)}
                  className="accent-indigo-600 rounded"
                />
                <span className="hidden sm:inline">Show Excluded Transfers</span>
                <span className="sm:hidden">Excluded</span>
              </label>
            </div>
          </div>
        </div>

        {loadingData ? (
          <div className="py-10 text-center text-xs text-slate-500">Loading transactions...</div>
        ) : filteredTransactions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 py-10 px-4 text-center space-y-2">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
              No transactions match this filter for {monthYm}
            </p>
            {connections.length === 0 ? (
              <button
                type="button"
                onClick={() => setBankModalOpen(true)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500"
              >
                Connect your first bank
              </button>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Try clicking <strong>Sync Now</strong> or switching months.
              </p>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Stacked Cards (zero horizontal scrolling) */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800 -mx-1">
              {filteredTransactions.map((tx) => {
                const isEditing = editingTxId === tx.id;
                const isOutflow = tx.amount_eur < 0;
                const isIncome = !isOutflow && !tx.is_excluded;
                return (
                  <div
                    key={tx.id}
                    className={`py-3 px-1 space-y-2 ${
                      tx.is_excluded ? 'opacity-60' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 break-words leading-snug">
                          {tx.merchant_name}
                        </div>
                        {tx.description && tx.description !== tx.merchant_name && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                            {tx.description}
                          </div>
                        )}
                      </div>
                      <div
                        className={`text-sm font-mono font-semibold tabular-nums shrink-0 ${
                          isOutflow
                            ? 'text-slate-900 dark:text-slate-100'
                            : 'text-emerald-600 dark:text-emerald-400'
                        } ${moneyCls}`}
                      >
                        {fmtEurSigned(tx.amount_eur)}
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-indigo-200 dark:border-indigo-900 p-3 space-y-2.5">
                        <select
                          value={draftCategory}
                          onChange={(e) => setDraftCategory(e.target.value)}
                          className="w-full rounded-lg border border-indigo-400 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs"
                        >
                          <option value={UNCATEGORIZED_OPTION}>Uncategorized</option>
                          <optgroup label="Income">
                            {INCOME_CATEGORIES.map((inc) => (
                              <option key={inc} value={inc}>
                                {inc}
                              </option>
                            ))}
                          </optgroup>
                          <optgroup label="Expenses">
                            {budgets.map((b) => (
                              <option key={b.category} value={b.category}>
                                {b.category}
                              </option>
                            ))}
                          </optgroup>
                          <option value={NEW_BUILD_WORKS_OPTION}>New Build Works (Capital · Excl. FIRE)</option>
                          <option value={EXCLUDED_OPTION}>Exclude (Internal Transfer)</option>
                        </select>

                        <label className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={applyRuleForMerchant}
                            onChange={(e) => setApplyRuleForMerchant(e.target.checked)}
                            className="accent-indigo-600 rounded mt-0.5 shrink-0"
                          />
                          <span className="break-words">
                            Always apply rule for &ldquo;{tx.merchant_name}&rdquo;
                          </span>
                        </label>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={savingRow}
                            onClick={() => handleSaveRowCategory(tx)}
                            className="flex-1 py-2 rounded-lg text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50"
                          >
                            {savingRow ? 'Saving...' : 'Save'}
                          </button>
                          <button
                            type="button"
                            disabled={savingRow}
                            onClick={() => setEditingTxId(null)}
                            className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                          {tx.booking_date}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleStartEditRow(tx)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors max-w-[70%] truncate ${
                            tx.is_excluded
                              ? 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
                              : isIncome
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
                              : tx.category
                              ? 'bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-900 text-indigo-700 dark:text-indigo-300'
                              : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          <span className="truncate">
                            {tx.is_excluded
                              ? `Excluded · ${tx.exclusion_reason || 'Transfer'}`
                              : isIncome
                              ? tx.category || 'Income'
                              : tx.category || 'Uncategorized · Assign'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop 4-Column Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[11px]">
                    <th className="py-2 pr-3 font-semibold">Date</th>
                    <th className="py-2 pr-3 font-semibold">Merchant / Description</th>
                    <th className="py-2 pr-3 font-semibold">Category</th>
                    <th className="py-2 text-right font-semibold">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredTransactions.map((tx) => {
                    const isEditing = editingTxId === tx.id;
                    const isOutflow = tx.amount_eur < 0;
                    const isIncome = !isOutflow && !tx.is_excluded;
                    return (
                      <tr
                        key={tx.id}
                        className={tx.is_excluded ? 'opacity-60 bg-slate-50/50 dark:bg-slate-950/30' : ''}
                      >
                        <td className="py-2.5 pr-3 whitespace-nowrap font-mono tabular-nums text-slate-500 dark:text-slate-400 align-top">
                          {tx.booking_date}
                        </td>
                        <td className="py-2.5 pr-3 max-w-xs align-top">
                          <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                            {tx.merchant_name}
                          </div>
                          {tx.description && tx.description !== tx.merchant_name && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {tx.description}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 align-top">
                          {isEditing ? (
                            <div className="space-y-2 min-w-[220px]">
                              <select
                                value={draftCategory}
                                onChange={(e) => setDraftCategory(e.target.value)}
                                className="w-full rounded-md border border-indigo-400 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                              >
                                <option value={UNCATEGORIZED_OPTION}>Uncategorized</option>
                                <optgroup label="Income">
                                  {INCOME_CATEGORIES.map((inc) => (
                                    <option key={inc} value={inc}>
                                      {inc}
                                    </option>
                                  ))}
                                </optgroup>
                                <optgroup label="Expenses">
                                  {budgets.map((b) => (
                                    <option key={b.category} value={b.category}>
                                      {b.category}
                                    </option>
                                  ))}
                                </optgroup>
                                <option value={NEW_BUILD_WORKS_OPTION}>New Build Works (Capital · Excl. FIRE)</option>
                          <option value={EXCLUDED_OPTION}>Exclude (Internal Transfer)</option>
                              </select>

                              <label className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={applyRuleForMerchant}
                                  onChange={(e) => setApplyRuleForMerchant(e.target.checked)}
                                  className="accent-indigo-600 rounded"
                                />
                                <span className="truncate">
                                  Always apply rule for &ldquo;{tx.merchant_name}&rdquo;
                                </span>
                              </label>

                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={savingRow}
                                  onClick={() => handleSaveRowCategory(tx)}
                                  className="px-2.5 py-1 rounded-md text-[11px] font-medium text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50"
                                >
                                  {savingRow ? 'Saving...' : 'Save'}
                                </button>
                                <button
                                  type="button"
                                  disabled={savingRow}
                                  onClick={() => setEditingTxId(null)}
                                  className="px-2.5 py-1 rounded-md text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleStartEditRow(tx)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                                tx.is_excluded
                                  ? 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
                                  : isIncome
                                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 hover:border-emerald-400'
                                  : tx.category
                                  ? 'bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-900 text-indigo-700 dark:text-indigo-300 hover:border-indigo-400'
                                  : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-700 dark:text-amber-300 hover:border-amber-400'
                              }`}
                            >
                              {tx.is_excluded
                                ? `Excluded · ${tx.exclusion_reason || 'Transfer'}`
                                : isIncome
                                ? tx.category || 'Income'
                                : tx.category || 'Uncategorized · Assign'}
                            </button>
                          )}
                        </td>
                        <td
                          className={`py-2.5 text-right whitespace-nowrap font-mono font-semibold tabular-nums align-top ${
                            isOutflow
                              ? 'text-slate-900 dark:text-slate-100'
                              : 'text-emerald-600 dark:text-emerald-400'
                          } ${moneyCls}`}
                        >
                          {fmtEurSigned(tx.amount_eur)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </article>

      {/* Connect / Renew Bank Modal */}
      {bankModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="connect-bank-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h2 id="connect-bank-title" className="text-base font-semibold">
                  Connect or Renew Bank (PSD2)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Read-only Open Banking via Enable Banking · 90-day consent
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setBankModalOpen(false);
                  setBankModalError(null);
                }}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {bankModalError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300 break-words"
                >
                  {bankModalError}
                </div>
              )}
              {connections.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Current Connections
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                    {connections.map((c) => {
                      const dLeft = daysUntil(c.consent_valid_until);
                      const needsRenew = c.status !== 'active' || (dLeft !== null && dLeft <= 14);
                      return (
                        <div
                          key={c.id}
                          className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <div className="font-semibold">
                              {c.aspsp_name} ({c.aspsp_country})
                            </div>
                            <div className="text-slate-500 dark:text-slate-400">
                              {c.status === 'active' && dLeft !== null
                                ? dLeft > 0
                                  ? `Valid for ${dLeft} days`
                                  : 'Consent expired'
                                : `Status: ${c.status}`}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={startingBankAuth}
                            onClick={() => handleConnectBank(c.aspsp_name, c.aspsp_country)}
                            className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                              needsRenew
                                ? 'bg-amber-500 hover:bg-amber-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            Renew
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Quick Connect
                </div>
                <div className="space-y-2">
                  {BANK_PRESETS.map((bank) => (
                    <button
                      key={`${bank.name}-${bank.country}`}
                      type="button"
                      disabled={startingBankAuth}
                      onClick={() => handleConnectBank(bank.name, bank.country)}
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-600 bg-slate-50 dark:bg-slate-950/50 flex items-center justify-between text-left transition-colors disabled:opacity-50"
                    >
                      <div>
                        <div className="text-sm font-semibold">
                          {bank.name} ({bank.country})
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {bank.subtitle}
                        </div>
                      </div>
                      <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                        {startingBankAuth ? 'Redirecting...' : 'Connect →'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Other European Bank (ASPSP)
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customBankName}
                    onChange={(e) => setCustomBankName(e.target.value)}
                    placeholder="Bank name (e.g. Millennium BCP)"
                    className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    maxLength={2}
                    value={customBankCountry}
                    onChange={(e) => setCustomBankCountry(e.target.value.toUpperCase())}
                    className="w-14 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs text-center font-mono uppercase"
                  />
                  <button
                    type="button"
                    disabled={startingBankAuth || !customBankName.trim()}
                    onClick={() => handleConnectBank(customBankName, customBankCountry)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40"
                  >
                    Go
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* AI Categorization Review Modal */}
      {aiModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ai-review-title"
        >
          <div className="w-full sm:max-w-xl max-h-[88vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-violet-100 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400 flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h2 id="ai-review-title" className="text-sm sm:text-base font-semibold">
                    AI Transaction Reviewer
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Review &amp; approve proposals for {monthYm}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAiModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close AI reviewer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
              {aiError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300 break-words"
                >
                  {aiError}
                </div>
              )}

              {aiLoading ? (
                <div className="py-12 text-center space-y-2">
                  <Sparkles className="w-6 h-6 text-violet-500 mx-auto animate-pulse" />
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Analyzing uncategorized transactions with Gemini...
                  </p>
                </div>
              ) : aiDrafts.length === 0 && !aiError ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  No uncategorized outflows left to review for {monthYm}.
                </div>
              ) : (
                aiDrafts.map((row, idx) => (
                  <div
                    key={row.tx_id}
                    className={`rounded-xl border p-3 space-y-2 transition-colors ${
                      row.selected
                        ? 'border-violet-200 dark:border-violet-900/80 bg-violet-50/30 dark:bg-violet-950/20'
                        : 'border-slate-200 dark:border-slate-800 opacity-65'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={row.selected}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setAiDrafts((prev) =>
                            prev.map((d, i) => (i === idx ? { ...d, selected: checked } : d))
                          );
                        }}
                        className="accent-violet-600 rounded mt-1 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 break-words leading-snug">
                            {row.merchant_name}
                          </span>
                          <span
                            className={`text-xs font-mono font-semibold tabular-nums shrink-0 ${moneyCls}`}
                          >
                            {fmtEurSigned(row.amount_eur)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-mono tabular-nums">{row.booking_date}</span>
                          <span>·</span>
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${
                              row.confidence === 'high'
                                ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                                : row.confidence === 'medium'
                                ? 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                            }`}
                          >
                            {row.confidence}
                          </span>
                          {row.reason && <span className="truncate">{row.reason}</span>}
                        </div>
                      </div>
                    </div>

                    <select
                      value={row.draftChoice}
                      onChange={(e) => {
                        const val = e.target.value;
                        setAiDrafts((prev) =>
                          prev.map((d, i) =>
                            i === idx
                              ? {
                                  ...d,
                                  draftChoice: val,
                                  selected: val !== UNCATEGORIZED_OPTION,
                                }
                              : d
                          )
                        );
                      }}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                    >
                      <option value={UNCATEGORIZED_OPTION}>Skip (leave uncategorized)</option>
                      <optgroup label="Expenses">
                        {budgets.map((b) => (
                          <option key={b.category} value={b.category}>
                            {b.category}
                          </option>
                        ))}
                      </optgroup>
                      <option value={NEW_BUILD_WORKS_OPTION}>New Build Works (Capital · Excl. FIRE)</option>
                          <option value={EXCLUDED_OPTION}>Exclude (Internal Transfer)</option>
                    </select>
                  </div>
                ))
              )}
            </div>

            {!aiLoading && aiDrafts.length > 0 && (
              <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 space-y-2.5 shrink-0">
                <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={aiSaveRules}
                    onChange={(e) => setAiSaveRules(e.target.checked)}
                    className="accent-violet-600 rounded"
                  />
                  <span>Also save clean merchant rules for future syncs</span>
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={
                      aiApplying ||
                      aiDrafts.filter(
                        (d) => d.selected && d.draftChoice !== UNCATEGORIZED_OPTION
                      ).length === 0
                    }
                    onClick={handleApplyAiReview}
                    className="flex-1 py-2 rounded-lg text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 disabled:opacity-40"
                  >
                    {aiApplying
                      ? 'Applying...'
                      : `Apply Selected (${
                          aiDrafts.filter(
                            (d) => d.selected && d.draftChoice !== UNCATEGORIZED_OPTION
                          ).length
                        })`}
                  </button>
                  <button
                    type="button"
                    disabled={aiApplying}
                    onClick={() => setAiModalOpen(false)}
                    className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
