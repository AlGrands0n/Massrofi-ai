import { goalProgress, savedMinorOf } from './savings';

const today = '2026-12-29';

describe('savings progress', () => {
  it('nets deposits against withdrawals', () => {
    expect(
      savedMinorOf([
        { kind: 'deposit', amountMinor: 50000 },
        { kind: 'deposit', amountMinor: 20000 },
        { kind: 'withdrawal', amountMinor: 15000 },
      ]),
    ).toBe(55000);
  });

  it('reports percent, remaining amount and completion', () => {
    const goal = { targetMinor: 100000, targetDate: null, status: 'active' as const };
    const partial = goalProgress(goal, [{ kind: 'deposit', amountMinor: 30000, date: today }], today);
    expect(partial.percent).toBe(30);
    expect(partial.remainingMinor).toBe(70000);
    expect(partial.complete).toBe(false);

    const done = goalProgress(goal, [{ kind: 'deposit', amountMinor: 120000, date: today }], today);
    expect(done.percent).toBe(100);
    expect(done.remainingMinor).toBe(0);
    expect(done.complete).toBe(true);
    expect(done.estimatedCompletion).toBeNull();
  });

  it('requires the full remaining amount when the deadline has passed', () => {
    const goal = { targetMinor: 100000, targetDate: '2026-06-01', status: 'active' as const };
    const p = goalProgress(goal, [{ kind: 'deposit', amountMinor: 40000, date: '2026-01-01' }], today);
    expect(p.requiredMonthlyMinor).toBe(60000);
  });

  it('spreads the remaining amount over the months left before the deadline', () => {
    // 2027-05-21 is 143 days after today: 143 / 30.4375 months ≈ 4.7 months.
    const goal = { targetMinor: 100000, targetDate: '2027-05-21', status: 'active' as const };
    const p = goalProgress(goal, [{ kind: 'deposit', amountMinor: 30000, date: today }], today);
    // remaining 70000 over 143 days: ceil(70000 * 487 / (143 * 16)) = ceil(14899.48…) = 14900
    expect(p.requiredMonthlyMinor).toBe(14900);
  });

  it('projects completion from the pace so far', () => {
    // First deposit 61 days ago; 300.00 saved, 700.00 remaining.
    // Pace: 300 / 61 days, so 700 needs ceil(700 * 61 / 300) = 143 days.
    const goal = { targetMinor: 100000, targetDate: null, status: 'active' as const };
    const p = goalProgress(goal, [{ kind: 'deposit', amountMinor: 30000, date: '2026-10-29' }], today);
    expect(p.estimatedCompletion).toBe('2027-05-21');
  });
});
