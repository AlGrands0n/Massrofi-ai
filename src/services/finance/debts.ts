import type { Debt, DebtPayment } from '../../types/finance';
import { toSafeNumber } from './money';

export type DebtStatus = 'open' | 'overdue' | 'settled';

export interface DebtSummary {
  paidMinor: number;
  remainingMinor: number;
  status: DebtStatus;
}

/**
 * Paid and remaining amounts for one debt. A debt is settled once nothing remains,
 * overdue when it still has a balance after its due date, and open otherwise.
 * Payments are summed, never replaced, so history is always kept.
 */
export function debtSummary(
  debt: Pick<Debt, 'amountMinor' | 'dueDate'>,
  payments: readonly Pick<DebtPayment, 'amountMinor'>[],
  today: string,
): DebtSummary {
  let paid = 0n;
  for (const p of payments) paid += BigInt(p.amountMinor);
  const paidMinor = toSafeNumber(paid);
  const remainingMinor = Math.max(0, debt.amountMinor - paidMinor);
  let status: DebtStatus = 'open';
  if (remainingMinor === 0) status = 'settled';
  else if (debt.dueDate !== null && debt.dueDate < today) status = 'overdue';
  return { paidMinor, remainingMinor, status };
}
