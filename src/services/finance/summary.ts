import type { Transaction } from '../../types/finance';
import { sumMinor } from './money';

export interface PeriodTotals {
  incomeMinor: number;
  expenseMinor: number;
  netMinor: number;
  /** (net / income) × 100, rounded to 2 decimals; null when there is no income. */
  savingsRatePercent: number | null;
  count: number;
}

/** 'YYYY-MM' for a YYYY-MM-DD date. */
export function monthKey(date: string): string {
  return date.slice(0, 7);
}

/**
 * Income, expense and net totals for one currency over the period selected by `inPeriod`.
 * Only transactions in `currency` are counted, so mixed currencies are never added together.
 */
export function totalsForPeriod(
  transactions: readonly Transaction[],
  currency: string,
  inPeriod: (date: string) => boolean,
): PeriodTotals {
  const incomes: number[] = [];
  const expenses: number[] = [];
  for (const t of transactions) {
    if (t.currency !== currency || !inPeriod(t.date)) continue;
    if (t.type === 'income') incomes.push(t.amountMinor);
    else expenses.push(t.amountMinor);
  }
  const incomeMinor = sumMinor(incomes);
  const expenseMinor = sumMinor(expenses);
  const netMinor = incomeMinor - expenseMinor;
  const savingsRatePercent =
    incomeMinor > 0 ? Number((BigInt(netMinor) * 10000n) / BigInt(incomeMinor)) / 100 : null;
  return {
    incomeMinor,
    expenseMinor,
    netMinor,
    savingsRatePercent,
    count: incomes.length + expenses.length,
  };
}
