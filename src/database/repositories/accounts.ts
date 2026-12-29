import { db } from '../db';
import type { Account, AccountType } from '../../types/finance';
import { DomainError } from '../../services/errors';
import { getCurrency } from '../../services/finance/money';
import { computeAccountBalance } from '../../services/finance/balances';
import { newId } from '../../utils/id';

export interface NewAccountInput {
  name: string;
  type: AccountType;
  currency: string;
  initialBalanceMinor: number;
  color: string;
  icon: string;
  notes?: string;
}

export type AccountPatch = Partial<Pick<Account, 'name' | 'type' | 'initialBalanceMinor' | 'color' | 'icon' | 'notes'>>;

function validateBalance(value: number): void {
  if (!Number.isSafeInteger(value) || value < 0) throw new DomainError('AMOUNT_INVALID');
}

export async function createAccount(input: NewAccountInput): Promise<Account> {
  const name = input.name.trim();
  if (!name) throw new DomainError('NAME_REQUIRED');
  getCurrency(input.currency);
  validateBalance(input.initialBalanceMinor);
  const now = new Date().toISOString();
  const account: Account = {
    id: newId(),
    name,
    type: input.type,
    currency: input.currency,
    initialBalanceMinor: input.initialBalanceMinor,
    color: input.color,
    icon: input.icon,
    notes: input.notes?.trim() ?? '',
    archived: false,
    createdAt: now,
    updatedAt: now,
  };
  await db.accounts.add(account);
  return account;
}

export async function listAccounts(includeArchived = false): Promise<Account[]> {
  const rows = await db.accounts.toArray();
  return rows
    .filter((a) => includeArchived || !a.archived)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

export async function updateAccount(id: string, patch: AccountPatch): Promise<Account> {
  return db.transaction('rw', db.accounts, async () => {
    const existing = await db.accounts.get(id);
    if (!existing) throw new DomainError('ACCOUNT_NOT_FOUND');
    const next: Account = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    if (!next.name.trim()) throw new DomainError('NAME_REQUIRED');
    next.name = next.name.trim();
    validateBalance(next.initialBalanceMinor);
    await db.accounts.put(next);
    return next;
  });
}

export async function archiveAccount(id: string): Promise<void> {
  await db.transaction('rw', db.accounts, async () => {
    const existing = await db.accounts.get(id);
    if (!existing) throw new DomainError('ACCOUNT_NOT_FOUND');
    await db.accounts.update(id, { archived: true, updatedAt: new Date().toISOString() });
  });
}

/** Balances for every account (active and archived), read in one consistent snapshot. */
export async function getAccountBalances(): Promise<Map<string, number>> {
  return db.transaction(
    'r',
    [db.accounts, db.transactions, db.transfers, db.savingsContributions, db.debtPayments],
    async () => {
      const [accounts, transactions, transfers, savingsContributions, debtPayments] = await Promise.all([
        db.accounts.toArray(),
        db.transactions.toArray(),
        db.transfers.toArray(),
        db.savingsContributions.toArray(),
        db.debtPayments.toArray(),
      ]);
      const movements = { transactions, transfers, savingsContributions, debtPayments };
      return new Map(accounts.map((a) => [a.id, computeAccountBalance(a, movements)]));
    },
  );
}
