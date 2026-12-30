import type { Bill, BillPayment, DebtDirection } from '../../types/finance';
import { addDays } from '../../utils/date';
import { dueDatesBetween } from './bills';

/** Bill dues still unpaid this many days back are still listed as overdue. Older ones are not. */
export const OVERDUE_LOOKBACK_DAYS = 30;

export interface ReminderDebt {
  id: string;
  personName: string;
  direction: DebtDirection;
  dueDate: string | null;
  remainingMinor: number;
  currency: string;
}

export interface Reminder {
  /** Stable id for the item, used to avoid notifying about it twice. */
  key: string;
  kind: 'bill' | 'debt';
  title: string;
  /** Due date, YYYY-MM-DD. */
  date: string;
  amountMinor: number;
  currency: string;
  /** True when money is coming in (income bills, debts owed to me). */
  income: boolean;
  overdue: boolean;
}

export interface ReminderInput {
  today: string;
  /** How many days ahead to look for upcoming items. */
  days: number;
  bills: readonly Bill[];
  billPayments: readonly BillPayment[];
  debts: readonly ReminderDebt[];
}

/**
 * Unpaid bill dues and open debts that are overdue or fall due within `days` days, overdue first and
 * then by date. A bill due date counts as paid when a payment exists for it.
 */
export function upcomingReminders(input: ReminderInput): Reminder[] {
  const { today, days } = input;
  const from = addDays(today, -OVERDUE_LOOKBACK_DAYS);
  const to = addDays(today, days);
  const paid = new Set(input.billPayments.map((p) => `${p.billId}|${p.dueDate}`));
  const reminders: Reminder[] = [];

  for (const bill of input.bills) {
    if (bill.archived) continue;
    for (const date of dueDatesBetween(bill, from, to)) {
      if (paid.has(`${bill.id}|${date}`)) continue;
      reminders.push({
        key: `bill:${bill.id}:${date}`,
        kind: 'bill',
        title: bill.name,
        date,
        amountMinor: bill.amountMinor,
        currency: bill.currency,
        income: bill.kind === 'income',
        overdue: date < today,
      });
    }
  }

  for (const debt of input.debts) {
    if (debt.dueDate === null || debt.remainingMinor === 0 || debt.dueDate > to) continue;
    reminders.push({
      key: `debt:${debt.id}`,
      kind: 'debt',
      title: debt.personName,
      date: debt.dueDate,
      amountMinor: debt.remainingMinor,
      currency: debt.currency,
      income: debt.direction === 'owed_to_me',
      overdue: debt.dueDate < today,
    });
  }

  return reminders.sort(
    (a, b) => Number(b.overdue) - Number(a.overdue) || a.date.localeCompare(b.date) || a.title.localeCompare(b.title),
  );
}

/** Reminders not yet notified on `today`. `notifiedOn` maps a reminder key to the day it was sent. */
export function pendingNotifications(
  reminders: readonly Reminder[],
  notifiedOn: Readonly<Record<string, string>>,
  today: string,
): Reminder[] {
  return reminders.filter((r) => notifiedOn[r.key] !== today);
}
