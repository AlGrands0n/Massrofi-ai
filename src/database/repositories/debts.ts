import { db } from '../db';
import type { Debt, DebtDirection, DebtPayment } from '../../types/finance';
import { DomainError } from '../../services/errors';
import { getCurrency } from '../../services/finance/money';
import { debtSummary } from '../../services/finance/debts';
import { isIsoDate } from '../../utils/date';
import { newId } from '../../utils/id';
import { accountBalanceNow } from './balance';

export interface NewDebtInput {
  direction: DebtDirection;
  personName: string;
  amountMinor: number;
  currency: string;
  originalDate: string;
  dueDate?: string | null;
  description?: string;
  notes?: string;
}

export interface DebtPatch {
  personName?: string;
  amountMinor?: number;
  originalDate?: string;
  dueDate?: string | null;
  description?: string;
  notes?: string;
}

export interface NewDebtPaymentInput {
  debtId: string;
  amountMinor: number;
  date: string;
  accountId?: string | null;
  notes?: string;
}

const DEBT_TABLES = () => [db.debts, db.debtPayments];
const PAYMENT_TABLES = () => [
  db.debts,
  db.debtPayments,
  db.accounts,
  db.transactions,
  db.transfers,
  db.savingsContributions,
];

function validateDebtFields(fields: { personName: string; amountMinor: number; originalDate: string; dueDate: string | null }) {
  if (!fields.personName.trim()) throw new DomainError('PERSON_REQUIRED');
  if (!Number.isSafeInteger(fields.amountMinor) || fields.amountMinor <= 0) throw new DomainError('AMOUNT_INVALID');
  if (!isIsoDate(fields.originalDate)) throw new DomainError('DATE_INVALID');
  if (fields.dueDate !== null) {
    if (!isIsoDate(fields.dueDate)) throw new DomainError('DATE_INVALID');
    if (fields.dueDate < fields.originalDate) throw new DomainError('DUE_BEFORE_ORIGINAL');
  }
}

export async function createDebt(input: NewDebtInput): Promise<Debt> {
  const fields = {
    personName: input.personName.trim(),
    amountMinor: input.amountMinor,
    originalDate: input.originalDate,
    dueDate: input.dueDate ?? null,
  };
  validateDebtFields(fields);
  getCurrency(input.currency);
  const now = new Date().toISOString();
  const debt: Debt = {
    id: newId(),
    direction: input.direction,
    personName: fields.personName,
    amountMinor: fields.amountMinor,
    currency: input.currency,
    originalDate: fields.originalDate,
    dueDate: fields.dueDate,
    description: input.description?.trim() ?? '',
    notes: input.notes?.trim() ?? '',
    createdAt: now,
    updatedAt: now,
  };
  await db.debts.add(debt);
  return debt;
}

export async function listDebts(): Promise<Debt[]> {
  const rows = await db.debts.toArray();
  return rows.sort((a, b) => a.originalDate.localeCompare(b.originalDate) || a.id.localeCompare(b.id));
}

export async function listDebtPayments(debtId?: string): Promise<DebtPayment[]> {
  const rows = debtId ? await db.debtPayments.where('debtId').equals(debtId).toArray() : await db.debtPayments.toArray();
  return rows.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}

/** Direction and currency are fixed once a debt exists; the rest can be corrected. */
export async function updateDebt(id: string, patch: DebtPatch): Promise<Debt> {
  return db.transaction('rw', DEBT_TABLES(), async () => {
    const existing = await db.debts.get(id);
    if (!existing) throw new DomainError('DEBT_NOT_FOUND');
    const next: Debt = {
      ...existing,
      personName: patch.personName?.trim() ?? existing.personName,
      amountMinor: patch.amountMinor ?? existing.amountMinor,
      originalDate: patch.originalDate ?? existing.originalDate,
      dueDate: patch.dueDate !== undefined ? patch.dueDate : existing.dueDate,
      description: patch.description?.trim() ?? existing.description,
      notes: patch.notes?.trim() ?? existing.notes,
      updatedAt: new Date().toISOString(),
    };
    validateDebtFields(next);
    const payments = await db.debtPayments.where('debtId').equals(id).toArray();
    const paid = debtSummary({ amountMinor: 0, dueDate: null }, payments, '1970-01-01').paidMinor;
    if (next.amountMinor < paid) throw new DomainError('AMOUNT_BELOW_PAID');
    await db.debts.put(next);
    return next;
  });
}

export async function deleteDebt(id: string): Promise<void> {
  await db.transaction('rw', DEBT_TABLES(), async () => {
    const existing = await db.debts.get(id);
    if (!existing) throw new DomainError('DEBT_NOT_FOUND');
    const used = await db.debtPayments.where('debtId').equals(id).count();
    if (used > 0) throw new DomainError('DEBT_HAS_PAYMENTS');
    await db.debts.delete(id);
  });
}

/**
 * Records a payment. Paying a debt you owe takes money out of the chosen account; a
 * payment you receive puts money in. Payments cannot exceed the remaining balance, and
 * money paid out must be covered by the account.
 */
export async function addDebtPayment(input: NewDebtPaymentInput): Promise<DebtPayment> {
  return db.transaction('rw', PAYMENT_TABLES(), async () => {
    const debt = await db.debts.get(input.debtId);
    if (!debt) throw new DomainError('DEBT_NOT_FOUND');
    if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0) throw new DomainError('AMOUNT_INVALID');
    if (!isIsoDate(input.date)) throw new DomainError('DATE_INVALID');

    const payments = await db.debtPayments.where('debtId').equals(debt.id).toArray();
    const { remainingMinor } = debtSummary(debt, payments, input.date);
    if (input.amountMinor > remainingMinor) throw new DomainError('PAYMENT_EXCEEDS_REMAINING');

    const flow = debt.direction === 'owed_by_me' ? 'out' : 'in';
    const accountId = input.accountId ?? null;
    if (accountId !== null) {
      const account = await db.accounts.get(accountId);
      if (!account) throw new DomainError('ACCOUNT_NOT_FOUND');
      if (account.archived) throw new DomainError('ACCOUNT_ARCHIVED');
      if (account.currency !== debt.currency) throw new DomainError('CURRENCY_MISMATCH');
      if (flow === 'out' && (await accountBalanceNow(accountId)) < input.amountMinor) {
        throw new DomainError('INSUFFICIENT_FUNDS');
      }
    }

    const now = new Date().toISOString();
    const payment: DebtPayment = {
      id: newId(),
      debtId: debt.id,
      amountMinor: input.amountMinor,
      currency: debt.currency,
      flow,
      accountId,
      date: input.date,
      notes: input.notes?.trim() ?? '',
      createdAt: now,
      updatedAt: now,
    };
    await db.debtPayments.add(payment);
    return payment;
  });
}

export async function deleteDebtPayment(id: string): Promise<void> {
  await db.transaction('rw', PAYMENT_TABLES(), async () => {
    const existing = await db.debtPayments.get(id);
    if (!existing) throw new DomainError('PAYMENT_NOT_FOUND');
    // Removing money received takes it back out of the account, so the balance must still cover it.
    if (existing.flow === 'in' && existing.accountId !== null) {
      const current = await accountBalanceNow(existing.accountId);
      if (current - existing.amountMinor < 0) throw new DomainError('INSUFFICIENT_FUNDS');
    }
    await db.debtPayments.delete(id);
  });
}
