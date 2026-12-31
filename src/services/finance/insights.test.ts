import type { Bill, BillPayment, Transaction } from '../../types/finance';
import { newId } from '../../utils/id';
import { dailyVariableSpend, forecastMonthEnd, unpaidBillTotals } from './insights';

const stamp = '2026-12-01T00:00:00.000Z';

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
    createdAt: stamp,
    updatedAt: stamp,
    ...partial,
  };
}

function bill(partial: Partial<Bill> & Pick<Bill, 'id' | 'name' | 'firstDueDate' | 'amountMinor'>): Bill {
  return {
    kind: 'expense',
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

describe('dailyVariableSpend', () => {
  it('averages the last 30 days over 30, leaving out bill payments, today and other currencies', () => {
    const rows = [
      tx({ type: 'expense', amountMinor: 3000, date: '2026-12-01' }),
      tx({ type: 'expense', amountMinor: 6000, date: '2026-12-29' }),
      tx({ type: 'expense', amountMinor: 9999, date: '2026-11-29' }),
      tx({ type: 'expense', amountMinor: 500, date: '2026-12-30' }),
      tx({ id: 'bill-tx', type: 'expense', amountMinor: 1000, date: '2026-12-15' }),
      tx({ type: 'expense', amountMinor: 5000, date: '2026-12-10', currency: 'SYP' }),
      tx({ type: 'income', amountMinor: 80000, date: '2026-12-10' }),
    ];
    // (3000 + 6000) / 30 = 300
    expect(dailyVariableSpend(rows, 'USD', '2026-12-30', new Set(['bill-tx']))).toBe(300);
  });
});

describe('unpaidBillTotals', () => {
  const bills = [
    bill({ id: 'salary', name: 'Salary', kind: 'income', amountMinor: 50000, firstDueDate: '2026-12-28' }),
    bill({ id: 'rent', name: 'Rent', amountMinor: 80000, firstDueDate: '2026-12-05' }),
    bill({ id: 'internet', name: 'Internet', amountMinor: 3000, firstDueDate: '2026-12-10' }),
    bill({ id: 'gym', name: 'Gym', amountMinor: 9000, firstDueDate: '2026-12-02', archived: true }),
    bill({ id: 'syp', name: 'Other', amountMinor: 9000, firstDueDate: '2026-12-03', currency: 'SYP' }),
  ];
  const payments: BillPayment[] = [
    { id: 'rent|2026-12-05', billId: 'rent', dueDate: '2026-12-05', paidOn: '2026-12-05', transactionId: 't', createdAt: stamp },
  ];

  it('counts unpaid income and expense dues in the window, ignoring paid, archived and other-currency bills', () => {
    expect(unpaidBillTotals(bills, payments, 'USD', '2026-12-01', '2026-12-31')).toEqual({
      incomeMinor: 50000,
      expenseMinor: 3000,
    });
  });
});

describe('forecastMonthEnd', () => {
  it('projects the balance from income and bills still due and the daily spending left', () => {
    const forecast = forecastMonthEnd({
      today: '2026-12-30',
      monthEnd: '2026-12-31',
      balanceMinor: 100000,
      upcomingIncomeMinor: 20000,
      upcomingBillsMinor: 15000,
      dailySpendMinor: 300,
    });
    expect(forecast).toEqual({
      remainingDays: 1,
      balanceMinor: 100000,
      incomeMinor: 20000,
      billsMinor: 15000,
      spendMinor: 300,
      endBalanceMinor: 104700,
    });
  });

  it('has no days left on the last day of the month', () => {
    const forecast = forecastMonthEnd({
      today: '2026-12-31',
      monthEnd: '2026-12-31',
      balanceMinor: 100000,
      upcomingIncomeMinor: 0,
      upcomingBillsMinor: 0,
      dailySpendMinor: 300,
    });
    expect(forecast.remainingDays).toBe(0);
    expect(forecast.endBalanceMinor).toBe(100000);
  });
});
