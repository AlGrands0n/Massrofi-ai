import type { Account, DebtPayment, SavingsContribution, Transaction, Transfer } from '../../types/finance';
import { toSafeNumber } from './money';

/** Every record that moves money into or out of an account. */
export interface AccountMovements {
  transactions: readonly Transaction[];
  transfers: readonly Transfer[];
  savingsContributions: readonly SavingsContribution[];
  debtPayments: readonly DebtPayment[];
}

/**
 * Current balance of one account, derived from its records so it can never drift:
 * initial + income - expenses + transfers in - transfers out
 * - savings deposits + savings withdrawals - debts paid + debts received.
 * Savings and debt payments are not expenses or income, so they never touch the
 * expense reports.
 */
export function computeAccountBalance(account: Account, m: AccountMovements): number {
  let total = BigInt(account.initialBalanceMinor);
  for (const t of m.transactions) {
    if (t.accountId !== account.id) continue;
    total += t.type === 'income' ? BigInt(t.amountMinor) : -BigInt(t.amountMinor);
  }
  for (const tr of m.transfers) {
    if (tr.fromAccountId === account.id) total -= BigInt(tr.fromAmountMinor);
    if (tr.toAccountId === account.id) total += BigInt(tr.toAmountMinor);
  }
  for (const c of m.savingsContributions) {
    if (c.accountId !== account.id) continue;
    total += c.kind === 'withdrawal' ? BigInt(c.amountMinor) : -BigInt(c.amountMinor);
  }
  for (const p of m.debtPayments) {
    if (p.accountId !== account.id) continue;
    total += p.flow === 'in' ? BigInt(p.amountMinor) : -BigInt(p.amountMinor);
  }
  return toSafeNumber(total);
}
