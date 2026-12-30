import type { Bill, BillPayment } from '../../types/finance';
import { pendingNotifications, upcomingReminders, type ReminderDebt } from './reminders';

const stamp = '2026-12-01T00:00:00.000Z';

function bill(partial: Partial<Bill> & Pick<Bill, 'id' | 'name' | 'firstDueDate'>): Bill {
  return {
    kind: 'expense',
    amountMinor: 1000,
    currency: 'USD',
    categoryId: 'c',
    accountId: 'a',
    frequency: 'monthly',
    endDate: null,
    archived: false,
    createdAt: stamp,
    updatedAt: stamp,
    ...partial,
  };
}

const bills: Bill[] = [
  bill({ id: 'rent', name: 'Rent', firstDueDate: '2026-12-05' }),
  bill({ id: 'internet', name: 'Internet', firstDueDate: '2026-12-03' }),
  bill({ id: 'salary', name: 'Salary', kind: 'income', firstDueDate: '2027-01-01', amountMinor: 300000 }),
  bill({ id: 'gym', name: 'Gym', firstDueDate: '2026-12-10', archived: true }),
  bill({ id: 'insurance', name: 'Insurance', firstDueDate: '2027-02-15' }),
  bill({ id: 'old', name: 'Old bill', firstDueDate: '2026-11-01', frequency: 'yearly' }),
];

const payments: BillPayment[] = [
  { id: 'internet|2026-12-03', billId: 'internet', dueDate: '2026-12-03', paidOn: '2026-12-03', transactionId: 't', createdAt: stamp },
];

const debts: ReminderDebt[] = [
  { id: 'd1', personName: 'Sami', direction: 'owed_by_me', dueDate: '2026-12-20', remainingMinor: 10000, currency: 'USD' },
  { id: 'd2', personName: 'Nour', direction: 'owed_to_me', dueDate: '2027-01-02', remainingMinor: 500, currency: 'USD' },
  { id: 'd3', personName: 'Later', direction: 'owed_to_me', dueDate: '2027-01-03', remainingMinor: 500, currency: 'USD' },
  { id: 'd4', personName: 'Paid', direction: 'owed_by_me', dueDate: '2026-12-29', remainingMinor: 0, currency: 'USD' },
  { id: 'd5', personName: 'Open', direction: 'owed_by_me', dueDate: null, remainingMinor: 900, currency: 'USD' },
];

describe('upcomingReminders', () => {
  const reminders = upcomingReminders({ today: '2026-12-30', days: 3, bills, billPayments: payments, debts });

  it('lists overdue items first, then upcoming ones by date', () => {
    expect(reminders.map((r) => r.title)).toEqual(['Rent', 'Sami', 'Salary', 'Nour']);
  });

  it('flags overdue items and marks money coming in', () => {
    expect(reminders.map((r) => [r.title, r.overdue, r.income])).toEqual([
      ['Rent', true, false],
      ['Sami', true, false],
      ['Salary', false, true],
      ['Nour', false, true],
    ]);
  });

  it('leaves out paid dues, archived bills, far-off dues, settled and undated debts', () => {
    const titles = reminders.map((r) => r.title);
    expect(titles).not.toContain('Internet');
    expect(titles).not.toContain('Gym');
    expect(titles).not.toContain('Insurance');
    expect(titles).not.toContain('Later');
    expect(titles).not.toContain('Paid');
    expect(titles).not.toContain('Open');
  });

  it('stops listing overdue bill dues after the lookback window', () => {
    expect(reminders.map((r) => r.title)).not.toContain('Old bill');
  });
});

describe('pendingNotifications', () => {
  const reminders = upcomingReminders({ today: '2026-12-30', days: 3, bills, billPayments: payments, debts });

  it('skips reminders already notified today, but not ones notified on an earlier day', () => {
    const notifiedOn = {
      'bill:rent:2026-12-05': '2026-12-30',
      'debt:d2': '2026-12-29',
    };
    const pending = pendingNotifications(reminders, notifiedOn, '2026-12-30').map((r) => r.title);
    expect(pending).toEqual(['Sami', 'Salary', 'Nour']);
  });
});
