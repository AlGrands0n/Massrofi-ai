import type { Transaction } from '../../types/finance';
import { newId } from '../../utils/id';
import { categoryChanges, periodEndMonth, periodRange, shiftPeriod } from './reports';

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

describe('periods', () => {
  it('covers whole months, including February in a leap year', () => {
    expect(periodRange({ kind: 'month', month: '2026-02' })).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(periodRange({ kind: 'month', month: '2028-02' })).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  });

  it('covers whole years', () => {
    expect(periodRange({ kind: 'year', year: 2026 })).toEqual({ from: '2026-01-01', to: '2026-12-31' });
  });

  it('shifts across year boundaries', () => {
    expect(shiftPeriod({ kind: 'month', month: '2026-01' }, -2)).toEqual({ kind: 'month', month: '2025-11' });
    expect(shiftPeriod({ kind: 'year', year: 2026 }, -1)).toEqual({ kind: 'year', year: 2025 });
    expect(periodEndMonth({ kind: 'year', year: 2026 })).toBe('2026-12');
  });
});

describe('categoryChanges', () => {
  const december = { from: '2026-12-01', to: '2026-12-31' };
  const november = { from: '2026-11-01', to: '2026-11-30' };
  const rows = [
    tx({ type: 'expense', amountMinor: 10000, date: '2026-11-10', categoryId: 'food' }),
    tx({ type: 'expense', amountMinor: 15000, date: '2026-12-10', categoryId: 'food' }),
    tx({ type: 'expense', amountMinor: 50000, date: '2026-12-01', categoryId: 'rent' }),
    tx({ type: 'expense', amountMinor: 4000, date: '2026-11-20', categoryId: 'fun' }),
    tx({ type: 'income', amountMinor: 999999, date: '2026-12-02', categoryId: 'salary' }),
    tx({ type: 'expense', amountMinor: 777777, date: '2026-12-03', categoryId: 'rent', currency: 'SYP' }),
  ];

  it('ranks changes by size, with percentages and new categories', () => {
    const changes = categoryChanges(rows, 'USD', december, november, 10);
    expect(changes.map((c) => [c.categoryId, c.deltaMinor, c.percent])).toEqual([
      ['rent', 50000, null],
      ['food', 5000, 50],
      ['fun', -4000, -100],
    ]);
  });

  it('keeps only the requested number of changes', () => {
    expect(categoryChanges(rows, 'USD', december, november, 2).map((c) => c.categoryId)).toEqual(['rent', 'food']);
  });
});
