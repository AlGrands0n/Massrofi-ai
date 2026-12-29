import { db } from '../db';
import type { Category, TransactionType } from '../../types/finance';
import { DomainError } from '../../services/errors';
import { newId } from '../../utils/id';

interface DefaultCategory {
  key: string;
  name: string;
  kind: TransactionType;
  color: string;
  icon: string;
}

export const DEFAULT_CATEGORIES: readonly DefaultCategory[] = [
  { key: 'food', name: 'Food and Drinks', kind: 'expense', color: '#f59e0b', icon: 'utensils' },
  { key: 'transportation', name: 'Transportation', kind: 'expense', color: '#3b82f6', icon: 'car' },
  { key: 'housing', name: 'Housing and Rent', kind: 'expense', color: '#8b5cf6', icon: 'house' },
  { key: 'utilities', name: 'Electricity and Utilities', kind: 'expense', color: '#eab308', icon: 'zap' },
  { key: 'shopping', name: 'Shopping', kind: 'expense', color: '#ec4899', icon: 'shopping-bag' },
  { key: 'healthcare', name: 'Healthcare', kind: 'expense', color: '#ef4444', icon: 'heart-pulse' },
  { key: 'education', name: 'Education', kind: 'expense', color: '#14b8a6', icon: 'graduation-cap' },
  { key: 'entertainment', name: 'Entertainment', kind: 'expense', color: '#f97316', icon: 'clapperboard' },
  { key: 'internet', name: 'Internet and Communications', kind: 'expense', color: '#06b6d4', icon: 'wifi' },
  { key: 'subscriptions', name: 'Subscriptions', kind: 'expense', color: '#6366f1', icon: 'repeat' },
  { key: 'personal', name: 'Personal Expenses', kind: 'expense', color: '#a855f7', icon: 'user' },
  { key: 'clothing', name: 'Clothing', kind: 'expense', color: '#d946ef', icon: 'shirt' },
  { key: 'travel', name: 'Travel', kind: 'expense', color: '#0ea5e9', icon: 'plane' },
  { key: 'family', name: 'Family', kind: 'expense', color: '#84cc16', icon: 'users' },
  { key: 'gifts', name: 'Gifts', kind: 'expense', color: '#f43f5e', icon: 'gift' },
  { key: 'other', name: 'Other', kind: 'expense', color: '#64748b', icon: 'ellipsis' },
  { key: 'salary', name: 'Salary', kind: 'income', color: '#10b981', icon: 'briefcase' },
  { key: 'freelance', name: 'Freelance Work', kind: 'income', color: '#22c55e', icon: 'laptop' },
  { key: 'business', name: 'Business', kind: 'income', color: '#16a34a', icon: 'store' },
  { key: 'sales', name: 'Sales', kind: 'income', color: '#059669', icon: 'receipt' },
  { key: 'investments', name: 'Investments', kind: 'income', color: '#0d9488', icon: 'trending-up' },
  { key: 'income_gifts', name: 'Gifts', kind: 'income', color: '#2dd4bf', icon: 'gift' },
  { key: 'bonuses', name: 'Bonuses', kind: 'income', color: '#34d399', icon: 'award' },
  { key: 'other_income', name: 'Other Income', kind: 'income', color: '#5eead4', icon: 'plus-circle' },
];

/** Seeds the built-in categories once, when the category table is empty. */
export async function ensureDefaultCategories(): Promise<number> {
  return db.transaction('rw', db.categories, async () => {
    if ((await db.categories.count()) > 0) return 0;
    const now = new Date().toISOString();
    const rows: Category[] = DEFAULT_CATEGORIES.map((d, index) => ({
      id: newId(),
      key: d.key,
      name: d.name,
      kind: d.kind,
      color: d.color,
      icon: d.icon,
      sortOrder: index,
      archived: false,
      createdAt: now,
      updatedAt: now,
    }));
    await db.categories.bulkAdd(rows);
    return rows.length;
  });
}

export async function listCategories(kind?: TransactionType, includeArchived = false): Promise<Category[]> {
  const rows = await db.categories.toArray();
  return rows
    .filter((c) => (!kind || c.kind === kind) && (includeArchived || !c.archived))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
}

export interface NewCategoryInput {
  name: string;
  kind: TransactionType;
  color: string;
  icon: string;
}

export async function createCategory(input: NewCategoryInput): Promise<Category> {
  const name = input.name.trim();
  if (!name) throw new DomainError('NAME_REQUIRED');
  const now = new Date().toISOString();
  const category: Category = {
    id: newId(),
    key: null,
    name,
    kind: input.kind,
    color: input.color,
    icon: input.icon,
    sortOrder: Date.now(),
    archived: false,
    createdAt: now,
    updatedAt: now,
  };
  await db.categories.add(category);
  return category;
}

export async function archiveCategory(id: string): Promise<void> {
  const updated = await db.categories.update(id, { archived: true, updatedAt: new Date().toISOString() });
  if (updated === 0) throw new DomainError('CATEGORY_NOT_FOUND');
}

export interface CategoryPatch {
  name?: string;
  color?: string;
  icon?: string;
  archived?: boolean;
}

/**
 * Updates a category. Built-in categories keep their translated name (their key is the
 * source of truth), but their color, icon and archived state can still change.
 */
export async function updateCategory(id: string, patch: CategoryPatch): Promise<Category> {
  return db.transaction('rw', db.categories, async () => {
    const existing = await db.categories.get(id);
    if (!existing) throw new DomainError('CATEGORY_NOT_FOUND');
    const requestedName = patch.name?.trim();
    if (patch.name !== undefined && !requestedName) throw new DomainError('NAME_REQUIRED');
    const next: Category = {
      ...existing,
      name: existing.key === null && requestedName !== undefined ? requestedName : existing.name,
      color: patch.color ?? existing.color,
      icon: patch.icon ?? existing.icon,
      archived: patch.archived ?? existing.archived,
      updatedAt: new Date().toISOString(),
    };
    await db.categories.put(next);
    return next;
  });
}

/** Deletes a category only when no transaction references it, so history stays intact. */
export async function deleteCategory(id: string): Promise<void> {
  await db.transaction('rw', db.categories, db.transactions, async () => {
    const existing = await db.categories.get(id);
    if (!existing) throw new DomainError('CATEGORY_NOT_FOUND');
    const used = await db.transactions.where('categoryId').equals(id).count();
    if (used > 0) throw new DomainError('CATEGORY_IN_USE');
    await db.categories.delete(id);
  });
}
