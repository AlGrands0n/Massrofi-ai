import type { Bill, BillFrequency } from '../../types/finance';
import { addDays, clampedDate } from '../../utils/date';

export type BillSchedule = Pick<Bill, 'frequency' | 'firstDueDate' | 'endDate'>;

/** Guards against a runaway loop on a corrupt schedule (about 100 years of weekly dues). */
const MAX_STEPS = 6000;

/** The bills screen shows dues from this many days back (still open) to this many ahead. */
export const BILL_WINDOW_BACK_DAYS = 60;
export const BILL_WINDOW_AHEAD_DAYS = 31;

/** Due date number `step` of a schedule. Monthly and yearly dues always use the first due date's day. */
function occurrenceAt(frequency: BillFrequency, firstDueDate: string, step: number): string {
  const [year, month, day] = firstDueDate.split('-').map(Number);
  if (frequency === 'weekly') return addDays(firstDueDate, 7 * step);
  if (frequency === 'monthly') {
    const total = month - 1 + step;
    return clampedDate(year + Math.floor(total / 12), (total % 12) + 1, day);
  }
  return clampedDate(year + step, month, day);
}

/**
 * Due dates of a bill inside [from, to], ascending. Nothing is stored: the schedule alone defines
 * every date, so the same bill always produces the same dates, however often the app restarts.
 */
export function dueDatesBetween(bill: BillSchedule, from: string, to: string): string[] {
  const last = bill.endDate !== null && bill.endDate < to ? bill.endDate : to;
  const dates: string[] = [];
  if (last < from) return dates;
  for (let step = 0; step < MAX_STEPS; step++) {
    const date = occurrenceAt(bill.frequency, bill.firstDueDate, step);
    if (date > last) break;
    if (date >= from) dates.push(date);
  }
  return dates;
}

/** True when `date` is one of the bill's due dates. */
export function isScheduledDate(bill: BillSchedule, date: string): boolean {
  return dueDatesBetween(bill, date, date).length === 1;
}

/** The first due date on or after `today`, or null when the schedule has ended. */
export function nextDueDate(bill: BillSchedule, today: string): string | null {
  // Ten years ahead covers any schedule the app can display; the loop is bounded anyway.
  const [next] = dueDatesBetween(bill, today, addDays(today, 3660));
  return next ?? null;
}

export type OccurrenceState = 'paid' | 'overdue' | 'due' | 'scheduled';

/** Paid wins; otherwise a due date before today is overdue, today is due, and later is scheduled. */
export function occurrenceState(dueDate: string, paid: boolean, today: string): OccurrenceState {
  if (paid) return 'paid';
  if (dueDate < today) return 'overdue';
  return dueDate === today ? 'due' : 'scheduled';
}

/** Date range shown on the bills screen. */
export function billWindow(today: string): { from: string; to: string } {
  return { from: addDays(today, -BILL_WINDOW_BACK_DAYS), to: addDays(today, BILL_WINDOW_AHEAD_DAYS) };
}
