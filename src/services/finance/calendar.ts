import type { Bill, BillPayment, DebtDirection, Transaction } from '../../types/finance';
import { monthKey } from './summary';
import { dueDatesBetween, occurrenceState, type OccurrenceState } from './bills';
import { dayOfWeek, lastDayOfMonth } from '../../utils/date';

/** A debt as the calendar needs it. The caller works out what is still owed. */
export interface CalendarDebt {
  id: string;
  direction: DebtDirection;
  dueDate: string | null;
  remainingMinor: number;
  currency: string;
}

export type CalendarEvent =
  | {
      kind: 'bill';
      key: string;
      date: string;
      name: string;
      amountMinor: number;
      currency: string;
      income: boolean;
      state: OccurrenceState;
    }
  | {
      kind: 'debt';
      key: string;
      date: string;
      direction: DebtDirection;
      remainingMinor: number;
      currency: string;
    }
  | {
      kind: 'transaction';
      key: string;
      date: string;
      description: string;
      amountMinor: number;
      currency: string;
      income: boolean;
    };

export interface CalendarSources {
  bills: readonly Bill[];
  billPayments: readonly BillPayment[];
  debts: readonly CalendarDebt[];
  transactions: readonly Transaction[];
}

/** Rows of weeks for a month. Each cell is a YYYY-MM-DD date, or null for padding outside the month. */
export function monthGrid(month: string, weekStartsOn: number): (string | null)[][] {
  const first = `${month}-01`;
  const dayCount = Number(lastDayOfMonth(first).slice(8));
  const lead = (dayOfWeek(first) - weekStartsOn + 7) % 7;
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let day = 1; day <= dayCount; day++) {
    cells.push(`${month}-${String(day).padStart(2, '0')}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);

  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

const KIND_ORDER: Record<CalendarEvent['kind'], number> = { bill: 0, debt: 1, transaction: 2 };

/**
 * Everything that falls in `month` ('YYYY-MM'), grouped by date. Bill due dates come from their
 * schedules; a bill's paid dates are read from the payments. Transactions that were created by
 * paying a bill are left out, so each payment shows once. Settled debts and archived bills are
 * not shown.
 */
export function eventsByDay(sources: CalendarSources, month: string, today: string): Map<string, CalendarEvent[]> {
  const first = `${month}-01`;
  const last = lastDayOfMonth(first);
  const paid = new Set(sources.billPayments.map((p) => `${p.billId}|${p.dueDate}`));
  const billTransactionIds = new Set(sources.billPayments.map((p) => p.transactionId));
  const events: CalendarEvent[] = [];

  for (const bill of sources.bills) {
    if (bill.archived) continue;
    for (const date of dueDatesBetween(bill, first, last)) {
      events.push({
        kind: 'bill',
        key: `bill:${bill.id}:${date}`,
        date,
        name: bill.name,
        amountMinor: bill.amountMinor,
        currency: bill.currency,
        income: bill.kind === 'income',
        state: occurrenceState(date, paid.has(`${bill.id}|${date}`), today),
      });
    }
  }

  for (const debt of sources.debts) {
    if (debt.dueDate === null || debt.remainingMinor === 0 || monthKey(debt.dueDate) !== month) continue;
    events.push({
      kind: 'debt',
      key: `debt:${debt.id}`,
      date: debt.dueDate,
      direction: debt.direction,
      remainingMinor: debt.remainingMinor,
      currency: debt.currency,
    });
  }

  for (const t of sources.transactions) {
    if (monthKey(t.date) !== month || billTransactionIds.has(t.id)) continue;
    events.push({
      kind: 'transaction',
      key: `tx:${t.id}`,
      date: t.date,
      description: t.description,
      amountMinor: t.amountMinor,
      currency: t.currency,
      income: t.type === 'income',
    });
  }

  const byDay = new Map<string, CalendarEvent[]>();
  for (const event of events) {
    const list = byDay.get(event.date);
    if (list) list.push(event);
    else byDay.set(event.date, [event]);
  }
  for (const list of byDay.values()) {
    list.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.key.localeCompare(b.key));
  }
  return byDay;
}
