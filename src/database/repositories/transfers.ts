import { db } from '../db';
import type { Transfer } from '../../types/finance';
import { DomainError } from '../../services/errors';
import { convertMinor, getCurrency } from '../../services/finance/money';
import { isIsoDate } from '../../utils/date';
import { newId } from '../../utils/id';

export interface NewTransferInput {
  fromAccountId: string;
  toAccountId: string;
  fromAmountMinor: number;
  date: string;
  /** Required when the two accounts use different currencies: units of target per 1 source. */
  rate?: string;
  notes?: string;
}

/**
 * Moves money between two accounts as one record. It is neither income nor expense.
 * Cross-currency transfers keep the rate used, so later rate edits never change them.
 */
export async function createTransfer(input: NewTransferInput): Promise<Transfer> {
  return db.transaction('rw', db.accounts, db.transfers, async () => {
    if (input.fromAccountId === input.toAccountId) throw new DomainError('SAME_ACCOUNT');
    if (!Number.isSafeInteger(input.fromAmountMinor) || input.fromAmountMinor <= 0) {
      throw new DomainError('AMOUNT_INVALID');
    }
    if (!isIsoDate(input.date)) throw new DomainError('DATE_INVALID');

    const from = await db.accounts.get(input.fromAccountId);
    const to = await db.accounts.get(input.toAccountId);
    if (!from || !to) throw new DomainError('ACCOUNT_NOT_FOUND');
    if (from.archived || to.archived) throw new DomainError('ACCOUNT_ARCHIVED');

    let toAmountMinor = input.fromAmountMinor;
    let rate: string | null = null;
    if (from.currency !== to.currency) {
      const entered = input.rate?.trim();
      if (!entered) throw new DomainError('RATE_REQUIRED');
      rate = entered;
      toAmountMinor = convertMinor(input.fromAmountMinor, getCurrency(from.currency), getCurrency(to.currency), rate);
      if (toAmountMinor <= 0) throw new DomainError('AMOUNT_TOO_SMALL');
    }

    const now = new Date().toISOString();
    const transfer: Transfer = {
      id: newId(),
      fromAccountId: from.id,
      toAccountId: to.id,
      fromAmountMinor: input.fromAmountMinor,
      fromCurrency: from.currency,
      toAmountMinor,
      toCurrency: to.currency,
      rate,
      date: input.date,
      notes: input.notes?.trim() ?? '',
      createdAt: now,
      updatedAt: now,
    };
    await db.transfers.add(transfer);
    return transfer;
  });
}

/** Newest first. */
export async function listTransfers(): Promise<Transfer[]> {
  const rows = await db.transfers.toArray();
  return rows.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}

export async function deleteTransfer(id: string): Promise<void> {
  const existing = await db.transfers.get(id);
  if (!existing) throw new DomainError('TRANSFER_NOT_FOUND');
  await db.transfers.delete(id);
}
