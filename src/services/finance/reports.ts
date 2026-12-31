import type { Transaction } from '../../types/finance';
import { lastDayOfMonth } from '../../utils/date';
import { shiftMonth } from './charts';

/** Inclusive calendar range, YYYY-MM-DD on both ends. */
export interface DateRange {
  from: string;
  to: string;
}

/** A calendar month ('YYYY-MM') or a whole calendar year. */
export type Period = { kind: 'month'; month: string } | { kind: 'year'; year: number };

export function periodRange(period: Period): DateRange {
  if (period.kind === 'year') return { from: `${period.year}-01-01`, to: `${period.year}-12-31` };
  const from = `${period.month}-01`;
  return { from, to: lastDayOfMonth(from) };
}

export function shiftPeriod(period: Period, delta: number): Period {
  if (period.kind === 'year') return { kind: 'year', year: period.year + delta };
  return { kind: 'month', month: shiftMonth(period.month, delta) };
}

/** The last month a period covers: the month itself, or December of the year. */
export function periodEndMonth(period: Period): string {
  return period.kind === 'year' ? `${period.year}-12` : period.month;
}

export function inRange(date: string, range: DateRange): boolean {
  return date >= range.from && date <= range.to;
}

/** Expense totals per category for one currency within a range. */
export function expenseByCategory(
  transactions: readonly Transaction[],
  currency: string,
  range: DateRange,
): Map<string, number> {
  const totals = new Map<string, number>();
  for (const t of transactions) {
    if (t.type !== 'expense' || t.currency !== currency || !inRange(t.date, range)) continue;
    totals.set(t.categoryId, (totals.get(t.categoryId) ?? 0) + t.amountMinor);
  }
  return totals;
}

export interface CategoryChange {
  categoryId: string;
  currentMinor: number;
  previousMinor: number;
  deltaMinor: number;
  /** Change relative to the previous period, rounded to a whole percent; null when there was no spending before. */
  percent: number | null;
}

/**
 * Categories whose spending changed between the previous range and the current one, largest change
 * first. Categories with no change are left out.
 */
export function categoryChanges(
  transactions: readonly Transaction[],
  currency: string,
  current: DateRange,
  previous: DateRange,
  limit: number,
): CategoryChange[] {
  const now = expenseByCategory(transactions, currency, current);
  const before = expenseByCategory(transactions, currency, previous);
  const ids = new Set([...now.keys(), ...before.keys()]);

  const changes: CategoryChange[] = [];
  for (const categoryId of ids) {
    const currentMinor = now.get(categoryId) ?? 0;
    const previousMinor = before.get(categoryId) ?? 0;
    const deltaMinor = currentMinor - previousMinor;
    if (deltaMinor === 0) continue;
    changes.push({
      categoryId,
      currentMinor,
      previousMinor,
      deltaMinor,
      percent: previousMinor === 0 ? null : Math.round((deltaMinor * 100) / previousMinor),
    });
  }

  changes.sort(
    (a, b) => Math.abs(b.deltaMinor) - Math.abs(a.deltaMinor) || a.categoryId.localeCompare(b.categoryId),
  );
  return changes.slice(0, limit);
}
