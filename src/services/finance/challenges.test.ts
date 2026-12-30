import type { ChallengeCheck, Transaction } from '../../types/finance';
import { newId } from '../../utils/id';
import {
  challengeTotalMinor,
  currentWeek,
  noSpendProgress,
  savingsProgress,
  weekPlan,
} from './challenges';

function tx(partial: Partial<Transaction> & Pick<Transaction, 'type' | 'date'>): Transaction {
  return {
    id: newId(),
    amountMinor: 100,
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

function check(week: number): ChallengeCheck {
  return { id: `c|${week}`, challengeId: 'c', week, checkedOn: '2026-12-01', createdAt: '2026-12-01T00:00:00.000Z' };
}

describe('weekPlan and totals', () => {
  it('ladder: week k saves k times the step', () => {
    expect(weekPlan({ kind: 'ladder', stepMinor: 100, length: 3 })).toEqual([
      { week: 1, amountMinor: 100 },
      { week: 2, amountMinor: 200 },
      { week: 3, amountMinor: 300 },
    ]);
    expect(challengeTotalMinor({ kind: 'ladder', stepMinor: 100, length: 3 })).toBe(600);
  });

  it('a 52-week ladder totals step × 1378 exactly', () => {
    expect(challengeTotalMinor({ kind: 'ladder', stepMinor: 1000, length: 52 })).toBe(1378000);
  });

  it('fixed: every week saves the same step', () => {
    expect(weekPlan({ kind: 'fixed', stepMinor: 500, length: 2 })).toEqual([
      { week: 1, amountMinor: 500 },
      { week: 2, amountMinor: 500 },
    ]);
    expect(challengeTotalMinor({ kind: 'fixed', stepMinor: 500, length: 10 })).toBe(5000);
  });

  it('no-spend challenges have no weekly amounts', () => {
    expect(weekPlan({ kind: 'nospend', stepMinor: 0, length: 7 })).toEqual([]);
    expect(challengeTotalMinor({ kind: 'nospend', stepMinor: 0, length: 7 })).toBe(0);
  });
});

describe('currentWeek', () => {
  const challenge = { startDate: '2026-12-01', length: 10 };

  it('is zero before the start, then counts weeks and stops at the last one', () => {
    expect(currentWeek(challenge, '2026-11-30')).toBe(0);
    expect(currentWeek(challenge, '2026-12-01')).toBe(1);
    expect(currentWeek(challenge, '2026-12-07')).toBe(1);
    expect(currentWeek(challenge, '2026-12-08')).toBe(2);
    expect(currentWeek(challenge, '2027-06-01')).toBe(10);
  });
});

describe('savingsProgress', () => {
  it('adds up the amounts of the checked weeks only', () => {
    const challenge = { kind: 'ladder' as const, stepMinor: 100, length: 3 };
    const progress = savingsProgress(challenge, [check(1), check(3)]);
    expect(progress).toEqual({
      savedMinor: 400,
      targetMinor: 600,
      checkedWeeks: 2,
      totalWeeks: 3,
      completed: false,
    });
  });

  it('is complete when every week is checked', () => {
    const challenge = { kind: 'fixed' as const, stepMinor: 100, length: 2 };
    expect(savingsProgress(challenge, [check(1), check(2)]).completed).toBe(true);
  });
});

describe('noSpendProgress', () => {
  const challenge = { startDate: '2026-12-20', length: 5, currency: 'USD' };
  const spending = [
    tx({ type: 'expense', date: '2026-12-21' }),
    tx({ type: 'expense', date: '2026-12-21', description: 'second on same day' }),
    tx({ type: 'expense', date: '2026-12-20', currency: 'SYP' }),
    tx({ type: 'expense', date: '2026-12-19' }),
    tx({ type: 'income', date: '2026-12-22' }),
  ];

  it('counts elapsed days without an expense in the challenge currency', () => {
    const progress = noSpendProgress(challenge, spending, '2026-12-22');
    expect(progress).toMatchObject({ elapsedDays: 3, spentDays: 1, noSpendDays: 2, endDate: '2026-12-24' });
    expect(progress.completed).toBe(false);
  });

  it('never counts days that have not happened yet', () => {
    expect(noSpendProgress(challenge, [], '2026-12-10')).toMatchObject({ elapsedDays: 0, noSpendDays: 0 });
  });

  it('completes only when the whole window passes with no spending', () => {
    expect(noSpendProgress(challenge, [], '2026-12-30')).toMatchObject({ noSpendDays: 5, completed: true });
    expect(noSpendProgress(challenge, spending, '2026-12-30')).toMatchObject({ noSpendDays: 4, completed: false });
  });
});
