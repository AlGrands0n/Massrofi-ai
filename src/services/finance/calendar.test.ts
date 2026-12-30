import type { Bill, BillPayment, Transaction } from '../../types/finance';
import { newId } from '../../utils/id';
import { eventsByDay, monthGrid, type CalendarSources } from './calendar';

const stamp = '2026-12-01T00:00:00.000Z';

function bill(partial: Partial<Bill> & Pick<Bill, 'id' | 'name' | 'firstDueDate'>): Bill {
  return {
    kind: 'expense',
    amountMinor: 50000,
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

function tx(partial: Partial<Transaction> & Pick<Transaction, 'id' | 'type' | 'amountMinor' | 'date'>): Transaction {
  return {
    currency: 'USD',
    accountId: 'a',
    categoryId: 'c',
    description: '',
    paymentMethod: '',
    notes: '',
    tags: [],
    createdAt: stamp,
    updatedAt: stamp,
    ...partial,
  };
}

describe('monthGrid', () => {
  it('pads the first week to the chosen first day of the week (Sunday)', () => {
    // 1 December 2026 is a Tuesday.
    const weeks = monthGrid('2026-12', 0);
    expect(weeks).toHaveLength(5);
    expect(weeks[0]).toEqual([null, null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']);
    expect(weeks[4]).toEqual(['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', null, null]);
  });

  it('starts the week on Saturday when asked', () => {
    const weeks = monthGrid('2026-12', 6);
    expect(weeks[0]).toEqual([null, null, null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']);
    expect(weeks.flat().filter((d) => d !== null)).toHaveLength(31);
  });
});

describe('eventsByDay', () => {
  const sources: CalendarSources = {
    bills: [
      bill({ id: 'rent', name: 'Rent', firstDueDate: '2026-11-05' }),
      bill({ id: 'salary', name: 'Salary', kind: 'income', firstDueDate: '2026-12-28', amountMinor: 300000 }),
      bill({ id: 'gym', name: 'Old gym', firstDueDate: '2026-12-10', archived: true }),
    ],
    billPayments: [
      {
        id: 'rent|2026-12-05',
        billId: 'rent',
        dueDate: '2026-12-05',
        paidOn: '2026-12-04',
        transactionId: 't-rent',
        createdAt: stamp,
      } satisfies BillPayment,
    ],
    debts: [
      { id: 'd1', direction: 'owed_by_me', dueDate: '2026-12-20', remainingMinor: 10000, currency: 'USD' },
      { id: 'd2', direction: 'owed_to_me', dueDate: '2026-12-22', remainingMinor: 0, currency: 'USD' },
      { id: 'd3', direction: 'owed_to_me', dueDate: '2027-01-02', remainingMinor: 5000, currency: 'USD' },
    ],
    transactions: [
      tx({ id: 't-rent', type: 'expense', amountMinor: 50000, date: '2026-12-04', description: 'Rent' }),
      tx({ id: 't-food', type: 'expense', amountMinor: 1200, date: '2026-12-10', description: 'Groceries' }),
      tx({ id: 't-old', type: 'income', amountMinor: 900, date: '2026-11-30', description: 'Earlier' }),
    ],
  };
  const events = eventsByDay(sources, '2026-12', '2026-12-30');

  it('places a bill on its due date with its state', () => {
    const rent = events.get('2026-12-05')?.[0];
    expect(rent).toMatchObject({ kind: 'bill', name: 'Rent', state: 'paid', income: false });

    const salary = events.get('2026-12-28')?.[0];
    expect(salary).toMatchObject({ kind: 'bill', name: 'Salary', state: 'overdue', income: true });
  });

  it('shows open debts on their due date and leaves out settled or later ones', () => {
    expect(events.get('2026-12-20')?.map((e) => e.kind)).toEqual(['debt']);
    expect(events.get('2026-12-22')).toBeUndefined();
    expect(events.has('2027-01-02')).toBe(false);
  });

  it('shows transactions, but not the one created by paying a bill, which would count twice', () => {
    expect(events.get('2026-12-10')).toEqual([
      expect.objectContaining({ kind: 'transaction', description: 'Groceries', amountMinor: 1200 }),
    ]);
    expect(events.has('2026-12-04')).toBe(false);
  });

  it('never shows archived bills or transactions from other months', () => {
    const all = [...events.values()].flat();
    expect(all.some((e) => e.kind === 'bill' && e.name === 'Old gym')).toBe(false);
    expect(all.some((e) => e.kind === 'transaction' && e.description === 'Earlier')).toBe(false);
  });
});
