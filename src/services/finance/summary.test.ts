import type { Transaction } from '../../types/finance';
import { newId } from '../../utils/id';
import { monthKey, totalsForPeriod } from './summary';

function tx(partial: Partial<Transaction> & Pick<Transaction, 'type' | 'amountMinor' | 'date'>): Transaction {
  return {
    id: newId(),
    currency: 'USD',
    accountId: 'a',
    categoryId: 'c',
    description: '',
    paymentMethod: '',
    notes: '',
    tags: [],
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...partial,
  };
}

const december = (date: string) => monthKey(date) === '2026-12';

describe('period totals', () => {
  const rows: Transaction[] = [
    tx({ type: 'income', amountMinor: 300000, date: '2026-12-01' }),
    tx({ type: 'expense', amountMinor: 45050, date: '2026-12-10' }),
    tx({ type: 'expense', amountMinor: 4950, date: '2026-12-20' }),
    tx({ type: 'income', amountMinor: 99999, date: '2026-11-30' }),
    tx({ type: 'income', amountMinor: 5000000, date: '2026-12-02', currency: 'SYP' }),
  ];

  it('sums income and expenses for the period and currency only', () => {
    const totals = totalsForPeriod(rows, 'USD', december);
    expect(totals.incomeMinor).toBe(300000);
    expect(totals.expenseMinor).toBe(50000);
    expect(totals.netMinor).toBe(250000);
    expect(totals.count).toBe(3);
  });

  it('computes the savings rate as net divided by income', () => {
    expect(totalsForPeriod(rows, 'USD', december).savingsRatePercent).toBe(83.33);
  });

  it('returns no savings rate when there is no income', () => {
    const onlyExpense = [tx({ type: 'expense', amountMinor: 100, date: '2026-12-01' })];
    const totals = totalsForPeriod(onlyExpense, 'USD', december);
    expect(totals.savingsRatePercent).toBeNull();
    expect(totals.netMinor).toBe(-100);
  });

  it('returns zeros for an empty period', () => {
    const totals = totalsForPeriod([], 'USD', december);
    expect(totals).toEqual({ incomeMinor: 0, expenseMinor: 0, netMinor: 0, savingsRatePercent: null, count: 0 });
  });
});
