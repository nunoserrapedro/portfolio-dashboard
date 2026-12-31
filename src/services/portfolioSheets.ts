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
  // Editable source records
  holdings: HoldingRow[];
  brokerCash: BrokerCashRow[];
  crypto: CryptoRow[];
  mortgages: MortgageRow[];
  pensions: PensionRow[];
}

export interface SheetCellUpdate {
  range: string;
  label: string;
  oldValue: number;
  newValue: number;
  unit: 'shares' | 'BTC' | 'EUR';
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

function findTab(available: string[], target: string): string {
  const exact = available.find((t) => t.toLowerCase() === target.toLowerCase());
  if (exact) return exact;
  const partial = available.find((t) => t.toLowerCase().includes(target.toLowerCase()));
  return partial || target;
}

export interface DriveSpreadsheet {
  id: string;
  name: string;
  modifiedTime?: string;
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

  // Rank spreadsheets containing "portfolio" first (preferring "final" / most recent)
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

  const tabNames = {
    dashboard: findTab(titles, 'Dashboard'),
    settings: findTab(titles, 'Settings'),
    holdings: findTab(titles, 'Holdings'),
    crypto: findTab(titles, 'Crypto'),
    mortgages: findTab(titles, 'Mortgages'),
    pensions: findTab(titles, 'Pensions'),
  };

  const ranges = [
    `${escapeTab(tabNames.dashboard)}!A1:F46`,
    `${escapeTab(tabNames.settings)}!A1:D10`,
    `${escapeTab(tabNames.holdings)}!A1:H40`,
    `${escapeTab(tabNames.crypto)}!A1:E16`,
    `${escapeTab(tabNames.mortgages)}!A1:D12`,
    `${escapeTab(tabNames.pensions)}!A1:C10`,
  ];

  const params = new URLSearchParams();
  ranges.forEach((r) => params.append('ranges', r));
  params.set('valueRenderOption', 'UNFORMATTED_VALUE');

  const batch = await fetchWorkspaceApi<{
    valueRanges?: Array<{ values?: unknown[][] }>;
  }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${id}/values:batchGet?${params.toString()}`,
    {},
    options
  );

  const [
    dashRows = [],
    settingsRows = [],
    holdingsRows = [],
    cryptoRows = [],
    mortgagesRows = [],
    pensionsRows = [],
  ] = (batch.valueRanges || []).map((vr) => vr.values || []);

  const usdToEur = toNum(cell(settingsRows, 3, 1), 0.94);
  const btcUsd = toNum(cell(settingsRows, 4, 1), 50000);
  const headerSummary = toStr(cell(dashRows, 2, 0));

  // Parse editable stock holdings dynamically
  const holdings: HoldingRow[] = [];
  for (let r = 5; r <= Math.min(holdingsRows.length, 30); r++) {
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
      cellRange: `${escapeTab(tabNames.holdings)}!C${r}`,
    });
  }

  // Parse broker cash rows
  const brokerCash: BrokerCashRow[] = [];
  let inCashSection = false;
  for (let r = 1; r <= holdingsRows.length; r++) {
    const colA = toStr(cell(holdingsRows, r, 0));
    if (colA.toLowerCase().includes('cash at broker')) {
      inCashSection = true;
      continue;
    }
    if (!inCashSection) continue;
    if (!colA || colA.toLowerCase() === 'broker') continue;
    if (colA.toLowerCase().startsWith('total')) break;
    brokerCash.push({
      rowNumber: r,
      broker: colA,
      cashEur: toNum(cell(holdingsRows, r, 6)),
      cellRange: `${escapeTab(tabNames.holdings)}!G${r}`,
    });
  }

  // Parse crypto wallet rows
  const crypto: CryptoRow[] = [];
  for (let r = 4; r <= Math.min(cryptoRows.length, 12); r++) {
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
      cellRange: `${escapeTab(tabNames.crypto)}!C${r}`,
    });
  }

  const btcPersonalQty = crypto
    .filter((c) => c.earmark.toLowerCase().includes('personal'))
    .reduce((acc, c) => acc + c.btc, 0);
  const btcLongTermQty = crypto
    .filter((c) => !c.earmark.toLowerCase().includes('personal'))
    .reduce((acc, c) => acc + c.btc, 0);

  // Parse mortgages
  const mortgages: MortgageRow[] = [];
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
      cellRange: `${escapeTab(tabNames.mortgages)}!C${r}`,
    });
  }

  // Parse pensions
  const pensions: PensionRow[] = [];
  for (let r = 4; r <= Math.min(pensionsRows.length, 8); r++) {
    const plan = toStr(cell(pensionsRows, r, 0));
    if (!plan || plan.toLowerCase().startsWith('total')) break;
    pensions.push({
      rowNumber: r,
      plan,
      asOf: toStr(cell(pensionsRows, r, 1)),
      valueEur: toNum(cell(pensionsRows, r, 2)),
      cellRange: `${escapeTab(tabNames.pensions)}!C${r}`,
    });
  }

  const btcPersonalEur = toNum(cell(dashRows, 8, 4));
  const btcLongTermEur = toNum(cell(dashRows, 17, 4));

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
