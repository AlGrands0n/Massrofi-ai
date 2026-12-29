import { db } from '../db';
import type { Account, Category, Transaction, TransactionType } from '../../types/finance';
import { DomainError } from '../../services/errors';
import { getCurrency } from '../../services/finance/money';
import { isIsoDate } from '../../utils/date';
import { newId } from '../../utils/id';

export interface NewTransactionInput {
  type: TransactionType;
  amountMinor: number;
  currency: string;
  accountId: string;
  categoryId: string;
  description: string;
  date: string;
  paymentMethod?: string;
  notes?: string;
  tags?: string[];
}

type TransactionFields = Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>;

function normalizeTags(tags: readonly string[]): string[] {
  return [...new Set(tags.map((t) => t.trim()).filter(Boolean))];
}

function validateFields(fields: TransactionFields, account: Account, category: Category): void {
  if (!Number.isSafeInteger(fields.amountMinor) || fields.amountMinor <= 0) throw new DomainError('AMOUNT_INVALID');
  getCurrency(fields.currency);
  if (fields.currency !== account.currency) throw new DomainError('CURRENCY_MISMATCH');
  if (!isIsoDate(fields.date)) throw new DomainError('DATE_INVALID');
  if (!fields.description) throw new DomainError('DESCRIPTION_REQUIRED');
  if (category.kind !== fields.type) throw new DomainError('CATEGORY_TYPE_MISMATCH');
  if (category.archived) throw new DomainError('CATEGORY_ARCHIVED');
}

/** Resolves referenced records, normalizes text, and validates the combined fields. */
async function prepare(input: NewTransactionInput): Promise<TransactionFields> {
  const account = await db.accounts.get(input.accountId);
  if (!account) throw new DomainError('ACCOUNT_NOT_FOUND');
  if (account.archived) throw new DomainError('ACCOUNT_ARCHIVED');
  const category = await db.categories.get(input.categoryId);
  if (!category) throw new DomainError('CATEGORY_NOT_FOUND');
  const fields: TransactionFields = {
    type: input.type,
    amountMinor: input.amountMinor,
    currency: input.currency,
    accountId: input.accountId,
    categoryId: input.categoryId,
    description: input.description.trim(),
    date: input.date,
    paymentMethod: input.paymentMethod?.trim() ?? '',
    notes: input.notes?.trim() ?? '',
    tags: normalizeTags(input.tags ?? []),
  };
  validateFields(fields, account, category);
  return fields;
}

export async function createTransaction(input: NewTransactionInput): Promise<Transaction> {
  return db.transaction('rw', db.accounts, db.categories, db.transactions, async () => {
    const fields = await prepare(input);
    const now = new Date().toISOString();
    const transaction: Transaction = { id: newId(), ...fields, createdAt: now, updatedAt: now };
    await db.transactions.add(transaction);
    return transaction;
  });
}

export async function updateTransaction(id: string, patch: Partial<NewTransactionInput>): Promise<Transaction> {
  return db.transaction('rw', db.accounts, db.categories, db.transactions, async () => {
    const existing = await db.transactions.get(id);
    if (!existing) throw new DomainError('TRANSACTION_NOT_FOUND');
    const merged: NewTransactionInput = {
      type: existing.type,
      amountMinor: existing.amountMinor,
      currency: existing.currency,
      accountId: existing.accountId,
      categoryId: existing.categoryId,
      description: existing.description,
      date: existing.date,
      paymentMethod: existing.paymentMethod,
      notes: existing.notes,
      tags: existing.tags,
      ...patch,
    };
    const fields = await prepare(merged);
    const next: Transaction = { ...existing, ...fields, updatedAt: new Date().toISOString() };
    await db.transactions.put(next);
    return next;
  });
}

export async function deleteTransaction(id: string): Promise<void> {
  await db.transaction('rw', db.transactions, db.billPayments, async () => {
    const existing = await db.transactions.get(id);
    if (!existing) throw new DomainError('TRANSACTION_NOT_FOUND');
    // A bill payment owns its transaction; it must be undone from the bill, not deleted here.
    const paidBy = await db.billPayments.where('transactionId').equals(id).count();
    if (paidBy > 0) throw new DomainError('TRANSACTION_LINKED_TO_BILL');
    await db.transactions.delete(id);
  });
}

/** Newest first. */
export async function listTransactions(): Promise<Transaction[]> {
  const rows = await db.transactions.toArray();
  return rows.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}
