import { db } from '../db';
import { createAccount, getAccountBalances } from './accounts';
import { addDebtPayment, createDebt, deleteDebt, deleteDebtPayment, updateDebt } from './debts';

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

function bank(currency: string, initialBalanceMinor: number) {
  return { name: 'Bank', type: 'bank' as const, currency, initialBalanceMinor, color: '#000000', icon: 'landmark' };
}

async function balanceOf(accountId: string): Promise<number> {
  return (await getAccountBalances()).get(accountId) ?? Number.NaN;
}

describe('debts', () => {
  it('paying a debt I owe moves money out, in partial steps', async () => {
    const acc = await createAccount(bank('USD', 100000));
    const debt = await createDebt({ direction: 'owed_by_me', personName: 'Karim', amountMinor: 50000, currency: 'USD', originalDate: '2026-12-01' });

    await addDebtPayment({ debtId: debt.id, amountMinor: 20000, date: '2026-12-02', accountId: acc.id });
    expect(await balanceOf(acc.id)).toBe(80000);

    await expect(
      addDebtPayment({ debtId: debt.id, amountMinor: 40000, date: '2026-12-03', accountId: acc.id }),
    ).rejects.toMatchObject({ code: 'PAYMENT_EXCEEDS_REMAINING' });
  });

  it('receiving a repayment moves money in', async () => {
    const acc = await createAccount(bank('USD', 0));
    const debt = await createDebt({ direction: 'owed_to_me', personName: 'Lina', amountMinor: 30000, currency: 'USD', originalDate: '2026-12-01' });
    await addDebtPayment({ debtId: debt.id, amountMinor: 30000, date: '2026-12-05', accountId: acc.id });
    expect(await balanceOf(acc.id)).toBe(30000);
  });

  it('refuses to pay out more than the account holds', async () => {
    const acc = await createAccount(bank('USD', 1000));
    const debt = await createDebt({ direction: 'owed_by_me', personName: 'Omar', amountMinor: 5000, currency: 'USD', originalDate: '2026-12-01' });
    await expect(
      addDebtPayment({ debtId: debt.id, amountMinor: 2000, date: '2026-12-02', accountId: acc.id }),
    ).rejects.toMatchObject({ code: 'INSUFFICIENT_FUNDS' });
  });

  it('allows payments without an account, which do not change balances', async () => {
    const acc = await createAccount(bank('USD', 1000));
    const debt = await createDebt({ direction: 'owed_by_me', personName: 'Hana', amountMinor: 500, currency: 'USD', originalDate: '2026-12-01' });
    await addDebtPayment({ debtId: debt.id, amountMinor: 500, date: '2026-12-02', accountId: null });
    expect(await balanceOf(acc.id)).toBe(1000);
  });

  it('keeps payment history: a debt with payments cannot be deleted, and deleting a payment restores the balance', async () => {
    const acc = await createAccount(bank('USD', 10000));
    const debt = await createDebt({ direction: 'owed_by_me', personName: 'Yusuf', amountMinor: 4000, currency: 'USD', originalDate: '2026-12-01' });
    const pay = await addDebtPayment({ debtId: debt.id, amountMinor: 1000, date: '2026-12-02', accountId: acc.id });
    await expect(deleteDebt(debt.id)).rejects.toMatchObject({ code: 'DEBT_HAS_PAYMENTS' });

    await deleteDebtPayment(pay.id);
    expect(await balanceOf(acc.id)).toBe(10000);
    await deleteDebt(debt.id);
    expect(await db.debts.count()).toBe(0);
  });

  it('refuses an amount below what has already been paid, and due dates before the start date', async () => {
    const acc = await createAccount(bank('USD', 10000));
    const debt = await createDebt({ direction: 'owed_by_me', personName: 'Rami', amountMinor: 4000, currency: 'USD', originalDate: '2026-12-01' });
    await addDebtPayment({ debtId: debt.id, amountMinor: 3000, date: '2026-12-02', accountId: acc.id });
    await expect(updateDebt(debt.id, { amountMinor: 2000 })).rejects.toMatchObject({ code: 'AMOUNT_BELOW_PAID' });
    await expect(
      createDebt({ direction: 'owed_to_me', personName: 'Ali', amountMinor: 100, currency: 'USD', originalDate: '2026-12-10', dueDate: '2026-12-01' }),
    ).rejects.toMatchObject({ code: 'DUE_BEFORE_ORIGINAL' });
  });
});
