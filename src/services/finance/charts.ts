import type { Transaction } from '../../types/finance';
import { monthKey } from './summary';

export interface MonthFlow {
  /** 'YYYY-MM' */
  month: string;
  incomeMinor: number;
  expenseMinor: number;
}

export interface CategoryShare {
  categoryId: string;
  amountMinor: number;
}

export interface ExpenseBreakdown {
  /** Largest categories first. */
  items: CategoryShare[];
  /** Everything beyond the top `limit` categories, folded into one amount. */
  otherMinor: number;
}

/** Moves a 'YYYY-MM' key by `delta` months (negative goes back in time). */
export function shiftMonth(month: string, delta: number): string {
  const year = Number(month.slice(0, 4));
  const index = Number(month.slice(5, 7)) - 1 + delta;
  const shiftedYear = year + Math.floor(index / 12);
  const shiftedMonth = ((index % 12) + 12) % 12;
  return `${shiftedYear}-${String(shiftedMonth + 1).padStart(2, '0')}`;
}

/**
 * Income and expenses per month for the `months` months ending with `endMonth`, oldest first.
 * Months without transactions are included with zero totals, so the chart has no gaps.
 */
export function monthlyFlow(
  transactions: readonly Transaction[],
  currency: string,
  endMonth: string,
  months: number,
): MonthFlow[] {
  const keys = Array.from({ length: months }, (_, i) => shiftMonth(endMonth, i - (months - 1)));
  const rows = new Map<string, MonthFlow>(
    keys.map((month) => [month, { month, incomeMinor: 0, expenseMinor: 0 }]),
  );
  for (const t of transactions) {
    if (t.currency !== currency) continue;
    const row = rows.get(monthKey(t.date));
    if (!row) continue;
    if (t.type === 'income') row.incomeMinor += t.amountMinor;
    else row.expenseMinor += t.amountMinor;
  }
  return keys.map((month) => rows.get(month) ?? { month, incomeMinor: 0, expenseMinor: 0 });
}

/**
 * Expense totals per category for one currency over the period selected by `inPeriod`.
 * Categories are sorted by amount (ties by id, so the order is stable); the smallest ones beyond
 * `limit` are summed into `otherMinor`.
 */
export function expenseBreakdown(
  transactions: readonly Transaction[],
  currency: string,
  inPeriod: (date: string) => boolean,
  limit: number,
): ExpenseBreakdown {
  const totals = new Map<string, number>();
  for (const t of transactions) {
    if (t.type !== 'expense' || t.currency !== currency || !inPeriod(t.date)) continue;
    totals.set(t.categoryId, (totals.get(t.categoryId) ?? 0) + t.amountMinor);
  }
  const sorted = [...totals.entries()]
    .map(([categoryId, amountMinor]) => ({ categoryId, amountMinor }))
    .sort((a, b) => b.amountMinor - a.amountMinor || a.categoryId.localeCompare(b.categoryId));
  const items = sorted.slice(0, limit);
  const otherMinor = sorted.slice(limit).reduce((sum, item) => sum + item.amountMinor, 0);
  return { items, otherMinor };
}
