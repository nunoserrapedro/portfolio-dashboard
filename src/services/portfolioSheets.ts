import { fetchWorkspaceApi } from './googleAuth';

const SHEET_ID_STORAGE_KEY = 'portfolio_dashboard_spreadsheet_id';

export function getSavedSpreadsheetId(): string {
  const envId = (import.meta.env?.VITE_SPREADSHEET_ID || '').trim();
  if (envId) return envId;
  try {
    return (typeof window !== 'undefined' && window.localStorage.getItem(SHEET_ID_STORAGE_KEY)) || '';
  } catch {
    return '';
  }
}

export function saveSpreadsheetId(id: string): void {
  try {
    if (typeof window !== 'undefined') {
      const cleaned = id.trim();
      if (cleaned) {
        window.localStorage.setItem(SHEET_ID_STORAGE_KEY, cleaned);
      } else {
        window.localStorage.removeItem(SHEET_ID_STORAGE_KEY);
      }
    }
  } catch {
    // ignore storage errors
  }
}

export interface HoldingRow {
  rowNumber: number;
  broker: string;
  ticker: string;
  shares: number;
  priceUsd: number;
  valueUsd: number;
  valueEur: number;
  cellRange: string;
}

export interface BrokerCashRow {
  rowNumber: number;
  broker: string;
  cashEur: number;
  cellRange: string;
}

export interface CryptoRow {
  rowNumber: number;
  wallet: string;
  earmark: string;
  btc: number;
  valueUsd: number;
  valueEur: number;
  cellRange: string;
}

export interface MortgageRow {
  rowNumber: number;
  loan: string;
  property: string;
  capitalOwedEur: number;
  monthlyPaymentEur: number;
  cellRange: string;
}

export interface PensionRow {
  rowNumber: number;
  plan: string;
  asOf: string;
  valueEur: number;
  cellRange: string;
}

export interface PropertyRow {
  name: string;
  valueEur: number;
  sharePct: number;
  netRentMonthlyEur: number;
  netRentAnnualEur: number;
  isOwnHome: boolean;
  netYield: number;
  debtEur: number;
  equityEur: number;
}

export interface InsuranceSummaryRow {
  type: string;
  personalAnnualEur: number;
  personalMonthlyEur: number;
  companyAnnualEur: number;
  companyMonthlyEur: number;
  totalAnnualEur: number;
  totalMonthlyEur: number;
}

export interface InsuranceData {
  updatedNote: string;
  personalAnnualEur: number;
  companyAnnualEur: number;
  totalAnnualEur: number;
  byType: InsuranceSummaryRow[];
}

export interface FireExpenseRow {
  name: string;
  monthlyEur: number;
  annualEur: number;
  isMortgage: boolean;
  isTuition: boolean;
}

export interface FireIncomeRow {
  name: string;
  monthlyEur: number;
  annualEur: number;
  isDrawdown: boolean;
}

export interface FirePhaseRow {
  label: string;
  kidsCount: number;
  tuitionMonthlyEur: number;
  totalExpensesMonthlyEur: number;
  rentOnlyGapEur: number;
  with4PctLiquidEur: number;
  monthsInPhase: number;
  remainingTuitionCashEur: number;
}

export interface FireData {
  expenses: FireExpenseRow[];
  incomes: FireIncomeRow[];
  totalMonthlyExpenses: number;
  totalAnnualExpenses: number;
  totalMonthlyIncome: number;
  totalAnnualIncome: number;
  mortgageMonthlyExpense: number;
  tuitionMonthlyExpense: number;
  drawdownRate: number;
  phases: FirePhaseRow[];
  totalRemainingTuitionCashEur: number;
  impliedPermanentCapitalEur: number;
  tuitionOverstatementEur: number;
}

export interface HistoryPoint {
  date: string;
  netWorthEur: number;
  postWorksLiquidEur: number;
  totalDebtEur: number;
  btcUsd: number;
  fireMonthlyGapEur: number;
}

export interface DashboardLabels {
  nearTermTitle: string;
  worksNeed: string;
  shortTermTaxes: string;
  companySharesAfterTax: string;
  otherStocks: string;
  btcPersonal: string;
  cashBrokers: string;
  earmarkedCash: string;
  longTermTitle: string;
  mortgage1: string;
  mortgage2: string;
  mortgage3: string;
  uniFund: string;
  btcLongTerm: string;
  companySharesPreTax: string;
  pensions: string;
  realEstate: string;
  estTaxGains: string;
}

export interface PortfolioData {
  spreadsheetId: string;
  spreadsheetTitle: string;
  syncedAt: string;
  headerSummary: string;
  usdToEur: number;
  btcUsd: number;
  labels: DashboardLabels;
  // Section 1A
  worksOutOfPocketEur: number;
  shortTermTaxesEur: number;
  companySharesAfterTaxEur: number;
  otherStocksEur: number;
  btcPersonalEur: number;
  cashBrokersEur: number;
  earmarkedCashEur: number;
  // Section 1B
  mortgage1Eur: number;
  mortgage2Eur: number;
  mortgage3Eur: number;
  uniFundEur: number;
  btcLongTermEur: number;
  // Section 2
  companySharesPreTaxEur: number;
  btcAllEur: number;
  totalCashEur: number;
  pensionsEur: number;
  realEstateEur: number;
  estTaxGainsEur: number;
  // Quantities for exact What-If sensitivity
  btcPersonalQty: number;
  btcLongTermQty: number;
  // Editable & detailed records
  holdings: HoldingRow[];
  brokerCash: BrokerCashRow[];
  crypto: CryptoRow[];
  mortgages: MortgageRow[];
  pensions: PensionRow[];
  properties: PropertyRow[];
  rentalPortfolioYield: number;
  insurance: InsuranceData;
  fire: FireData;
  // Sheet health & history
  hasHistoryTab: boolean;
  history: HistoryPoint[];
  hasLiquidPctFormulaBug: boolean;
  dashboardTabName: string;
  mortgagesAsOf: string;
  holdingsNote: string;
}

export interface SheetCellUpdate {
  range: string;
  label: string;
  oldValue: number | string;
  newValue: number | string;
  unit: 'shares' | 'BTC' | 'EUR' | 'formula' | 'text';
}

export interface DriveSpreadsheet {
  id: string;
  name: string;
  modifiedTime?: string;
}

function escapeTab(name: string): string {
  return `'${name.replace(/'/g, "''")}'`;
}

function toNum(v: unknown, fallback = 0): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const cleaned = v.replace(/[€$,%\s]/g, '').trim();
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function toStr(v: unknown, fallback = ''): string {
  const s = String(v ?? '').trim();
  return s || fallback;
}

function cell(rows: unknown[][], row1: number, col0: number): unknown {
  return rows[row1 - 1]?.[col0];
}

function findTab(available: string[], target: string): string | null {
  const exact = available.find((t) => t.toLowerCase() === target.toLowerCase());
  if (exact) return exact;
  const partial = available.find((t) => t.toLowerCase().includes(target.toLowerCase()));
  return partial || null;
}

export async function findPortfolioSpreadsheets(
  options: { interactive?: boolean; clientId?: string } = { interactive: true }
): Promise<DriveSpreadsheet[]> {
  const params = new URLSearchParams({
    q: "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false",
    orderBy: 'modifiedTime desc',
    pageSize: '25',
    fields: 'files(id,name,modifiedTime)',
  });

  const res = await fetchWorkspaceApi<{ files?: DriveSpreadsheet[] }>(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    {},
    options
  );
  const files = res.files || [];

  return [...files].sort((a, b) => {
    const score = (name: string) => {
      const lower = name.toLowerCase();
      let s = 0;
      if (lower.includes('portfolio')) s += 10;
      if (lower.includes('final')) s += 3;
      if (lower.includes('dashboard')) s += 2;
      return s;
    };
    const diff = score(b.name) - score(a.name);
    if (diff !== 0) return diff;
    return (b.modifiedTime || '').localeCompare(a.modifiedTime || '');
  });
}

export async function fetchPortfolioFromSheet(
  spreadsheetId: string,
  options: { interactive?: boolean; clientId?: string } = { interactive: true }
): Promise<PortfolioData> {
  const id = encodeURIComponent(spreadsheetId.trim());

  const meta = await fetchWorkspaceApi<{
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${id}?fields=properties.title,sheets.properties.title`,
    {},
    options
  );

  const titles = (meta.sheets || [])
    .map((s) => s.properties?.title)
    .filter((t): t is string => Boolean(t));

  if (titles.length === 0) {
    throw new Error('No tabs found in the spreadsheet.');
  }

  const dashboardTab = findTab(titles, 'Dashboard') || titles[0];
  const settingsTab = findTab(titles, 'Settings');
  const holdingsTab = findTab(titles, 'Holdings');
  const cryptoTab = findTab(titles, 'Crypto');
  const mortgagesTab = findTab(titles, 'Mortgages');
  const pensionsTab = findTab(titles, 'Pensions');
  const propertiesTab = findTab(titles, 'Properties');
  const insuranceTab = findTab(titles, 'Insurance');
  const fireTab = findTab(titles, 'FIRE');
  const historyTab = findTab(titles, 'History');

  const requestedRanges: Array<{ key: string; range: string }> = [
    { key: 'dashboard', range: `${escapeTab(dashboardTab)}!A1:F70` },
  ];
  if (settingsTab) requestedRanges.push({ key: 'settings', range: `${escapeTab(settingsTab)}!A1:D12` });
  if (holdingsTab) requestedRanges.push({ key: 'holdings', range: `${escapeTab(holdingsTab)}!A1:H45` });
  if (cryptoTab) requestedRanges.push({ key: 'crypto', range: `${escapeTab(cryptoTab)}!A1:E18` });
  if (mortgagesTab) requestedRanges.push({ key: 'mortgages', range: `${escapeTab(mortgagesTab)}!A1:D12` });
  if (pensionsTab) requestedRanges.push({ key: 'pensions', range: `${escapeTab(pensionsTab)}!A1:C10` });
  if (propertiesTab) requestedRanges.push({ key: 'properties', range: `${escapeTab(propertiesTab)}!A1:H15` });
  if (insuranceTab) requestedRanges.push({ key: 'insurance', range: `${escapeTab(insuranceTab)}!A1:H28` });
  if (fireTab) requestedRanges.push({ key: 'fire', range: `${escapeTab(fireTab)}!A1:I55` });
  if (historyTab) requestedRanges.push({ key: 'history', range: `${escapeTab(historyTab)}!A1:F200` });

  const params = new URLSearchParams();
  requestedRanges.forEach((item) => params.append('ranges', item.range));
  params.set('valueRenderOption', 'UNFORMATTED_VALUE');

  const batch = await fetchWorkspaceApi<{
    valueRanges?: Array<{ values?: unknown[][] }>;
  }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${id}/values:batchGet?${params.toString()}`,
    {},
    options
  );

  const byKey: Record<string, unknown[][]> = {};
  requestedRanges.forEach((item, idx) => {
    byKey[item.key] = batch.valueRanges?.[idx]?.values || [];
  });

  const dashRows = byKey.dashboard || [];
  const settingsRows = byKey.settings || [];
  const holdingsRows = byKey.holdings || [];
  const cryptoRows = byKey.crypto || [];
  const mortgagesRows = byKey.mortgages || [];
  const pensionsRows = byKey.pensions || [];
  const propertiesRows = byKey.properties || [];
  const insuranceRows = byKey.insurance || [];
  const fireRows = byKey.fire || [];
  const historyRows = byKey.history || [];

  const usdToEur = toNum(cell(settingsRows, 3, 1), 0.94);
  const btcUsd = toNum(cell(settingsRows, 4, 1), 50000);
  const headerSummary = toStr(cell(dashRows, 2, 0));

  // Parse editable stock holdings
  const holdings: HoldingRow[] = [];
  if (holdingsTab) {
    for (let r = 5; r <= Math.min(holdingsRows.length, 32); r++) {
      const broker = toStr(cell(holdingsRows, r, 0));
      const ticker = toStr(cell(holdingsRows, r, 1));
      if (!broker || !ticker) continue;
      const lower = broker.toLowerCase();
      if (lower.startsWith('subtotal') || lower.startsWith('total') || lower.includes('cash at broker')) {
        continue;
      }
      holdings.push({
        rowNumber: r,
        broker,
        ticker,
        shares: toNum(cell(holdingsRows, r, 2)),
        priceUsd: toNum(cell(holdingsRows, r, 4)),
        valueUsd: toNum(cell(holdingsRows, r, 5)),
        valueEur: toNum(cell(holdingsRows, r, 6)),
        cellRange: `${escapeTab(holdingsTab)}!C${r}`,
      });
    }
  }

  // Parse broker cash rows
  const brokerCash: BrokerCashRow[] = [];
  let holdingsNote = '';
  if (holdingsTab) {
    let inCashSection = false;
    for (let r = 1; r <= holdingsRows.length; r++) {
      const colA = toStr(cell(holdingsRows, r, 0));
      if (colA.toLowerCase().includes('as of')) holdingsNote = colA;
      if (colA.toLowerCase().includes('cash at broker')) {
        inCashSection = true;
        continue;
      }
      if (!inCashSection) continue;
      if (!colA || colA.toLowerCase() === 'broker') continue;
      if (colA.toLowerCase().startsWith('total')) {
        inCashSection = false;
        continue;
      }
      brokerCash.push({
        rowNumber: r,
        broker: colA,
        cashEur: toNum(cell(holdingsRows, r, 6)),
        cellRange: `${escapeTab(holdingsTab)}!G${r}`,
      });
    }
  }

  // Parse crypto wallet rows
  const crypto: CryptoRow[] = [];
  if (cryptoTab) {
    for (let r = 4; r <= Math.min(cryptoRows.length, 14); r++) {
      const wallet = toStr(cell(cryptoRows, r, 0));
      const earmark = toStr(cell(cryptoRows, r, 1));
      if (!wallet || !earmark) continue;
      crypto.push({
        rowNumber: r,
        wallet,
        earmark,
        btc: toNum(cell(cryptoRows, r, 2)),
        valueUsd: toNum(cell(cryptoRows, r, 3)),
        valueEur: toNum(cell(cryptoRows, r, 4)),
        cellRange: `${escapeTab(cryptoTab)}!C${r}`,
      });
    }
  }

  const btcPersonalQty = crypto
    .filter((c) => c.earmark.toLowerCase().includes('personal'))
    .reduce((acc, c) => acc + c.btc, 0);
  const btcLongTermQty = crypto
    .filter((c) => !c.earmark.toLowerCase().includes('personal'))
    .reduce((acc, c) => acc + c.btc, 0);

  // Parse mortgages
  const mortgages: MortgageRow[] = [];
  const mortgagesAsOf = toStr(cell(mortgagesRows, 1, 0));
  if (mortgagesTab) {
    for (let r = 4; r <= Math.min(mortgagesRows.length, 10); r++) {
      const loan = toStr(cell(mortgagesRows, r, 0));
      const property = toStr(cell(mortgagesRows, r, 1));
      if (!loan || loan.toLowerCase().startsWith('total')) break;
      mortgages.push({
        rowNumber: r,
        loan,
        property,
        capitalOwedEur: toNum(cell(mortgagesRows, r, 2)),
        monthlyPaymentEur: toNum(cell(mortgagesRows, r, 3)),
        cellRange: `${escapeTab(mortgagesTab)}!C${r}`,
      });
    }
  }

  // Parse pensions
  const pensions: PensionRow[] = [];
  if (pensionsTab) {
    for (let r = 4; r <= Math.min(pensionsRows.length, 8); r++) {
      const plan = toStr(cell(pensionsRows, r, 0));
      if (!plan || plan.toLowerCase().startsWith('total')) break;
      pensions.push({
        rowNumber: r,
        plan,
        asOf: toStr(cell(pensionsRows, r, 1)),
        valueEur: toNum(cell(pensionsRows, r, 2)),
        cellRange: `${escapeTab(pensionsTab)}!C${r}`,
      });
    }
  }

  // Parse properties
  const properties: PropertyRow[] = [];
  let rentalPortfolioYield = 0;
  for (let r = 4; r <= Math.min(propertiesRows.length, 13); r++) {
    const name = toStr(cell(propertiesRows, r, 0));
    if (!name) continue;
    const lower = name.toLowerCase();
    if (lower.startsWith('total')) continue;
    if (lower.includes('yield')) {
      rentalPortfolioYield = toNum(cell(propertiesRows, r, 5));
      continue;
    }
    if (lower.startsWith('•')) break;
    const valueEur = toNum(cell(propertiesRows, r, 1));
    if (valueEur <= 0) continue;
    const rentRaw = cell(propertiesRows, r, 3);
    const isOwnHome = typeof rentRaw === 'string' && rentRaw.toLowerCase().includes('own');
    const netRentMonthlyEur = isOwnHome ? 0 : toNum(rentRaw);
    const netRentAnnualEur = isOwnHome ? 0 : toNum(cell(propertiesRows, r, 4), netRentMonthlyEur * 12);
    const debtEur = toNum(cell(propertiesRows, r, 6));
    properties.push({
      name,
      valueEur,
      sharePct: toNum(cell(propertiesRows, r, 2)),
      netRentMonthlyEur,
      netRentAnnualEur,
      isOwnHome,
      netYield: isOwnHome ? 0 : toNum(cell(propertiesRows, r, 5), valueEur > 0 ? netRentAnnualEur / valueEur : 0),
      debtEur,
      equityEur: toNum(cell(propertiesRows, r, 7), valueEur - debtEur),
    });
  }

  // Parse Insurance summary table dynamically
  const insuranceByType: InsuranceSummaryRow[] = [];
  let insPersonalAnnual = 0;
  let insCompanyAnnual = 0;
  let insTotalAnnual = 0;
  let inInsSummary = false;
  const insUpdatedNote = toStr(cell(insuranceRows, 2, 0));

  for (let r = 1; r <= insuranceRows.length; r++) {
    const colA = toStr(cell(insuranceRows, r, 0));
    const lower = colA.toLowerCase();
    if (!colA) continue;
    if (lower.includes('summary by insurance type')) {
      inInsSummary = true;
      continue;
    }
    if (!inInsSummary) {
      if (lower === 'personal') insPersonalAnnual = toNum(cell(insuranceRows, r, 6));
      else if (lower.startsWith('company')) insCompanyAnnual = toNum(cell(insuranceRows, r, 6));
      else if (lower.startsWith('total')) insTotalAnnual = toNum(cell(insuranceRows, r, 6));
      continue;
    }
    if (lower === 'type') continue;
    if (lower.startsWith('total')) {
      insPersonalAnnual = toNum(cell(insuranceRows, r, 1), insPersonalAnnual);
      insCompanyAnnual = toNum(cell(insuranceRows, r, 3), insCompanyAnnual);
      insTotalAnnual = toNum(cell(insuranceRows, r, 5), insTotalAnnual);
      break;
    }
    insuranceByType.push({
      type: colA,
      personalAnnualEur: toNum(cell(insuranceRows, r, 1)),
      personalMonthlyEur: toNum(cell(insuranceRows, r, 2)),
      companyAnnualEur: toNum(cell(insuranceRows, r, 3)),
      companyMonthlyEur: toNum(cell(insuranceRows, r, 4)),
      totalAnnualEur: toNum(cell(insuranceRows, r, 5)),
      totalMonthlyEur: toNum(cell(insuranceRows, r, 6)),
    });
  }

  // Parse revamped FIRE tab (expenses, income, school step-down phases, drawdown rate)
  const fireExpenses: FireExpenseRow[] = [];
  const fireIncomes: FireIncomeRow[] = [];
  const firePhases: FirePhaseRow[] = [];
  let totalMonthlyExpenses = 0;
  let totalAnnualExpenses = 0;
  let totalMonthlyIncome = 0;
  let totalAnnualIncome = 0;
  let drawdownRate = 0.04;
  let totalRemainingTuitionCashEur = 0;
  let impliedPermanentCapitalEur = 0;
  let tuitionOverstatementEur = 0;
  let mode: 'none' | 'expenses' | 'income' | 'phases' = 'none';

  for (let r = 1; r <= fireRows.length; r++) {
    const label = toStr(cell(fireRows, r, 0));
    if (!label) continue;
    const lower = label.toLowerCase();

    if (lower === 'expense') {
      mode = 'expenses';
      continue;
    }
    if (lower.startsWith('income')) {
      mode = 'income';
      continue;
    }
    if (lower === 'phase') {
      mode = 'phases';
      continue;
    }
    if (lower.startsWith('total expenses')) {
      totalMonthlyExpenses = toNum(cell(fireRows, r, 1));
      totalAnnualExpenses = toNum(cell(fireRows, r, 3), totalMonthlyExpenses * 12);
      mode = 'none';
      continue;
    }
    if (lower.startsWith('total income')) {
      totalMonthlyIncome = toNum(cell(fireRows, r, 1));
      totalAnnualIncome = toNum(cell(fireRows, r, 3), totalMonthlyIncome * 12);
      mode = 'none';
      continue;
    }
    if (lower.startsWith('total remaining tuition')) {
      totalRemainingTuitionCashEur = toNum(cell(fireRows, r, 7));
      mode = 'none';
      continue;
    }
    if (lower.includes('implied permanent capital')) {
      tuitionOverstatementEur = toNum(cell(fireRows, r, 4));
      impliedPermanentCapitalEur = toNum(cell(fireRows, r, 7));
      continue;
    }
    if (lower.includes('drawdown rate')) {
      drawdownRate = toNum(cell(fireRows, r, 1), 0.04);
      continue;
    }
    if (lower.startsWith('surplus') || lower.startsWith('•') || lower.startsWith('fire timeline')) {
      continue;
    }

    if (mode === 'expenses') {
      const monthlyEur = toNum(cell(fireRows, r, 1));
      const annualEur = toNum(cell(fireRows, r, 3), monthlyEur * 12);
      if (monthlyEur > 0 || annualEur > 0) {
        fireExpenses.push({
          name: label,
          monthlyEur,
          annualEur,
          isMortgage: lower.includes('mortgage') || lower.includes('loan'),
          isTuition: lower.includes('private school') || lower.includes('tuition'),
        });
      }
    } else if (mode === 'income') {
      const monthlyEur = toNum(cell(fireRows, r, 1));
      const annualEur = toNum(cell(fireRows, r, 3), monthlyEur * 12);
      const isDrawdown = lower.includes('drawdown');
      if (monthlyEur > 0 || annualEur > 0 || isDrawdown) {
        fireIncomes.push({
          name: label,
          monthlyEur,
          annualEur,
          isDrawdown,
        });
      }
    } else if (mode === 'phases') {
      const totalExp = toNum(cell(fireRows, r, 3));
      if (totalExp > 0) {
        firePhases.push({
          label,
          kidsCount: toNum(cell(fireRows, r, 1)),
          tuitionMonthlyEur: toNum(cell(fireRows, r, 2)),
          totalExpensesMonthlyEur: totalExp,
          rentOnlyGapEur: toNum(cell(fireRows, r, 4)),
          with4PctLiquidEur: toNum(cell(fireRows, r, 5)),
          monthsInPhase: toNum(cell(fireRows, r, 6)),
          remainingTuitionCashEur: toNum(cell(fireRows, r, 7)),
        });
      }
    }
  }

  // Fallback to Dashboard Section 4 if FIRE tab rows were missing
  if (totalMonthlyExpenses === 0) {
    totalMonthlyExpenses =
      toNum(cell(dashRows, 50, 1)) || fireExpenses.reduce((s, e) => s + e.monthlyEur, 0);
    totalAnnualExpenses = totalMonthlyExpenses * 12;
  }
  if (totalMonthlyIncome === 0) {
    totalMonthlyIncome =
      toNum(cell(dashRows, 51, 1)) || fireIncomes.reduce((s, i) => s + i.monthlyEur, 0);
    totalAnnualIncome = totalMonthlyIncome * 12;
  }
  if (totalRemainingTuitionCashEur === 0) {
    totalRemainingTuitionCashEur =
      toNum(cell(dashRows, 62, 4)) ||
      firePhases.reduce((s, p) => s + p.remainingTuitionCashEur, 0);
  }

  const mortgageMonthlyFromFire = fireExpenses
    .filter((e) => e.isMortgage)
    .reduce((s, e) => s + e.monthlyEur, 0);
  const mortgageMonthlyFromTab = mortgages.reduce((s, m) => s + m.monthlyPaymentEur, 0);
  const tuitionMonthlyExpense = fireExpenses
    .filter((e) => e.isTuition)
    .reduce((s, e) => s + e.monthlyEur, 0);

  // Parse History tab if present
  const history: HistoryPoint[] = [];
  if (historyTab && historyRows.length > 1) {
    for (let r = 2; r <= historyRows.length; r++) {
      const rawDate = cell(historyRows, r, 0);
      const netWorthEur = toNum(cell(historyRows, r, 1), NaN);
      if (!rawDate || !Number.isFinite(netWorthEur)) continue;
      let dateStr = String(rawDate).trim();
      if (typeof rawDate === 'number' && rawDate > 20000) {
        const ms = Math.round((rawDate - 25569) * 86400 * 1000);
        dateStr = new Date(ms).toISOString().slice(0, 10);
      }
      history.push({
        date: dateStr,
        netWorthEur,
        postWorksLiquidEur: toNum(cell(historyRows, r, 2)),
        totalDebtEur: toNum(cell(historyRows, r, 3)),
        btcUsd: toNum(cell(historyRows, r, 4)),
        fireMonthlyGapEur: toNum(cell(historyRows, r, 5)),
      });
    }
  }

  const btcPersonalEur = toNum(cell(dashRows, 8, 4));
  const btcLongTermEur = toNum(cell(dashRows, 17, 4));

  const b41 = toNum(cell(dashRows, 41, 1));
  const b42 = toNum(cell(dashRows, 42, 1));
  const c41 = cell(dashRows, 41, 2);
  const c42 = cell(dashRows, 42, 2);
  const hasLiquidPctFormulaBug =
    (b41 > 0 && (c41 === undefined || c41 === '' || toNum(c41) === 0)) ||
    (b42 > 0 && (c42 === undefined || c42 === '' || toNum(c42) === 0));

  const labels: DashboardLabels = {
    nearTermTitle: toStr(cell(dashRows, 4, 0), '1A. Near-Term Cash'),
    worksNeed: toStr(cell(dashRows, 6, 0), 'Near-term project costs'),
    shortTermTaxes: toStr(cell(dashRows, 7, 0), 'Short-term taxes (<1 yr)'),
    companySharesAfterTax: toStr(cell(dashRows, 6, 3), 'Company shares (after tax)'),
    otherStocks: toStr(cell(dashRows, 7, 3), 'Other stocks'),
    btcPersonal: toStr(cell(dashRows, 8, 3), 'Bitcoin — personal'),
    cashBrokers: toStr(cell(dashRows, 9, 3), 'Cash at brokers'),
    earmarkedCash: toStr(cell(dashRows, 10, 3), 'Earmarked cash'),
    longTermTitle: toStr(cell(dashRows, 14, 0), '1B. Long-Term Freedom Target'),
    mortgage1: toStr(cell(dashRows, 16, 0), 'Mortgage 1'),
    mortgage2: toStr(cell(dashRows, 17, 0), 'Mortgage 2'),
    mortgage3: toStr(cell(dashRows, 18, 0), 'Mortgage 3'),
    uniFund: toStr(cell(dashRows, 19, 0), 'Education fund'),
    btcLongTerm: toStr(cell(dashRows, 17, 3), 'Bitcoin — long-term fund'),
    companySharesPreTax: toStr(cell(dashRows, 27, 0), 'Company shares (pre-tax)'),
    pensions: toStr(cell(dashRows, 31, 0), 'Pensions'),
    realEstate: toStr(cell(dashRows, 32, 0), 'Real estate'),
    estTaxGains: toStr(cell(dashRows, 31, 3), 'Est. tax on gains'),
  };

  return {
    spreadsheetId: spreadsheetId.trim(),
    spreadsheetTitle: meta.properties?.title || 'Portfolio',
    syncedAt: new Date().toISOString(),
    headerSummary,
    usdToEur,
    btcUsd,
    labels,
    worksOutOfPocketEur: toNum(cell(dashRows, 6, 1)),
    shortTermTaxesEur: toNum(cell(dashRows, 7, 1)),
    companySharesAfterTaxEur: toNum(cell(dashRows, 6, 4)),
    otherStocksEur: toNum(cell(dashRows, 7, 4)),
    btcPersonalEur,
    cashBrokersEur: toNum(cell(dashRows, 9, 4)),
    earmarkedCashEur: toNum(cell(dashRows, 10, 4)),
    mortgage1Eur: toNum(cell(dashRows, 16, 1)),
    mortgage2Eur: toNum(cell(dashRows, 17, 1)),
    mortgage3Eur: toNum(cell(dashRows, 18, 1)),
    uniFundEur: toNum(cell(dashRows, 19, 1)),
    btcLongTermEur,
    companySharesPreTaxEur: toNum(cell(dashRows, 27, 1)),
    btcAllEur: toNum(cell(dashRows, 29, 1), btcPersonalEur + btcLongTermEur),
    totalCashEur: toNum(cell(dashRows, 30, 1)),
    pensionsEur: toNum(cell(dashRows, 31, 1)),
    realEstateEur: toNum(cell(dashRows, 32, 1)),
    estTaxGainsEur: toNum(cell(dashRows, 31, 4)),
    btcPersonalQty:
      btcPersonalQty || (usdToEur * btcUsd > 0 ? btcPersonalEur / (usdToEur * btcUsd) : 0),
    btcLongTermQty:
      btcLongTermQty || (usdToEur * btcUsd > 0 ? btcLongTermEur / (usdToEur * btcUsd) : 0),
    holdings,
    brokerCash,
    crypto,
    mortgages,
    pensions,
    properties,
    rentalPortfolioYield,
    insurance: {
      updatedNote: insUpdatedNote,
      personalAnnualEur: insPersonalAnnual,
      companyAnnualEur: insCompanyAnnual,
      totalAnnualEur: insTotalAnnual,
      byType: insuranceByType,
    },
    fire: {
      expenses: fireExpenses,
      incomes: fireIncomes,
      totalMonthlyExpenses,
      totalAnnualExpenses,
      totalMonthlyIncome,
      totalAnnualIncome,
      mortgageMonthlyExpense: mortgageMonthlyFromFire || mortgageMonthlyFromTab,
      tuitionMonthlyExpense,
      drawdownRate,
      phases: firePhases,
      totalRemainingTuitionCashEur,
      impliedPermanentCapitalEur,
      tuitionOverstatementEur,
    },
    hasHistoryTab: Boolean(historyTab),
    history,
    hasLiquidPctFormulaBug,
    dashboardTabName: dashboardTab,
    mortgagesAsOf,
    holdingsNote,
  };
}

export async function applySheetUpdates(
  spreadsheetId: string,
  updates: SheetCellUpdate[]
): Promise<void> {
  if (updates.length === 0) return;
  const id = encodeURIComponent(spreadsheetId.trim());
  await fetchWorkspaceApi(
    `https://sheets.googleapis.com/v4/spreadsheets/${id}/values:batchUpdate`,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: updates.map((u) => ({
          range: u.range,
          values: [[u.newValue]],
        })),
      }),
    },
    { interactive: true }
  );
}

export async function logHistorySnapshot(
  spreadsheetId: string,
  hasHistoryTab: boolean,
  existingHistory: HistoryPoint[],
  snapshot: HistoryPoint
): Promise<void> {
  const id = encodeURIComponent(spreadsheetId.trim());

  if (!hasHistoryTab) {
    await fetchWorkspaceApi(
      `https://sheets.googleapis.com/v4/spreadsheets/${id}:batchUpdate`,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: [
            {
              addSheet: {
                properties: {
                  title: 'History',
                  gridProperties: { frozenRowCount: 1 },
                },
              },
            },
          ],
        }),
      },
      { interactive: true }
    );

    await fetchWorkspaceApi(
      `https://sheets.googleapis.com/v4/spreadsheets/${id}/values/${encodeURIComponent(
        "'History'!A1:F2"
      )}?valueInputOption=USER_ENTERED`,
      {
        method: 'PUT',
        body: JSON.stringify({
          values: [
            [
              'Date',
              'Net Worth (EUR)',
              'Post-Works Liquid (EUR)',
              'Total Debt (EUR)',
              'BTC (USD)',
              'FIRE Monthly Gap (EUR)',
            ],
            [
              snapshot.date,
              Math.round(snapshot.netWorthEur),
              Math.round(snapshot.postWorksLiquidEur),
              Math.round(snapshot.totalDebtEur),
              Math.round(snapshot.btcUsd),
              Math.round(snapshot.fireMonthlyGapEur),
            ],
          ],
        }),
      },
      { interactive: true }
    );
    return;
  }

  const existingIdx = existingHistory.findIndex((h) => h.date === snapshot.date);
  const rowValues = [
    snapshot.date,
    Math.round(snapshot.netWorthEur),
    Math.round(snapshot.postWorksLiquidEur),
    Math.round(snapshot.totalDebtEur),
    Math.round(snapshot.btcUsd),
    Math.round(snapshot.fireMonthlyGapEur),
  ];

  if (existingIdx >= 0) {
    const rowNumber = existingIdx + 2;
    await fetchWorkspaceApi(
      `https://sheets.googleapis.com/v4/spreadsheets/${id}/values/${encodeURIComponent(
        `'History'!A${rowNumber}:F${rowNumber}`
      )}?valueInputOption=USER_ENTERED`,
      {
        method: 'PUT',
        body: JSON.stringify({ values: [rowValues] }),
      },
      { interactive: true }
    );
  } else {
    await fetchWorkspaceApi(
      `https://sheets.googleapis.com/v4/spreadsheets/${id}/values/${encodeURIComponent(
        "'History'!A:F"
      )}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
      {
        method: 'POST',
        body: JSON.stringify({ values: [rowValues] }),
      },
      { interactive: true }
    );
  }
}

export function buildLiquidPctFormulaFix(dashboardTabName: string): SheetCellUpdate[] {
  const tab = escapeTab(dashboardTabName);
  return [
    {
      range: `${tab}!C39`,
      label: 'Allocation · Row 39 (% of liquid)',
      oldValue: 'ROW()<=40 formula',
      newValue: '=IF(SUM($B$39:$B$42)=0,0,B39/SUM($B$39:$B$42))',
      unit: 'formula',
    },
    {
      range: `${tab}!C40`,
      label: 'Allocation · Row 40 (% of liquid)',
      oldValue: 'ROW()<=40 formula',
      newValue: '=IF(SUM($B$39:$B$42)=0,0,B40/SUM($B$39:$B$42))',
      unit: 'formula',
    },
    {
      range: `${tab}!C41`,
      label: 'Allocation · Row 41 (% of liquid)',
      oldValue: 'blank',
      newValue: '=IF(SUM($B$39:$B$42)=0,0,B41/SUM($B$39:$B$42))',
      unit: 'formula',
    },
    {
      range: `${tab}!C42`,
      label: 'Allocation · Row 42 (% of liquid)',
      oldValue: 'blank',
      newValue: '=IF(SUM($B$39:$B$42)=0,0,B42/SUM($B$39:$B$42))',
      unit: 'formula',
    },
  ];
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export interface CsvImportResult {
  matchedUpdates: SheetCellUpdate[];
  unchangedCount: number;
  unmatchedTickers: Array<{ ticker: string; shares: number }>;
}

export function parseBrokerCsv(
  broker: string,
  csvText: string,
  holdings: HoldingRow[]
): CsvImportResult {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const parsedMap = new Map<string, number>();

  const ibkrHeaderLine = lines.find((l) => /^Open Positions,Header,/i.test(l));
  if (ibkrHeaderLine) {
    const headers = splitCsvLine(ibkrHeaderLine).map((h) => h.toLowerCase());
    const discIdx = headers.indexOf('datadiscriminator');
    const assetIdx = headers.indexOf('asset category');
    const symIdx = headers.indexOf('symbol');
    const qtyIdx = headers.indexOf('quantity');

    for (const line of lines) {
      if (!/^Open Positions,Data,/i.test(line)) continue;
      const cols = splitCsvLine(line);
      if (discIdx >= 0 && cols[discIdx]?.toLowerCase() !== 'summary') continue;
      if (assetIdx >= 0 && !cols[assetIdx]?.toLowerCase().includes('stock')) continue;
      const sym = cols[symIdx]?.toUpperCase().trim();
      const qty = toNum(cols[qtyIdx], NaN);
      if (sym && Number.isFinite(qty)) {
        parsedMap.set(sym, (parsedMap.get(sym) || 0) + qty);
      }
    }
  } else if (lines.length >= 2) {
    const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/^"|"$/g, ''));
    const symIdx = headers.findIndex((h) =>
      ['ticker', 'symbol', 'instrument', 'stock', 'code'].some((k) => h === k || h.includes(k))
    );
    const qtyIdx = headers.findIndex((h) =>
      ['quantity', 'shares', 'no. of shares', 'position', 'owned quantity'].some(
        (k) => h === k || h.includes(k)
      )
    );

    if (symIdx >= 0 && qtyIdx >= 0) {
      for (let i = 1; i < lines.length; i++) {
        const cols = splitCsvLine(lines[i]);
        const rawSym = (cols[symIdx] || '').toUpperCase().trim();
        const sym = rawSym.replace(/_[A-Z0-9_]+$/, '').replace(/\.[A-Z]+$/, '');
        const qty = toNum(cols[qtyIdx], NaN);
        if (sym && Number.isFinite(qty)) {
          parsedMap.set(sym, (parsedMap.get(sym) || 0) + qty);
        }
      }
    }
  }

  const brokerHoldings = holdings.filter(
    (h) => h.broker.toLowerCase() === broker.toLowerCase()
  );
  const byTicker = new Map(brokerHoldings.map((h) => [h.ticker.toUpperCase(), h]));

  const matchedUpdates: SheetCellUpdate[] = [];
  const unmatchedTickers: Array<{ ticker: string; shares: number }> = [];
  let unchangedCount = 0;

  for (const [ticker, newShares] of parsedMap.entries()) {
    const existing = byTicker.get(ticker);
    if (!existing) {
      unmatchedTickers.push({ ticker, shares: newShares });
      continue;
    }
    if (Math.abs(existing.shares - newShares) < 1e-6) {
      unchangedCount++;
      continue;
    }
    matchedUpdates.push({
      range: existing.cellRange,
      label: `${existing.broker} · ${existing.ticker}`,
      oldValue: existing.shares,
      newValue: Number(newShares.toFixed(6)),
      unit: 'shares',
    });
  }

  return { matchedUpdates, unchangedCount, unmatchedTickers };
}
