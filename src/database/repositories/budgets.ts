import { db } from '../db';
import type { Budget, BudgetPeriodKind } from '../../types/finance';
import { DomainError } from '../../services/errors';
import { getCurrency } from '../../services/finance/money';
import { isIsoDate } from '../../utils/date';
import { newId } from '../../utils/id';

export const DEFAULT_THRESHOLDS: readonly number[] = [50, 75, 90, 100];

export interface NewBudgetInput {
  name: string;
  amountMinor: number;
  currency: string;
  periodKind: BudgetPeriodKind;
  startDate: string;
  /** Required for custom periods; ignored otherwise. */
  endDate?: string | null;
  /** null or omitted means all expenses. */
  categoryId?: string | null;
  rolloverEnabled?: boolean;
  thresholds?: readonly number[];
}

export interface BudgetPatch {
  name?: string;
  amountMinor?: number;
  startDate?: string;
  endDate?: string | null;
  categoryId?: string | null;
  rolloverEnabled?: boolean;
  thresholds?: readonly number[];
  archived?: boolean;
}

interface BudgetFields {
  name: string;
  amountMinor: number;
  currency: string;
  periodKind: BudgetPeriodKind;
  startDate: string;
  endDate: string | null;
  categoryId: string | null;
  rolloverEnabled: boolean;
  thresholds: number[];
}

function normalizeThresholds(values: readonly number[]): number[] {
  if (values.length === 0 || values.some((v) => !Number.isInteger(v) || v < 1 || v > 200)) {
    throw new DomainError('THRESHOLD_INVALID');
  }
  return [...new Set(values)].sort((a, b) => a - b);
}

async function validateBudget(fields: BudgetFields): Promise<void> {
  if (!fields.name) throw new DomainError('NAME_REQUIRED');
  getCurrency(fields.currency);
  if (!Number.isSafeInteger(fields.amountMinor) || fields.amountMinor <= 0) throw new DomainError('AMOUNT_INVALID');
  if (!isIsoDate(fields.startDate)) throw new DomainError('DATE_INVALID');

  if (fields.periodKind === 'custom') {
    if (fields.endDate === null || !isIsoDate(fields.endDate) || fields.endDate < fields.startDate) {
      throw new DomainError('BUDGET_RANGE_INVALID');
    }
    if (fields.rolloverEnabled) throw new DomainError('ROLLOVER_NOT_FOR_CUSTOM');
  }

  if (fields.categoryId !== null) {
    const category = await db.categories.get(fields.categoryId);
    if (!category) throw new DomainError('CATEGORY_NOT_FOUND');
    if (category.kind !== 'expense') throw new DomainError('CATEGORY_TYPE_MISMATCH');
    if (category.archived) throw new DomainError('CATEGORY_ARCHIVED');
  }
}

export async function createBudget(input: NewBudgetInput): Promise<Budget> {
  return db.transaction('rw', db.budgets, db.categories, async () => {
    const fields: BudgetFields = {
      name: input.name.trim(),
      amountMinor: input.amountMinor,
      currency: input.currency,
      periodKind: input.periodKind,
      startDate: input.startDate,
      endDate: input.periodKind === 'custom' ? (input.endDate ?? null) : null,
      categoryId: input.categoryId ?? null,
      rolloverEnabled: input.rolloverEnabled ?? false,
      thresholds: normalizeThresholds(input.thresholds ?? DEFAULT_THRESHOLDS),
    };
    await validateBudget(fields);
    const now = new Date().toISOString();
    const budget: Budget = { id: newId(), ...fields, archived: false, createdAt: now, updatedAt: now };
    await db.budgets.add(budget);
    return budget;
  });
}

/** Currency and period type are fixed once created, because past periods depend on them. */
export async function updateBudget(id: string, patch: BudgetPatch): Promise<Budget> {
  return db.transaction('rw', db.budgets, db.categories, async () => {
    const existing = await db.budgets.get(id);
    if (!existing) throw new DomainError('BUDGET_NOT_FOUND');
    const fields: BudgetFields = {
      name: patch.name?.trim() ?? existing.name,
      amountMinor: patch.amountMinor ?? existing.amountMinor,
      currency: existing.currency,
      periodKind: existing.periodKind,
      startDate: patch.startDate ?? existing.startDate,
      endDate: patch.endDate !== undefined ? patch.endDate : existing.endDate,
      categoryId: patch.categoryId !== undefined ? patch.categoryId : existing.categoryId,
      rolloverEnabled: patch.rolloverEnabled ?? existing.rolloverEnabled,
      thresholds: patch.thresholds ? normalizeThresholds(patch.thresholds) : existing.thresholds,
    };
    await validateBudget(fields);
    const next: Budget = {
      ...existing,
      ...fields,
      archived: patch.archived ?? existing.archived,
      updatedAt: new Date().toISOString(),
    };
    await db.budgets.put(next);
    return next;
  });
}

export async function listBudgets(includeArchived = false): Promise<Budget[]> {
  const rows = await db.budgets.toArray();
  return rows
    .filter((b) => includeArchived || !b.archived)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

export async function deleteBudget(id: string): Promise<void> {
  const existing = await db.budgets.get(id);
  if (!existing) throw new DomainError('BUDGET_NOT_FOUND');
  await db.budgets.delete(id);
}
