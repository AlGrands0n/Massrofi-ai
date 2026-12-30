import type { Challenge, ChallengeCheck, Transaction } from '../../types/finance';
import { addDays, daysBetween } from '../../utils/date';

export interface WeekPlan {
  week: number;
  amountMinor: number;
}

/** Amount due in each week of a savings challenge. No-spend challenges have no amounts. */
export function weekPlan(challenge: Pick<Challenge, 'kind' | 'stepMinor' | 'length'>): WeekPlan[] {
  if (challenge.kind === 'nospend') return [];
  return Array.from({ length: challenge.length }, (_, i) => ({
    week: i + 1,
    amountMinor: challenge.kind === 'ladder' ? (i + 1) * challenge.stepMinor : challenge.stepMinor,
  }));
}

/**
 * Sum of every week, computed exactly. A ladder of step s over N weeks totals s × N(N+1)/2;
 * a fixed challenge totals s × N. The result may exceed the safe-integer range for absurd inputs,
 * which the repository rejects before anything is stored.
 */
export function challengeTotalMinor(challenge: Pick<Challenge, 'kind' | 'stepMinor' | 'length'>): number {
  if (challenge.kind === 'nospend') return 0;
  const n = BigInt(challenge.length);
  const step = BigInt(challenge.stepMinor);
  return Number(challenge.kind === 'ladder' ? (step * n * (n + 1n)) / 2n : step * n);
}

/**
 * Which week the challenge is in today, counting from week 1. Zero before it starts, and capped at
 * the last week once it has ended.
 */
export function currentWeek(challenge: Pick<Challenge, 'startDate' | 'length'>, today: string): number {
  const elapsed = daysBetween(challenge.startDate, today);
  if (elapsed < 0) return 0;
  return Math.min(challenge.length, Math.floor(elapsed / 7) + 1);
}

export interface SavingsProgress {
  savedMinor: number;
  targetMinor: number;
  checkedWeeks: number;
  totalWeeks: number;
  completed: boolean;
}

/** Progress of a savings challenge: the amounts of the weeks the user has marked as saved. */
export function savingsProgress(
  challenge: Pick<Challenge, 'kind' | 'stepMinor' | 'length'>,
  checks: readonly Pick<ChallengeCheck, 'week'>[],
): SavingsProgress {
  const checked = new Set(checks.map((c) => c.week));
  let savedMinor = 0;
  let checkedWeeks = 0;
  for (const { week, amountMinor } of weekPlan(challenge)) {
    if (!checked.has(week)) continue;
    savedMinor += amountMinor;
    checkedWeeks += 1;
  }
  return {
    savedMinor,
    targetMinor: challengeTotalMinor(challenge),
    checkedWeeks,
    totalWeeks: challenge.length,
    completed: checkedWeeks === challenge.length,
  };
}

export interface NoSpendProgress {
  /** Days from the start up to today (or the last day of the window), inclusive. */
  elapsedDays: number;
  /** Elapsed days on which nothing was spent in the challenge currency. */
  noSpendDays: number;
  /** Days with at least one expense in the challenge currency. */
  spentDays: number;
  targetDays: number;
  endDate: string;
  /** True once the whole window has passed with no spending on any day. */
  completed: boolean;
}

/**
 * Progress of a no-spend challenge. A day counts as a no-spend day when no expense in the challenge
 * currency is dated on it. Only days that have already happened are counted.
 */
export function noSpendProgress(
  challenge: Pick<Challenge, 'startDate' | 'length' | 'currency'>,
  transactions: readonly Transaction[],
  today: string,
): NoSpendProgress {
  const endDate = addDays(challenge.startDate, challenge.length - 1);
  const lastDay = today < endDate ? today : endDate;
  const elapsedDays = Math.max(0, daysBetween(challenge.startDate, lastDay) + 1);

  const spentOn = new Set<string>();
  for (const t of transactions) {
    if (t.type !== 'expense' || t.currency !== challenge.currency) continue;
    if (t.date < challenge.startDate || t.date > lastDay) continue;
    spentOn.add(t.date);
  }

  const spentDays = spentOn.size;
  const noSpendDays = elapsedDays - spentDays;
  return {
    elapsedDays,
    noSpendDays,
    spentDays,
    targetDays: challenge.length,
    endDate,
    completed: elapsedDays === challenge.length && noSpendDays === challenge.length,
  };
}
