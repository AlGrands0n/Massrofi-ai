import type { Transaction } from '../../types/finance';
import { newId } from '../../utils/id';
import { averageMonthlyNetMinor, planPurchase } from './purchases';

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

describe('averageMonthlyNetMinor', () => {
  it('averages the last complete months, leaving out the current month and other currencies', () => {
    const rows = [
      tx({ type: 'income', amountMinor: 300000, date: '2026-11-01' }),
      tx({ type: 'expense', amountMinor: 100000, date: '2026-11-10' }),
      tx({ type: 'income', amountMinor: 300000, date: '2026-10-01' }),
      tx({ type: 'expense', amountMinor: 250000, date: '2026-10-10' }),
      tx({ type: 'expense', amountMinor: 10000, date: '2026-09-10' }),
      tx({ type: 'income', amountMinor: 999999, date: '2026-12-02' }),
      tx({ type: 'income', amountMinor: 5000000, date: '2026-11-02', currency: 'SYP' }),
    ];
    // (200000 + 50000 - 10000) / 3
    expect(averageMonthlyNetMinor(rows, 'USD', '2026-12-30')).toBe(80000);
  });

  it('is zero when there is no history', () => {
    expect(averageMonthlyNetMinor([], 'USD', '2026-12-30')).toBe(0);
  });
});

describe('planPurchase', () => {
  const base = { today: '2026-12-30', targetDate: null };

  it('is affordable now when the balance covers the price', () => {
    const plan = planPurchase({ ...base, priceMinor: 40000, availableMinor: 50000, monthlySurplusMinor: 0 });
    expect(plan).toEqual({
      remainingMinor: 0,
      affordableNow: true,
      monthsNeeded: 0,
      reachDate: '2026-12-30',
      requiredMonthlyMinor: null,
      onTrack: null,
    });
  });

  it('estimates the months and date from the monthly surplus, rounding the months up', () => {
    const plan = planPurchase({ ...base, priceMinor: 100000, availableMinor: 40000, monthlySurplusMinor: 20000 });
    expect(plan.remainingMinor).toBe(60000);
    expect(plan.monthsNeeded).toBe(3);
    expect(plan.reachDate).toBe('2027-03-30');

    const partial = planPurchase({ ...base, priceMinor: 100000, availableMinor: 0, monthlySurplusMinor: 30000 });
    expect(partial.monthsNeeded).toBe(4);
    expect(partial.reachDate).toBe('2027-04-30');
  });

  it('is not reachable when the surplus is zero or negative', () => {
    for (const surplus of [0, -5000]) {
      const plan = planPurchase({ ...base, priceMinor: 100000, availableMinor: 40000, monthlySurplusMinor: surplus });
      expect(plan.affordableNow).toBe(false);
      expect(plan.monthsNeeded).toBeNull();
      expect(plan.reachDate).toBeNull();
    }
  });

  it('works out the monthly saving for a target date and whether the pace meets it', () => {
    // 182 days ≈ 6 months, so 60000 over 6 months needs 10000 a month.
    const target = { ...base, targetDate: '2027-06-30', priceMinor: 100000, availableMinor: 40000 };

    const onTrack = planPurchase({ ...target, monthlySurplusMinor: 20000 });
    expect(onTrack.requiredMonthlyMinor).toBe(10000);
    expect(onTrack.onTrack).toBe(true);

    const behind = planPurchase({ ...target, monthlySurplusMinor: 5000 });
    expect(behind.requiredMonthlyMinor).toBe(10000);
    expect(behind.onTrack).toBe(false);
  });

  it('is off track when the target date has passed and money is still missing', () => {
    const plan = planPurchase({
      ...base,
      targetDate: '2026-12-01',
      priceMinor: 100000,
      availableMinor: 40000,
      monthlySurplusMinor: 999999,
    });
    expect(plan.onTrack).toBe(false);
  });

  it('stays on track after the target date once the purchase is affordable', () => {
    const plan = planPurchase({
      ...base,
      targetDate: '2026-12-01',
      priceMinor: 100000,
      availableMinor: 150000,
      monthlySurplusMinor: 0,
    });
    expect(plan.onTrack).toBe(true);
  });
});
