import type { Transaction, Transfer } from '../../types/finance';

export type OperationKind = 'all' | 'income' | 'expense' | 'transfer';

export interface OperationFilters {
  /** Free text; every word must appear somewhere in the searchable fields. */
  query: string;
  kind: OperationKind;
  accountId: string | null;
  categoryId: string | null;
  /** Inclusive lower bound, YYYY-MM-DD. */
  from: string | null;
  /** Inclusive upper bound, YYYY-MM-DD. */
  to: string | null;
}

export const NO_FILTERS: OperationFilters = {
  query: '',
  kind: 'all',
  accountId: null,
  categoryId: null,
  from: null,
  to: null,
};

/**
 * Makes Arabic and Latin text comparable: removes diacritics and tatweel, unifies alef, ya and
 * ta marbuta variants, turns Arabic-Indic digits into Latin ones, and lowercases.
 */
export function normalizeText(value: string): string {
  return value
    .normalize('NFKC')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627')
    .replace(/\u0649/g, '\u064A')
    .replace(/\u0629/g, '\u0647')
    .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function queryWords(query: string): string[] {
  const normalized = normalizeText(query);
  return normalized === '' ? [] : normalized.split(' ');
}

function containsEveryWord(searchable: readonly string[], words: readonly string[]): boolean {
  if (words.length === 0) return true;
  const haystack = normalizeText(searchable.join(' '));
  return words.every((word) => haystack.includes(word));
}

function inDateRange(date: string, from: string | null, to: string | null): boolean {
  if (from !== null && date < from) return false;
  if (to !== null && date > to) return false;
  return true;
}

/** `searchable` holds the text fields of the transaction, such as description, notes, tags and names. */
export function transactionMatches(tx: Transaction, filters: OperationFilters, searchable: readonly string[]): boolean {
  if (filters.kind === 'transfer') return false;
  if (filters.kind !== 'all' && tx.type !== filters.kind) return false;
  if (filters.accountId !== null && tx.accountId !== filters.accountId) return false;
  if (filters.categoryId !== null && tx.categoryId !== filters.categoryId) return false;
  if (!inDateRange(tx.date, filters.from, filters.to)) return false;
  return containsEveryWord(searchable, queryWords(filters.query));
}

/** Transfers have no category, so a category filter always hides them. */
export function transferMatches(tr: Transfer, filters: OperationFilters, searchable: readonly string[]): boolean {
  if (filters.kind !== 'all' && filters.kind !== 'transfer') return false;
  if (filters.categoryId !== null) return false;
  if (filters.accountId !== null && tr.fromAccountId !== filters.accountId && tr.toAccountId !== filters.accountId) {
    return false;
  }
  if (!inDateRange(tr.date, filters.from, filters.to)) return false;
  return containsEveryWord(searchable, queryWords(filters.query));
}

export function hasActiveFilters(filters: OperationFilters): boolean {
  return (
    filters.query.trim() !== '' ||
    filters.kind !== 'all' ||
    filters.accountId !== null ||
    filters.categoryId !== null ||
    filters.from !== null ||
    filters.to !== null
  );
}
