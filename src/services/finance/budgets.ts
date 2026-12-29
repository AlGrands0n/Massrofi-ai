import type { Budget, Transaction } from '../../types/finance';
import { addDays, daysBetween, dayOfWeek, lastDayOfMonth } from '../../utils/date';
import { toSafeNumber } from './money';

export interface Period {
  start: string;
  end: string;
}

/** Hard cap so a corrupt start date can never freeze the app while rolling over. */
const MAX_ROLLOVER_PERIODS = 2000;

type PeriodSpec = Pick<Budget, 'periodKind' | 'startDate' | 'endDate'>;

/**
 * The period that contains `date`. Monthly periods are calendar months, weekly periods start
 * on `weekStartsOn` (0 = Sunday … 6 = Saturday), and a custom budget is one fixed range.
 */
export function periodFor(budget: PeriodSpec, date: string, weekStartsOn: number): Period {
  if (budget.periodKind === 'custom') {
    return { start: budget.startDate, end: budget.endDate ?? budget.startDate };
  }
  if (budget.periodKind === 'monthly') {
    return { start: `${date.slice(0, 7)}-01`, end: lastDayOfMonth(date) };
  }
  const offset = (dayOfWeek(date) - weekStartsOn + 7) % 7;
  const start = addDays(date, -offset);
  return { start, end: addDays(start, 6) };
}

export function periodLength(period: Period): number {
  return daysBetween(period.start, period.end) + 1;
}

/** Expense total in the budget's currency and category that falls inside the period. */
export function spentInPeriod(
  transactions: readonly Transaction[],
  budget: Pick<Budget, 'currency' | 'categoryId'>,
  period: Period,
): number {
  let total = 0n;
  for (const t of transactions) {
    if (t.type !== 'expense' || t.currency !== budget.currency) continue;
    if (budget.categoryId !== null && t.categoryId !== budget.categoryId) continue;
    if (t.date < period.start || t.date > period.end) continue;
    total += BigInt(t.amountMinor);
  }
  return toSafeNumber(total);
}

export interface BudgetStatus {
  period: Period;
  /** The budget amount before any rollover. */
  baseMinor: number;
  /** Net amount carried in from earlier periods; negative when earlier periods overspent. */
  carryMinor: number;
  /** Effective limit for this period: base + carry, never below zero. */
  limitMinor: number;
  spentMinor: number;
  remainingMinor: number;
  /** spent / limit × 100, two decimals; null when the limit is zero. */
  usagePercent: number | null;
  exceeded: boolean;
  daysTotal: number;
  daysElapsed: number;
  daysRemaining: number;
  averageDailyMinor: number;
  /** Spending projected to the end of the period at the current daily pace. */
  expectedEndMinor: number;
  /** True when the current pace would exceed the limit before the period ends. */
  willExceed: boolean;
  /** Alert thresholds (percent) that spending has reached, ascending. */
  crossedThresholds: number[];
}

/** Integer division rounding half up, for non-negative values. */
function roundDivHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (numerator * 2n + denominator) / (denominator * 2n);
}

/**
 * Full status of a budget for the period containing `today`.
 * With rollover, every earlier period is replayed in order: each period's effective limit is
 * its base plus the carry, and the unused part (or overspend) becomes the next carry. Carries
 * are recomputed from transactions each time, so an amount can never be counted twice.
 */
export function budgetStatus(
  budget: Budget,
  transactions: readonly Transaction[],
  today: string,
  weekStartsOn: number,
): BudgetStatus {
  const current = periodFor(budget, today, weekStartsOn);
  const base = BigInt(budget.amountMinor);

  let carry = 0n;
  if (budget.rolloverEnabled && budget.periodKind !== 'custom') {
    let period = periodFor(budget, budget.startDate, weekStartsOn);
    for (let i = 0; period.start < current.start && i < MAX_ROLLOVER_PERIODS; i++) {
      const spent = BigInt(spentInPeriod(transactions, budget, period));
      carry = base + carry - spent;
      period = periodFor(budget, addDays(period.end, 1), weekStartsOn);
    }
  }

  const effective = base + carry;
  const limit = effective > 0n ? effective : 0n;
  const spent = BigInt(spentInPeriod(transactions, budget, current));
  const daysTotal = periodLength(current);
  const daysElapsed = Math.min(daysTotal, Math.max(0, daysBetween(current.start, today) + 1));
  const elapsed = BigInt(daysElapsed);
  const expected = elapsed > 0n ? roundDivHalfUp(spent * BigInt(daysTotal), elapsed) : 0n;
  const crossed = budget.thresholds
    .filter((th) => (limit === 0n ? spent > 0n : spent * 100n >= BigInt(th) * limit))
    .sort((a, b) => a - b);

  return {
    period: current,
    baseMinor: budget.amountMinor,
    carryMinor: toSafeNumber(carry),
    limitMinor: toSafeNumber(limit),
    spentMinor: toSafeNumber(spent),
    remainingMinor: toSafeNumber(limit - spent),
    usagePercent: limit === 0n ? null : Number((spent * 10000n) / limit) / 100,
    exceeded: spent > limit,
    daysTotal,
    daysElapsed,
    daysRemaining: daysTotal - daysElapsed,
    averageDailyMinor: elapsed > 0n ? toSafeNumber(spent / elapsed) : 0,
    expectedEndMinor: toSafeNumber(expected),
    willExceed: limit === 0n ? expected > 0n : expected > limit,
    crossedThresholds: crossed,
  };
}
