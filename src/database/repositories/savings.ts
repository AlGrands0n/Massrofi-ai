import { db } from '../db';
import type { ContributionKind, SavingsContribution, SavingsGoal, SavingsGoalStatus, SavingsPriority } from '../../types/finance';
import { DomainError } from '../../services/errors';
import { getCurrency } from '../../services/finance/money';
import { savedMinorOf } from '../../services/finance/savings';
import { isIsoDate } from '../../utils/date';
import { newId } from '../../utils/id';
import { accountBalanceNow } from './balance';

export interface NewSavingsGoalInput {
  name: string;
  targetMinor: number;
  currency: string;
  targetDate?: string | null;
  description?: string;
  priority?: SavingsPriority;
}

export interface SavingsGoalPatch {
  name?: string;
  targetMinor?: number;
  targetDate?: string | null;
  description?: string;
  priority?: SavingsPriority;
  status?: SavingsGoalStatus;
}

export interface SavingsContributionInput {
  goalId: string;
  kind: ContributionKind;
  amountMinor: number;
  accountId: string;
  date: string;
  notes?: string;
}

const GOAL_TABLES = () => [db.savingsGoals, db.savingsContributions];

function validateGoalFields(fields: { name: string; targetMinor: number; currency: string; targetDate: string | null }) {
  if (!fields.name.trim()) throw new DomainError('NAME_REQUIRED');
  getCurrency(fields.currency);
  if (!Number.isSafeInteger(fields.targetMinor) || fields.targetMinor <= 0) throw new DomainError('AMOUNT_INVALID');
  if (fields.targetDate !== null && !isIsoDate(fields.targetDate)) throw new DomainError('DATE_INVALID');
}

export async function createSavingsGoal(input: NewSavingsGoalInput): Promise<SavingsGoal> {
  const fields = {
    name: input.name.trim(),
    targetMinor: input.targetMinor,
    currency: input.currency,
    targetDate: input.targetDate ?? null,
  };
  validateGoalFields(fields);
  const now = new Date().toISOString();
  const goal: SavingsGoal = {
    id: newId(),
    ...fields,
    name: fields.name,
    description: input.description?.trim() ?? '',
    priority: input.priority ?? 'medium',
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };
  await db.savingsGoals.add(goal);
  return goal;
}

export async function listSavingsGoals(): Promise<SavingsGoal[]> {
  const rows = await db.savingsGoals.toArray();
  return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

/** Net saved amount for one goal, optionally ignoring one contribution (used when editing it). */
async function savedForGoal(goalId: string, excludeId: string | null): Promise<number> {
  const rows = await db.savingsContributions.where('goalId').equals(goalId).toArray();
  return savedMinorOf(rows.filter((r) => r.id !== excludeId));
}

export async function updateSavingsGoal(id: string, patch: SavingsGoalPatch): Promise<SavingsGoal> {
  return db.transaction('rw', GOAL_TABLES(), async () => {
    const existing = await db.savingsGoals.get(id);
    if (!existing) throw new DomainError('GOAL_NOT_FOUND');
    const next: SavingsGoal = {
      ...existing,
      name: patch.name?.trim() ?? existing.name,
      targetMinor: patch.targetMinor ?? existing.targetMinor,
      targetDate: patch.targetDate !== undefined ? patch.targetDate : existing.targetDate,
      description: patch.description?.trim() ?? existing.description,
      priority: patch.priority ?? existing.priority,
      status: patch.status ?? existing.status,
      updatedAt: new Date().toISOString(),
    };
    validateGoalFields(next);
    // A goal cannot be cancelled while money is still set aside in it.
    if (next.status === 'cancelled' && (await savedForGoal(id, null)) !== 0) {
      throw new DomainError('GOAL_HAS_SAVINGS');
    }
    await db.savingsGoals.put(next);
    return next;
  });
}

export async function deleteSavingsGoal(id: string): Promise<void> {
  await db.transaction('rw', GOAL_TABLES(), async () => {
    const existing = await db.savingsGoals.get(id);
    if (!existing) throw new DomainError('GOAL_NOT_FOUND');
    const used = await db.savingsContributions.where('goalId').equals(id).count();
    if (used > 0) throw new DomainError('GOAL_HAS_CONTRIBUTIONS');
    await db.savingsGoals.delete(id);
  });
}

export async function listContributions(goalId?: string): Promise<SavingsContribution[]> {
  const rows = goalId
    ? await db.savingsContributions.where('goalId').equals(goalId).toArray()
    : await db.savingsContributions.toArray();
  return rows.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}

/**
 * Checks a contribution against its goal and account. A deposit must be covered by the
 * account balance; a withdrawal cannot exceed what the goal holds. Both use the same
 * currency as the goal, so no silent conversion happens here.
 */
async function validateContribution(
  input: SavingsContributionInput,
  excludeId: string | null,
): Promise<{ goal: SavingsGoal }> {
  const goal = await db.savingsGoals.get(input.goalId);
  if (!goal) throw new DomainError('GOAL_NOT_FOUND');
  if (goal.status !== 'active') throw new DomainError('GOAL_NOT_ACTIVE');
  if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0) throw new DomainError('AMOUNT_INVALID');
  if (!isIsoDate(input.date)) throw new DomainError('DATE_INVALID');
  if (!input.accountId) throw new DomainError('ACCOUNT_REQUIRED');

  const account = await db.accounts.get(input.accountId);
  if (!account) throw new DomainError('ACCOUNT_NOT_FOUND');
  if (account.archived) throw new DomainError('ACCOUNT_ARCHIVED');
  if (account.currency !== goal.currency) throw new DomainError('CURRENCY_MISMATCH');

  if (input.kind === 'deposit') {
    const balance = await accountBalanceNow(input.accountId, excludeId);
    if (balance < input.amountMinor) throw new DomainError('INSUFFICIENT_FUNDS');
  } else {
    const saved = await savedForGoal(goal.id, excludeId);
    if (input.amountMinor > saved) throw new DomainError('WITHDRAWAL_EXCEEDS_SAVED');
  }
  return { goal };
}

const CONTRIBUTION_TABLES = () => [
  db.savingsGoals,
  db.savingsContributions,
  db.accounts,
  db.transactions,
  db.transfers,
  db.debtPayments,
];

export async function addContribution(input: SavingsContributionInput): Promise<SavingsContribution> {
  return db.transaction('rw', CONTRIBUTION_TABLES(), async () => {
    const { goal } = await validateContribution(input, null);
    const now = new Date().toISOString();
    const row: SavingsContribution = {
      id: newId(),
      goalId: input.goalId,
      kind: input.kind,
      amountMinor: input.amountMinor,
      currency: goal.currency,
      accountId: input.accountId,
      date: input.date,
      notes: input.notes?.trim() ?? '',
      createdAt: now,
      updatedAt: now,
    };
    await db.savingsContributions.add(row);
    return row;
  });
}

export async function updateContribution(
  id: string,
  patch: Partial<Pick<SavingsContributionInput, 'kind' | 'amountMinor' | 'accountId' | 'date' | 'notes'>>,
): Promise<SavingsContribution> {
  return db.transaction('rw', CONTRIBUTION_TABLES(), async () => {
    const existing = await db.savingsContributions.get(id);
    if (!existing) throw new DomainError('CONTRIBUTION_NOT_FOUND');
    const merged: SavingsContributionInput = {
      goalId: existing.goalId,
      kind: existing.kind,
      amountMinor: existing.amountMinor,
      accountId: existing.accountId,
      date: existing.date,
      notes: existing.notes,
      ...patch,
    };
    const { goal } = await validateContribution(merged, id);
    const next: SavingsContribution = {
      ...existing,
      kind: merged.kind,
      amountMinor: merged.amountMinor,
      accountId: merged.accountId,
      date: merged.date,
      notes: merged.notes?.trim() ?? '',
      currency: goal.currency,
      updatedAt: new Date().toISOString(),
    };
    await db.savingsContributions.put(next);
    return next;
  });
}

export async function deleteContribution(id: string): Promise<void> {
  await db.transaction('rw', CONTRIBUTION_TABLES(), async () => {
    const existing = await db.savingsContributions.get(id);
    if (!existing) throw new DomainError('CONTRIBUTION_NOT_FOUND');
    // Removing a withdrawal takes money back out of the account, so the account must still cover it.
    if (existing.kind === 'withdrawal') {
      const current = await accountBalanceNow(existing.accountId, null);
      if (current - existing.amountMinor < 0) throw new DomainError('INSUFFICIENT_FUNDS');
    }
    await db.savingsContributions.delete(id);
  });
}
