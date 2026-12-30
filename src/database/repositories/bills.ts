import { db } from '../db';
import type { Bill, BillFrequency, BillKind, BillPayment } from '../../types/finance';
import { DomainError } from '../../services/errors';
import { isScheduledDate } from '../../services/finance/bills';
import { isIsoDate } from '../../utils/date';
import { newId } from '../../utils/id';
import { createTransaction } from './transactions';

export interface NewBillInput {
  name: string;
  /** Defaults to expense. */
  kind?: BillKind;
  amountMinor: number;
  accountId: string;
  categoryId: string;
  frequency: BillFrequency;
  firstDueDate: string;
  endDate?: string | null;
}

export interface BillPatch {
  name?: string;
  kind?: BillKind;
  amountMinor?: number;
  accountId?: string;
  categoryId?: string;
  frequency?: BillFrequency;
  firstDueDate?: string;
  endDate?: string | null;
  archived?: boolean;
}

type BillFieldsInput = Omit<NewBillInput, 'endDate' | 'kind'> & { kind: BillKind; endDate: string | null };
type BillFields = Omit<Bill, 'id' | 'archived' | 'createdAt' | 'updatedAt'>;

const BILL_TABLES = () => [db.bills, db.billPayments, db.transactions, db.accounts, db.categories];

/** Record id for one paid due date: each due date can be paid at most once. */
export function billPaymentId(billId: string, dueDate: string): string {
  return `${billId}|${dueDate}`;
}

/**
 * Validates the combined fields. The currency is taken from the account, so they always agree.
 * The category must be of the same kind as the entry: an income cannot be filed as an expense.
 */
async function prepareFields(input: BillFieldsInput): Promise<BillFields> {
  const name = input.name.trim();
  if (!name) throw new DomainError('NAME_REQUIRED');
  if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0) throw new DomainError('AMOUNT_INVALID');
  if (!isIsoDate(input.firstDueDate)) throw new DomainError('DATE_INVALID');
  if (input.endDate !== null && (!isIsoDate(input.endDate) || input.endDate < input.firstDueDate)) {
    throw new DomainError('BILL_RANGE_INVALID');
  }
  const account = await db.accounts.get(input.accountId);
  if (!account) throw new DomainError('ACCOUNT_NOT_FOUND');
  if (account.archived) throw new DomainError('ACCOUNT_ARCHIVED');
  const category = await db.categories.get(input.categoryId);
  if (!category) throw new DomainError('CATEGORY_NOT_FOUND');
  if (category.kind !== input.kind) throw new DomainError('CATEGORY_TYPE_MISMATCH');
  if (category.archived) throw new DomainError('CATEGORY_ARCHIVED');
  return {
    name,
    kind: input.kind,
    amountMinor: input.amountMinor,
    currency: account.currency,
    accountId: input.accountId,
    categoryId: input.categoryId,
    frequency: input.frequency,
    firstDueDate: input.firstDueDate,
    endDate: input.endDate,
  };
}

export async function createBill(input: NewBillInput): Promise<Bill> {
  return db.transaction('rw', BILL_TABLES(), async () => {
    const fields = await prepareFields({ ...input, kind: input.kind ?? 'expense', endDate: input.endDate ?? null });
    const now = new Date().toISOString();
    const bill: Bill = { id: newId(), ...fields, archived: false, createdAt: now, updatedAt: now };
    await db.bills.add(bill);
    return bill;
  });
}

/**
 * Once a bill has payments, its kind, schedule and account are fixed: those payments were made
 * under them. Name, amount, category, end date and archive status can still change.
 */
export async function updateBill(id: string, patch: BillPatch): Promise<Bill> {
  return db.transaction('rw', BILL_TABLES(), async () => {
    const existing = await db.bills.get(id);
    if (!existing) throw new DomainError('BILL_NOT_FOUND');
    const fields = await prepareFields({
      name: patch.name ?? existing.name,
      kind: patch.kind ?? existing.kind,
      amountMinor: patch.amountMinor ?? existing.amountMinor,
      accountId: patch.accountId ?? existing.accountId,
      categoryId: patch.categoryId ?? existing.categoryId,
      frequency: patch.frequency ?? existing.frequency,
      firstDueDate: patch.firstDueDate ?? existing.firstDueDate,
      endDate: patch.endDate !== undefined ? patch.endDate : existing.endDate,
    });
    const scheduleChanged =
      fields.kind !== existing.kind ||
      fields.accountId !== existing.accountId ||
      fields.frequency !== existing.frequency ||
      fields.firstDueDate !== existing.firstDueDate;
    if (scheduleChanged && (await db.billPayments.where('billId').equals(id).count()) > 0) {
      throw new DomainError('BILL_HAS_PAYMENTS');
    }
    const updated: Bill = {
      ...existing,
      ...fields,
      archived: patch.archived ?? existing.archived,
      updatedAt: new Date().toISOString(),
    };
    await db.bills.put(updated);
    return updated;
  });
}

export async function listBills(includeArchived = false): Promise<Bill[]> {
  const rows = await db.bills.toArray();
  return rows
    .filter((b) => includeArchived || !b.archived)
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

export async function listBillPayments(): Promise<BillPayment[]> {
  return db.billPayments.toArray();
}

/** Deletes a bill that was never paid. A bill with payments can only be archived, keeping its history. */
export async function deleteBill(id: string): Promise<void> {
  await db.transaction('rw', BILL_TABLES(), async () => {
    const existing = await db.bills.get(id);
    if (!existing) throw new DomainError('BILL_NOT_FOUND');
    if ((await db.billPayments.where('billId').equals(id).count()) > 0) throw new DomainError('BILL_HAS_PAYMENTS');
    await db.bills.delete(id);
  });
}

/**
 * Pays or receives one due date: records a transaction on the bill's account (expense or income,
 * matching the bill's kind) and stores the payment, in one transaction, so a crash can never leave
 * a payment without its transaction or the reverse.
 */
export async function payOccurrence(billId: string, dueDate: string, paidOn: string): Promise<BillPayment> {
  return db.transaction('rw', BILL_TABLES(), async () => {
    const bill = await db.bills.get(billId);
    if (!bill) throw new DomainError('BILL_NOT_FOUND');
    if (bill.archived) throw new DomainError('BILL_ARCHIVED');
    if (!isIsoDate(paidOn)) throw new DomainError('DATE_INVALID');
    if (!isScheduledDate(bill, dueDate)) throw new DomainError('BILL_OCCURRENCE_INVALID');
    const id = billPaymentId(billId, dueDate);
    if (await db.billPayments.get(id)) throw new DomainError('BILL_ALREADY_PAID');

    const transaction = await createTransaction({
      type: bill.kind,
      amountMinor: bill.amountMinor,
      currency: bill.currency,
      accountId: bill.accountId,
      categoryId: bill.categoryId,
      description: bill.name,
      date: paidOn,
    });
    const payment: BillPayment = {
      id,
      billId,
      dueDate,
      paidOn,
      transactionId: transaction.id,
      createdAt: new Date().toISOString(),
    };
    await db.billPayments.add(payment);
    return payment;
  });
}

/** Undoes a payment or receipt and removes the transaction it created. */
export async function unpayOccurrence(billId: string, dueDate: string): Promise<void> {
  await db.transaction('rw', BILL_TABLES(), async () => {
    const payment = await db.billPayments.get(billPaymentId(billId, dueDate));
    if (!payment) throw new DomainError('BILL_NOT_PAID');
    await db.billPayments.delete(payment.id);
    await db.transactions.delete(payment.transactionId);
  });
}
