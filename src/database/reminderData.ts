import { debtSummary } from '../services/finance/debts';
import type { ReminderInput } from '../services/finance/reminders';
import { listBillPayments, listBills } from './repositories/bills';
import { listDebtPayments, listDebts } from './repositories/debts';

export type ReminderSources = Pick<ReminderInput, 'bills' | 'billPayments' | 'debts'>;

/** Everything the reminder rules need, read from the local database. */
export async function loadReminderData(today: string): Promise<ReminderSources> {
  const [bills, billPayments, debts, debtPayments] = await Promise.all([
    listBills(),
    listBillPayments(),
    listDebts(),
    listDebtPayments(),
  ]);
  return {
    bills,
    billPayments,
    debts: debts.map((debt) => ({
      id: debt.id,
      personName: debt.personName,
      direction: debt.direction,
      dueDate: debt.dueDate,
      currency: debt.currency,
      remainingMinor: debtSummary(
        debt,
        debtPayments.filter((p) => p.debtId === debt.id),
        today,
      ).remainingMinor,
    })),
  };
}
