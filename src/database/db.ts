import Dexie, { type Table } from 'dexie';
import type {
  Account,
  Budget,
  Category,
  Debt,
  DebtPayment,
  SavingsContribution,
  SavingsGoal,
  Transaction,
  Transfer,
} from '../types/finance';

/**
 * Local IndexedDB database. Add new schema changes as a new `this.version(n)` block
 * with an upgrade function when data must be transformed; never edit a shipped version.
 */
export class MasroofiDB extends Dexie {
  accounts!: Table<Account, string>;
  categories!: Table<Category, string>;
  transactions!: Table<Transaction, string>;
  transfers!: Table<Transfer, string>;
  savingsGoals!: Table<SavingsGoal, string>;
  savingsContributions!: Table<SavingsContribution, string>;
  debts!: Table<Debt, string>;
  debtPayments!: Table<DebtPayment, string>;
  budgets!: Table<Budget, string>;

  constructor(name = 'masroofi') {
    super(name);
    this.version(1).stores({
      accounts: 'id, currency, createdAt',
      categories: 'id, kind, key, sortOrder',
      transactions: 'id, accountId, categoryId, date, type',
      transfers: 'id, fromAccountId, toAccountId, date',
    });
    // v2 adds savings and debts. Existing tables are untouched, so no upgrade function is needed.
    this.version(2).stores({
      savingsGoals: 'id, status, priority',
      savingsContributions: 'id, goalId, accountId, date',
      debts: 'id, direction, dueDate',
      debtPayments: 'id, debtId, accountId, date',
    });
    this.version(3).stores({
      budgets: 'id, categoryId',
    });
  }
}

export const db = new MasroofiDB();
