export function fmtEur(n: number): string {
  const sign = n < 0 ? '-' : '';
  return `${sign}€${Math.round(Math.abs(n)).toLocaleString('en-US')}`;
}

export function fmtEurSigned(n: number): string {
  const sign = n > 0 ? '+' : n < 0 ? '-' : '';
  return `${sign}€${Math.round(Math.abs(n)).toLocaleString('en-US')}`;
}

export function fmtCompactEur(n: number): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1e6) return `${sign}€${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}€${(abs / 1e3).toFixed(1)}k`;
  return `${sign}€${Math.round(abs)}`;
}

export function fmtUsd(n: number): string {
  return `$${Math.round(n).toLocaleString('en-US')}`;
}

export interface ComputedPhase {
  label: string;
  kidsCount: number;
  tuitionMonthlyEur: number;
  expensesMonthlyEur: number;
  rentOnlyGapEur: number;
  withLiquidDrawdownEur: number;
  monthsInPhase: number;
  remainingTuitionCashEur: number;
}

export interface ComputedMetrics {
  isModified: boolean;
  otherStocks: number;
  btcPersonal: number;
  btcLongTerm: number;
  btcAll: number;
  totalNearTermNeeds: number;
  totalAvailableLiquid: number;
  difVsWorks: number;
  worksEarmarkPct: number;
  postWorksLiquid: number;
  totalMortgages: number;
  uniFund: number;
  totalLongTermNeeds: number;
  totalLongTermAvailable: number;
  longTermSurplus: number;
  fundedPct: number;
  growthNeeded: number;
  breakevenBtcUsd: number | null;
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  debtRatio: number;
  equityRatio: number;
  totalLiquidAll: number;
  nwDelta: number;
  gapDelta: number;
  // FIRE monthly metrics (aligned with Dashboard Section 4)
  fireMonthlyIncomeBase: number;
  fireMonthlyLiquidDrawdown: number;
  fireMonthlyIncomeTotal: number;
  fireMonthlyExpensesEffective: number;
  fireRentOnlySurplus: number;
  fireMonthlySurplus: number;
  fireCoveragePct: number;
  fireRentOnlyCoveragePct: number;
  firePostMortgageSurplus: number;
  fireSteadyStateSurplus: number;
  fireSteadyStateCoveragePct: number;
  firePhases: ComputedPhase[];
}
