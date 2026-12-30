import Dexie, { type Table } from 'dexie';
import type {
  Account,
  Bill,
  BillPayment,
  Budget,
  Category,
  Challenge,
  ChallengeCheck,
  Debt,
  DebtPayment,
  Note,
  Purchase,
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
  bills!: Table<Bill, string>;
  billPayments!: Table<BillPayment, string>;
  purchases!: Table<Purchase, string>;
  challenges!: Table<Challenge, string>;
  challengeChecks!: Table<ChallengeCheck, string>;
  notes!: Table<Note, string>;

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
    // v4 adds bills. Due dates are computed from each bill's schedule, so only paid dates are stored.
    this.version(4).stores({
      bills: 'id, accountId, categoryId',
      billPayments: 'id, billId, transactionId',
    });
    // v5 adds the income/expense kind to bills. Rows written before it were all expenses.
    this.version(5)
      .stores({ bills: 'id, accountId, categoryId' })
      .upgrade((tx) =>
        tx
          .table('bills')
          .toCollection()
          .modify((bill: Record<string, unknown>) => {
            if (bill.kind === undefined) bill.kind = 'expense';
          }),
      );
    // v6 adds planned purchases. Nothing existing changes, so no upgrade function is needed.
    this.version(6).stores({
      purchases: 'id, status, currency',
    });
    // v7 adds challenges, their weekly check-offs, and notes. Nothing existing changes.
    this.version(7).stores({
      challenges: 'id, kind',
      challengeChecks: 'id, challengeId',
      notes: 'id, updatedAt',
    });
  }
}

export const db = new MasroofiDB();
