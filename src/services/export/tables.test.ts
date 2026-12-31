import type { Transaction } from '../../types/finance';
import type { ExpenseBreakdown } from '../finance/charts';
import { breakdownRows, summaryRows, transactionRows, type ExportNames } from './tables';

const stamp = '2026-12-01T00:00:00.000Z';

function tx(partial: Partial<Transaction> & Pick<Transaction, 'id' | 'type' | 'amountMinor' | 'date'>): Transaction {
  return {
    currency: 'USD',
    accountId: 'cash',
    categoryId: 'food',
    description: '',
    paymentMethod: '',
    notes: '',
    tags: [],
    createdAt: stamp,
    updatedAt: stamp,
    ...partial,
  };
}

const names: ExportNames = {
  accounts: new Map([['cash', 'Cash']]),
  categories: new Map([['food', 'Food']]),
  typeIncome: 'Income',
  typeExpense: 'Expense',
};

const december = { from: '2026-12-01', to: '2026-12-31' };

const transactions: Transaction[] = [
  tx({ id: 'late', type: 'expense', amountMinor: 700, date: '2027-01-01' }),
  tx({ id: 'salary', type: 'income', amountMinor: 50000, date: '2026-12-01', description: 'Salary' }),
  tx({ id: 'lunch', type: 'expense', amountMinor: 12345, date: '2026-12-05', description: 'Lunch' }),
  tx({ id: 'groceries', type: 'expense', amountMinor: 10000, date: '2026-12-10', currency: 'SYP', description: 'Groceries' }),
  tx({ id: 'november', type: 'expense', amountMinor: 900, date: '2026-11-30' }),
];

describe('transactionRows', () => {
  it('keeps only the range, sorted by date, with amounts as decimals', () => {
    expect(transactionRows(transactions, december, names)).toEqual([
      ['2026-12-01', 'Income', 500, 'USD', 'Cash', 'Food', 'Salary', '', ''],
      ['2026-12-05', 'Expense', 123.45, 'USD', 'Cash', 'Food', 'Lunch', '', ''],
      ['2026-12-10', 'Expense', 100, 'SYP', 'Cash', 'Food', 'Groceries', '', ''],
    ]);
  });
});

describe('summaryRows', () => {
  it('gives income, expenses, net and savings rate per currency', () => {
    expect(summaryRows(transactions, ['USD', 'SYP'], december)).toEqual([
      ['USD', 500, 123.45, 376.55, 75.31],
      ['SYP', 0, 100, -100, ''],
    ]);
  });
});

describe('breakdownRows', () => {
  it('lists categories with their amounts and a final other row when some were folded', () => {
    const breakdown: ExpenseBreakdown = {
      items: [{ categoryId: 'food', amountMinor: 12345 }],
      otherMinor: 500,
    };
    expect(breakdownRows(breakdown, 'USD', () => 'Food', 'Other')).toEqual([
      ['Food', 123.45],
      ['Other', 5],
    ]);
  });

  it('adds no other row when nothing was folded', () => {
    const breakdown: ExpenseBreakdown = { items: [{ categoryId: 'food', amountMinor: 100 }], otherMinor: 0 };
    expect(breakdownRows(breakdown, 'USD', () => 'Food', 'Other')).toEqual([['Food', 1]]);
  });
});
