import type { Transaction } from '../../types/finance';
import { newId } from '../../utils/id';
import { expenseBreakdown, monthlyFlow, shiftMonth } from './charts';
import { monthKey } from './summary';

function tx(partial: Partial<Transaction> & Pick<Transaction, 'type' | 'amountMinor' | 'date'>): Transaction {
  return {
    id: newId(),
    currency: 'USD',
    accountId: 'a',
    categoryId: 'food',
    description: '',
    paymentMethod: '',
    notes: '',
    tags: [],
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...partial,
  };
}

describe('shiftMonth', () => {
  it('moves across year boundaries in both directions', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
    expect(shiftMonth('2026-03', -5)).toBe('2025-10');
    expect(shiftMonth('2026-07', 0)).toBe('2026-07');
  });
});

describe('monthlyFlow', () => {
  it('returns the requested months oldest first, with zero-filled gaps', () => {
    const rows = [
      tx({ type: 'income', amountMinor: 300000, date: '2026-12-01' }),
      tx({ type: 'expense', amountMinor: 45050, date: '2026-11-10' }),
    ];
    const flow = monthlyFlow(rows, 'USD', '2026-12', 3);
    expect(flow).toEqual([
      { month: '2026-10', incomeMinor: 0, expenseMinor: 0 },
      { month: '2026-11', incomeMinor: 0, expenseMinor: 45050 },
      { month: '2026-12', incomeMinor: 300000, expenseMinor: 0 },
    ]);
  });

  it('ignores other currencies and months outside the window', () => {
    const rows = [
      tx({ type: 'income', amountMinor: 5000000, date: '2026-12-02', currency: 'SYP' }),
      tx({ type: 'expense', amountMinor: 999, date: '2026-06-02' }),
    ];
    const flow = monthlyFlow(rows, 'USD', '2026-12', 2);
    expect(flow.every((m) => m.incomeMinor === 0 && m.expenseMinor === 0)).toBe(true);
    expect(flow.map((m) => m.month)).toEqual(['2026-11', '2026-12']);
  });
});

describe('expenseBreakdown', () => {
  const december = (date: string) => monthKey(date) === '2026-12';
  const rows = [
    tx({ type: 'expense', amountMinor: 5000, date: '2026-12-01', categoryId: 'rent' }),
    tx({ type: 'expense', amountMinor: 1200, date: '2026-12-03', categoryId: 'food' }),
    tx({ type: 'expense', amountMinor: 800, date: '2026-12-04', categoryId: 'food' }),
    tx({ type: 'expense', amountMinor: 300, date: '2026-12-05', categoryId: 'fun' }),
    tx({ type: 'expense', amountMinor: 700, date: '2026-12-06', categoryId: 'travel' }),
    tx({ type: 'income', amountMinor: 90000, date: '2026-12-01', categoryId: 'salary' }),
    tx({ type: 'expense', amountMinor: 4000, date: '2026-11-20', categoryId: 'rent' }),
  ];

  it('sorts categories by amount and folds the rest into the other bucket', () => {
    const result = expenseBreakdown(rows, 'USD', december, 2);
    expect(result.items).toEqual([
      { categoryId: 'rent', amountMinor: 5000 },
      { categoryId: 'food', amountMinor: 2000 },
    ]);
    expect(result.otherMinor).toBe(1000);
  });

  it('keeps everything when the limit covers all categories', () => {
    const result = expenseBreakdown(rows, 'USD', december, 10);
    expect(result.items.map((i) => i.categoryId)).toEqual(['rent', 'food', 'travel', 'fun']);
    expect(result.otherMinor).toBe(0);
  });
});
