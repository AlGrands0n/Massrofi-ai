import type { Transaction } from '../../types/finance';
import { addMonths, daysBetween } from '../../utils/date';
import { monthlyFlow, shiftMonth } from './charts';
import { monthKey } from './summary';

/** Number of complete months the average surplus is taken over. */
export const SURPLUS_MONTHS = 3;

const DAYS_PER_MONTH = 365.25 / 12;

/** Ceiling of value ÷ divisor for non-negative safe integers, computed exactly. */
function ceilDiv(value: number, divisor: number): number {
  return Number((BigInt(value) + BigInt(divisor) - 1n) / BigInt(divisor));
}

/**
 * Average net cash flow (income minus expenses) per month in one currency, over the last
 * `months` complete months before `today`. The current, partial month is left out. Transfers,
 * savings and debt payments are not counted, because they do not change the total the user earns
 * and spends. Truncated toward zero, in minor units.
 */
export function averageMonthlyNetMinor(
  transactions: readonly Transaction[],
  currency: string,
  today: string,
  months: number = SURPLUS_MONTHS,
): number {
  const endMonth = shiftMonth(monthKey(today), -1);
  const flow = monthlyFlow(transactions, currency, endMonth, months);
  const net = flow.reduce((sum, m) => sum + m.incomeMinor - m.expenseMinor, 0);
  return Number(BigInt(net) / BigInt(months));
}

export interface PurchaseInput {
  priceMinor: number;
  /** Money already available in the purchase's currency (sum of account balances). */
  availableMinor: number;
  /** Average monthly net cash flow; zero or negative means savings do not grow. */
  monthlySurplusMinor: number;
  today: string;
  /** Day the user wants the money ready by, or null for no deadline. */
  targetDate: string | null;
}

export interface PurchasePlan {
  remainingMinor: number;
  affordableNow: boolean;
  /** Whole months until the remainder is covered at the current pace; null when it never is. */
  monthsNeeded: number | null;
  /** Estimated day the remainder is covered; null when it never is. */
  reachDate: string | null;
  /** Monthly saving needed to have the remainder by the target date; null without a target. */
  requiredMonthlyMinor: number | null;
  /** Whether the current pace meets the target date; null without a target. */
  onTrack: boolean | null;
}

/**
 * Plans a purchase from the money available now and the current monthly surplus. Uses exact
 * integer arithmetic; the only approximation is converting days to months for the target date.
 */
export function planPurchase(input: PurchaseInput): PurchasePlan {
  const remainingMinor = Math.max(0, input.priceMinor - input.availableMinor);
  const affordableNow = remainingMinor === 0;

  let monthsNeeded: number | null = null;
  if (affordableNow) monthsNeeded = 0;
  else if (input.monthlySurplusMinor > 0) monthsNeeded = ceilDiv(remainingMinor, input.monthlySurplusMinor);
  const reachDate = monthsNeeded === null ? null : addMonths(input.today, monthsNeeded);

  let requiredMonthlyMinor: number | null = null;
  let onTrack: boolean | null = null;
  if (input.targetDate !== null) {
    const monthsLeft = Math.max(1, Math.ceil(daysBetween(input.today, input.targetDate) / DAYS_PER_MONTH));
    requiredMonthlyMinor = ceilDiv(remainingMinor, monthsLeft);
    const deadlinePassed = input.targetDate < input.today;
    onTrack = affordableNow || (!deadlinePassed && input.monthlySurplusMinor >= requiredMonthlyMinor);
  }

  return { remainingMinor, affordableNow, monthsNeeded, reachDate, requiredMonthlyMinor, onTrack };
}
