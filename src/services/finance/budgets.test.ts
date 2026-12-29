import type { Budget, Transaction } from '../../types/finance';
import { newId } from '../../utils/id';
import { budgetStatus, periodFor, spentInPeriod } from './budgets';

function budget(overrides: Partial<Budget> = {}): Budget {
  return {
    id: 'b1',
    name: 'Monthly',
    amountMinor: 100000,
    currency: 'USD',
    periodKind: 'monthly',
    startDate: '2026-12-01',
    endDate: null,
    categoryId: null,
    rolloverEnabled: false,
    thresholds: [50, 75, 90, 100],
    archived: false,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

function expense(amountMinor: number, date: string, overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: newId(),
    type: 'expense',
    amountMinor,
    currency: 'USD',
    accountId: 'a',
    categoryId: 'food',
    description: '',
    date,
    paymentMethod: '',
    notes: '',
    tags: [],
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('budget periods', () => {
  it('uses the calendar month for monthly budgets', () => {
    expect(periodFor(budget(), '2026-12-15', 0)).toEqual({ start: '2026-12-01', end: '2026-12-31' });
  });

  it('starts weekly periods on the configured day', () => {
    // 2026-12-29 is a Tuesday.
    expect(periodFor(budget({ periodKind: 'weekly' }), '2026-12-29', 6)).toEqual({ start: '2026-12-26', end: '2027-01-01' });
    expect(periodFor(budget({ periodKind: 'weekly' }), '2026-12-29', 0)).toEqual({ start: '2026-12-27', end: '2027-01-02' });
  });

  it('keeps a custom budget as one fixed range', () => {
    const custom = budget({ periodKind: 'custom', startDate: '2026-12-10', endDate: '2026-12-20' });
    expect(periodFor(custom, '2027-03-01', 0)).toEqual({ start: '2026-12-10', end: '2026-12-20' });
  });

  it('sums only expenses in the budget currency and category inside the period', () => {
    const txs = [
      expense(60000, '2026-12-05'),
      expense(5000, '2026-11-30'),
      expense(7000, '2026-12-05', { categoryId: 'travel' }),
      expense(9000, '2026-12-05', { currency: 'SYP' }),
      expense(1000, '2026-12-06', { type: 'income' }),
    ];
    const period = { start: '2026-12-01', end: '2026-12-31' };
    expect(spentInPeriod(txs, budget(), period)).toBe(67000);
    expect(spentInPeriod(txs, budget({ categoryId: 'food' }), period)).toBe(60000);
  });
});

describe('budget status', () => {
  it('computes usage, pace, projection and alert thresholds', () => {
    const txs = [expense(60000, '2026-12-05')];
    const s = budgetStatus(budget(), txs, '2026-12-15', 0);
    expect(s.limitMinor).toBe(100000);
    expect(s.spentMinor).toBe(60000);
    expect(s.remainingMinor).toBe(40000);
    expect(s.usagePercent).toBe(60);
    expect(s.exceeded).toBe(false);
    expect(s.daysTotal).toBe(31);
    expect(s.daysElapsed).toBe(15);
    expect(s.daysRemaining).toBe(16);
    expect(s.averageDailyMinor).toBe(4000);
    expect(s.expectedEndMinor).toBe(124000);
    expect(s.willExceed).toBe(true);
    expect(s.crossedThresholds).toEqual([50]);
  });

  it('flags overspending and every threshold reached', () => {
    const s = budgetStatus(budget(), [expense(120000, '2026-12-02')], '2026-12-15', 0);
    expect(s.exceeded).toBe(true);
    expect(s.remainingMinor).toBe(-20000);
    expect(s.crossedThresholds).toEqual([50, 75, 90, 100]);
  });

  it('carries unused money into the next monthly period', () => {
    const b = budget({ startDate: '2026-11-01', rolloverEnabled: true });
    const txs = [expense(30000, '2026-11-10')];
    const s = budgetStatus(b, txs, '2026-12-10', 0);
    expect(s.carryMinor).toBe(70000);
    expect(s.limitMinor).toBe(170000);
  });

  it('carries overspending as a reduction of the next period', () => {
    const b = budget({ startDate: '2026-11-01', rolloverEnabled: true });
    const s = budgetStatus(b, [expense(150000, '2026-11-10')], '2026-12-10', 0);
    expect(s.carryMinor).toBe(-50000);
    expect(s.limitMinor).toBe(50000);
  });

  it('never counts a carry twice when the same period is viewed again', () => {
    const b = budget({ startDate: '2026-10-01', rolloverEnabled: true });
    const txs = [expense(20000, '2026-10-05'), expense(10000, '2026-11-05')];
    const dec = budgetStatus(b, txs, '2026-12-10', 0);
    // Oct: 100000 - 20000 = 80000 carried; Nov: 180000 - 10000 = 170000 carried.
    expect(dec.limitMinor).toBe(270000);
    expect(budgetStatus(b, txs, '2026-12-11', 0).limitMinor).toBe(270000);
  });

  it('gives no rollover for custom budgets', () => {
    const b = budget({ periodKind: 'custom', startDate: '2026-11-01', endDate: '2026-11-30', rolloverEnabled: true });
    const s = budgetStatus(b, [expense(30000, '2026-11-10')], '2026-12-10', 0);
    expect(s.carryMinor).toBe(0);
  });
});
