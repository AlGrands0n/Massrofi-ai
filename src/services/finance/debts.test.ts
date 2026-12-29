import { debtSummary } from './debts';

const today = '2026-12-29';

describe('debt summary', () => {
  it('sums partial payments and keeps the remaining balance', () => {
    const s = debtSummary({ amountMinor: 100000, dueDate: null }, [{ amountMinor: 30000 }, { amountMinor: 25050 }], today);
    expect(s.paidMinor).toBe(55050);
    expect(s.remainingMinor).toBe(44950);
    expect(s.status).toBe('open');
  });

  it('is settled once nothing remains, even after a due date', () => {
    const s = debtSummary({ amountMinor: 5000, dueDate: '2026-01-01' }, [{ amountMinor: 5000 }], today);
    expect(s.remainingMinor).toBe(0);
    expect(s.status).toBe('settled');
  });

  it('is overdue only when a balance remains past the due date', () => {
    expect(debtSummary({ amountMinor: 5000, dueDate: '2026-12-01' }, [], today).status).toBe('overdue');
    expect(debtSummary({ amountMinor: 5000, dueDate: '2027-01-01' }, [], today).status).toBe('open');
    expect(debtSummary({ amountMinor: 5000, dueDate: today }, [], today).status).toBe('open');
  });
});
