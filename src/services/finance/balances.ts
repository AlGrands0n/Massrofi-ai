import type { Account, Transaction, Transfer } from '../../types/finance';
import { toSafeNumber } from './money';

/**
 * Current balance of one account, derived from its records so it can never drift:
 * initial + income - expenses + transfers in - transfers out. Transfers are not
 * income or expenses, so they only move money between accounts.
 */
export function computeAccountBalance(
  account: Account,
  transactions: readonly Transaction[],
  transfers: readonly Transfer[],
): number {
  let total = BigInt(account.initialBalanceMinor);
  for (const t of transactions) {
    if (t.accountId !== account.id) continue;
    total += t.type === 'income' ? BigInt(t.amountMinor) : -BigInt(t.amountMinor);
  }
  for (const tr of transfers) {
    if (tr.fromAccountId === account.id) total -= BigInt(tr.fromAmountMinor);
    if (tr.toAccountId === account.id) total += BigInt(tr.toAmountMinor);
  }
  return toSafeNumber(total);
}
