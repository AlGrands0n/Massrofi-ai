import { db } from '../db';
import { DomainError } from '../../services/errors';
import { computeAccountBalance } from '../../services/finance/balances';

/**
 * Current balance of one account, read inside a caller's Dexie transaction.
 * The caller must include the accounts, transactions, transfers, savingsContributions
 * and debtPayments tables in its scope. `excludeSavingsId` ignores one contribution,
 * which lets an edit check funds as if that record did not exist yet.
 */
export async function accountBalanceNow(accountId: string, excludeSavingsId: string | null = null): Promise<number> {
  const account = await db.accounts.get(accountId);
  if (!account) throw new DomainError('ACCOUNT_NOT_FOUND');
  const [transactions, transfers, savingsContributions, debtPayments] = await Promise.all([
    db.transactions.toArray(),
    db.transfers.toArray(),
    db.savingsContributions.toArray(),
    db.debtPayments.toArray(),
  ]);
  return computeAccountBalance(account, {
    transactions,
    transfers,
    savingsContributions: savingsContributions.filter((c) => c.id !== excludeSavingsId),
    debtPayments,
  });
}
