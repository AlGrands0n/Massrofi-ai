import type { Bill, BillPayment, Transaction } from '../../types/finance';
import { addDays, daysBetween } from '../../utils/date';
import { dueDatesBetween } from './bills';

/** Days of past spending the daily average is based on. */
export const SPEND_LOOKBACK_DAYS = 30;

export interface UnpaidBillTotals {
  /** Income bills whose dues in the window are not yet recorded as received. */
  incomeMinor: number;
  /** Expense bills whose dues in the window are not yet recorded as paid. */
  expenseMinor: number;
}

/** Unpaid bill dues in one currency between two dates, inclusive. Overdue unpaid dues still count. */
export function unpaidBillTotals(
  bills: readonly Bill[],
  billPayments: readonly BillPayment[],
  currency: string,
  from: string,
  to: string,
): UnpaidBillTotals {
  const paid = new Set(billPayments.map((p) => `${p.billId}|${p.dueDate}`));
  let incomeMinor = 0;
  let expenseMinor = 0;
  for (const bill of bills) {
    if (bill.archived || bill.currency !== currency) continue;
    for (const date of dueDatesBetween(bill, from, to)) {
      if (paid.has(`${bill.id}|${date}`)) continue;
      if (bill.kind === 'income') incomeMinor += bill.amountMinor;
      else expenseMinor += bill.amountMinor;
    }
  }
  return { incomeMinor, expenseMinor };
}

/**
 * Average spending per day over the last SPEND_LOOKBACK_DAYS days, leaving out expenses created by
 * paying bills (those are already counted as unpaid dues). Rounded to the nearest minor unit.
 */
export function dailyVariableSpend(
  transactions: readonly Transaction[],
  currency: string,
  today: string,
  billTransactionIds: ReadonlySet<string>,
): number {
  const from = addDays(today, -SPEND_LOOKBACK_DAYS);
  const to = addDays(today, -1);
  let total = 0;
  for (const t of transactions) {
    if (t.type !== 'expense' || t.currency !== currency || billTransactionIds.has(t.id)) continue;
    if (t.date < from || t.date > to) continue;
    total += t.amountMinor;
  }
  return Math.round(total / SPEND_LOOKBACK_DAYS);
}

export interface MonthForecastInput {
  today: string;
  monthEnd: string;
  balanceMinor: number;
  upcomingIncomeMinor: number;
  upcomingBillsMinor: number;
  dailySpendMinor: number;
}

export interface MonthForecast {
  /** Full days after today up to and including the month's last day. */
  remainingDays: number;
  balanceMinor: number;
  incomeMinor: number;
  billsMinor: number;
  spendMinor: number;
  endBalanceMinor: number;
}

/**
 * Projected balance on the last day of the month: today's balance, plus income still due, minus bills
 * still due and the average daily spending for the days left. An estimate, not a promise.
 */
export function forecastMonthEnd(input: MonthForecastInput): MonthForecast {
  const remainingDays = Math.max(0, daysBetween(input.today, input.monthEnd));
  const spendMinor = input.dailySpendMinor * remainingDays;
  const endBalanceMinor =
    input.balanceMinor + input.upcomingIncomeMinor - input.upcomingBillsMinor - spendMinor;
  return {
    remainingDays,
    balanceMinor: input.balanceMinor,
    incomeMinor: input.upcomingIncomeMinor,
    billsMinor: input.upcomingBillsMinor,
    spendMinor,
    endBalanceMinor,
  };
}
