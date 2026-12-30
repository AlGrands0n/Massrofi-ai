import { db } from '../db';
import type { Purchase, PurchaseStatus } from '../../types/finance';
import { DomainError } from '../../services/errors';
import { getCurrency } from '../../services/finance/money';
import { isIsoDate } from '../../utils/date';
import { newId } from '../../utils/id';

export interface NewPurchaseInput {
  name: string;
  priceMinor: number;
  currency: string;
  targetDate?: string | null;
  notes?: string;
}

export async function createPurchase(input: NewPurchaseInput): Promise<Purchase> {
  const name = input.name.trim();
  if (!name) throw new DomainError('NAME_REQUIRED');
  if (!Number.isSafeInteger(input.priceMinor) || input.priceMinor <= 0) throw new DomainError('AMOUNT_INVALID');
  getCurrency(input.currency);
  const targetDate = input.targetDate ?? null;
  if (targetDate !== null && !isIsoDate(targetDate)) throw new DomainError('DATE_INVALID');

  const now = new Date().toISOString();
  const purchase: Purchase = {
    id: newId(),
    name,
    priceMinor: input.priceMinor,
    currency: input.currency,
    targetDate,
    notes: input.notes?.trim() ?? '',
    status: 'planned',
    createdAt: now,
    updatedAt: now,
  };
  await db.purchases.add(purchase);
  return purchase;
}

/** Newest first. */
export async function listPurchases(): Promise<Purchase[]> {
  const rows = await db.purchases.toArray();
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function setPurchaseStatus(id: string, status: PurchaseStatus): Promise<Purchase> {
  return db.transaction('rw', db.purchases, async () => {
    const existing = await db.purchases.get(id);
    if (!existing) throw new DomainError('PURCHASE_NOT_FOUND');
    const updated: Purchase = { ...existing, status, updatedAt: new Date().toISOString() };
    await db.purchases.put(updated);
    return updated;
  });
}

export async function deletePurchase(id: string): Promise<void> {
  const existing = await db.purchases.get(id);
  if (!existing) throw new DomainError('PURCHASE_NOT_FOUND');
  await db.purchases.delete(id);
}
