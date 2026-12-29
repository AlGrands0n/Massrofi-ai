import type { SavingsContribution, SavingsGoal } from '../../types/finance';
import { addDays, daysBetween } from '../../utils/date';
import { toSafeNumber } from './money';

export interface GoalProgress {
  savedMinor: number;
  remainingMinor: number;
  /** 0–100, two decimals. */
  percent: number;
  /** Amount to set aside each month to reach the target date; null when not applicable. */
  requiredMonthlyMinor: number | null;
  /** Projection based on the saving pace so far; null when there is no pace yet. */
  estimatedCompletion: string | null;
  complete: boolean;
}

/** Average month length as an exact fraction (365.25 / 12 = 487 / 16 days). */
const DAYS_PER_MONTH_NUM = 487n;
const DAYS_PER_MONTH_DEN = 16n;

function ceilDiv(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) throw new RangeError('denominator must be positive');
  return (numerator + denominator - 1n) / denominator;
}

/** Net saved amount: deposits minus withdrawals. */
export function savedMinorOf(contributions: readonly Pick<SavingsContribution, 'kind' | 'amountMinor'>[]): number {
  let total = 0n;
  for (const c of contributions) {
    total += c.kind === 'deposit' ? BigInt(c.amountMinor) : -BigInt(c.amountMinor);
  }
  return toSafeNumber(total);
}

export function goalProgress(
  goal: Pick<SavingsGoal, 'targetMinor' | 'targetDate' | 'status'>,
  contributions: readonly Pick<SavingsContribution, 'kind' | 'amountMinor' | 'date'>[],
  today: string,
): GoalProgress {
  const savedMinor = savedMinorOf(contributions);
  const remainingMinor = Math.max(0, goal.targetMinor - savedMinor);
  const complete = remainingMinor === 0;
  const positiveSaved = BigInt(Math.max(0, savedMinor));
  const basisPoints = (positiveSaved * 10000n) / BigInt(goal.targetMinor);
  const percent = Number(basisPoints > 10000n ? 10000n : basisPoints) / 100;

  let requiredMonthlyMinor: number | null = null;
  if (goal.targetDate && goal.status === 'active' && !complete) {
    const daysLeft = daysBetween(today, goal.targetDate);
    requiredMonthlyMinor =
      daysLeft <= 0
        ? remainingMinor
        : toSafeNumber(
            ceilDiv(BigInt(remainingMinor) * DAYS_PER_MONTH_NUM, BigInt(daysLeft) * DAYS_PER_MONTH_DEN),
          );
  }

  let estimatedCompletion: string | null = null;
  if (!complete && savedMinor > 0 && contributions.length > 0) {
    const firstDate = contributions.reduce((min, c) => (c.date < min ? c.date : min), contributions[0].date);
    // Use at least 30 days of history so one early deposit does not skew the pace.
    const elapsedDays = Math.max(30, daysBetween(firstDate, today));
    const daysNeeded = ceilDiv(BigInt(remainingMinor) * BigInt(elapsedDays), BigInt(savedMinor));
    estimatedCompletion = addDays(today, Number(daysNeeded));
  }

  return { savedMinor, remainingMinor, percent, requiredMonthlyMinor, estimatedCompletion, complete };
}
