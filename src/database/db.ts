import Dexie, { type Table } from 'dexie';
import type { Account, Category, Transaction, Transfer } from '../types/finance';

/**
 * Local IndexedDB database. Add new schema changes as a new `this.version(n)` block
 * with an upgrade function when data must be transformed; never edit a shipped version.
 */
export class MasroofiDB extends Dexie {
  accounts!: Table<Account, string>;
  categories!: Table<Category, string>;
  transactions!: Table<Transaction, string>;
  transfers!: Table<Transfer, string>;

  constructor(name = 'masroofi') {
    super(name);
    this.version(1).stores({
      accounts: 'id, currency, createdAt',
      categories: 'id, kind, key, sortOrder',
      transactions: 'id, accountId, categoryId, date, type',
      transfers: 'id, fromAccountId, toAccountId, date',
    });
  }
}

export const db = new MasroofiDB();
