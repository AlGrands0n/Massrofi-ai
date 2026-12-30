import { db } from '../db';
import { archiveAccount, createAccount, getAccountBalances } from './accounts';
import { createBill, deleteBill, listBillPayments, listBills, payOccurrence, unpayOccurrence, updateBill, type NewBillInput } from './bills';
import { ensureDefaultCategories, listCategories } from './categories';
import { deleteTransaction, listTransactions } from './transactions';

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  await ensureDefaultCategories();
});

const accountInput = (name: string, initialBalanceMinor: number) => ({
  name,
  type: 'bank' as const,
  currency: 'USD',
  initialBalanceMinor,
  color: '#2563eb',
  icon: 'wallet',
});

const billInput = (overrides: Partial<NewBillInput>): NewBillInput => ({
  name: 'Electricity',
  amountMinor: 4500,
  accountId: '',
  categoryId: '',
  frequency: 'monthly',
  firstDueDate: '2026-01-15',
  endDate: null,
  ...overrides,
});

describe('bills', () => {
  it('rejects a non-expense category, an end date before the first due date, and an archived account', async () => {
    const bank = await createAccount(accountInput('Bank', 100000));
    const salary = (await listCategories('income'))[0];
    const food = (await listCategories('expense'))[0];

    await expect(createBill(billInput({ accountId: bank.id, categoryId: salary.id }))).rejects.toMatchObject({
      code: 'CATEGORY_TYPE_MISMATCH',
    });
    await expect(
      createBill(billInput({ accountId: bank.id, categoryId: food.id, endDate: '2026-01-01' })),
    ).rejects.toMatchObject({ code: 'BILL_RANGE_INVALID' });

    await archiveAccount(bank.id);
    await expect(createBill(billInput({ accountId: bank.id, categoryId: food.id }))).rejects.toMatchObject({
      code: 'ACCOUNT_ARCHIVED',
    });
  });

  it('pays a due date once, recording an expense on the bill account', async () => {
    const bank = await createAccount(accountInput('Bank', 100000));
    const food = (await listCategories('expense'))[0];
    const bill = await createBill(billInput({ accountId: bank.id, categoryId: food.id }));

    await payOccurrence(bill.id, '2026-02-15', '2026-02-14');

    const transactions = await listTransactions();
    expect(transactions).toHaveLength(1);
    expect(transactions[0]).toMatchObject({
      type: 'expense',
      amountMinor: 4500,
      accountId: bank.id,
      date: '2026-02-14',
      description: 'Electricity',
    });
    expect((await getAccountBalances()).get(bank.id)).toBe(95500);

    await expect(payOccurrence(bill.id, '2026-02-15', '2026-02-15')).rejects.toMatchObject({ code: 'BILL_ALREADY_PAID' });
    expect(await listBillPayments()).toHaveLength(1);
  });

  it('refuses a date that is not one of the bill’s due dates', async () => {
    const bank = await createAccount(accountInput('Bank', 100000));
    const food = (await listCategories('expense'))[0];
    const bill = await createBill(billInput({ accountId: bank.id, categoryId: food.id }));

    await expect(payOccurrence(bill.id, '2026-02-16', '2026-02-16')).rejects.toMatchObject({
      code: 'BILL_OCCURRENCE_INVALID',
    });
  });

  it('undoes a payment together with its expense', async () => {
    const bank = await createAccount(accountInput('Bank', 100000));
    const food = (await listCategories('expense'))[0];
    const bill = await createBill(billInput({ accountId: bank.id, categoryId: food.id }));
    await payOccurrence(bill.id, '2026-02-15', '2026-02-14');

    await unpayOccurrence(bill.id, '2026-02-15');

    expect(await listTransactions()).toHaveLength(0);
    expect(await listBillPayments()).toHaveLength(0);
    expect((await getAccountBalances()).get(bank.id)).toBe(100000);
    await expect(unpayOccurrence(bill.id, '2026-02-15')).rejects.toMatchObject({ code: 'BILL_NOT_PAID' });
  });

  it('blocks deleting a transaction that a bill payment owns', async () => {
    const bank = await createAccount(accountInput('Bank', 100000));
    const food = (await listCategories('expense'))[0];
    const bill = await createBill(billInput({ accountId: bank.id, categoryId: food.id }));
    await payOccurrence(bill.id, '2026-02-15', '2026-02-14');

    const [expense] = await listTransactions();
    await expect(deleteTransaction(expense.id)).rejects.toMatchObject({ code: 'TRANSACTION_LINKED_TO_BILL' });
    expect(await listTransactions()).toHaveLength(1);
  });

  it('locks the schedule and account once paid, but still allows amount changes', async () => {
    const bank = await createAccount(accountInput('Bank', 100000));
    const food = (await listCategories('expense'))[0];
    const bill = await createBill(billInput({ accountId: bank.id, categoryId: food.id }));
    await payOccurrence(bill.id, '2026-02-15', '2026-02-14');

    await expect(updateBill(bill.id, { firstDueDate: '2026-03-01' })).rejects.toMatchObject({ code: 'BILL_HAS_PAYMENTS' });
    await expect(deleteBill(bill.id)).rejects.toMatchObject({ code: 'BILL_HAS_PAYMENTS' });

    const changed = await updateBill(bill.id, { amountMinor: 5000 });
    expect(changed.amountMinor).toBe(5000);
  });

  it('deletes an unpaid bill, and stops payments on an archived one', async () => {
    const bank = await createAccount(accountInput('Bank', 100000));
    const food = (await listCategories('expense'))[0];
    const kept = await createBill(billInput({ name: 'Internet', accountId: bank.id, categoryId: food.id }));
    const other = await createBill(billInput({ name: 'Water', accountId: bank.id, categoryId: food.id }));

    await deleteBill(other.id);
    expect((await listBills()).map((b) => b.id)).toEqual([kept.id]);

    await updateBill(kept.id, { archived: true });
    await expect(payOccurrence(kept.id, '2026-01-15', '2026-01-15')).rejects.toMatchObject({ code: 'BILL_ARCHIVED' });
  });

  it('records a receipt as income that raises the balance, and needs an income category', async () => {
    const bank = await createAccount(accountInput('Bank', 100000));
    const expense = (await listCategories('expense'))[0];
    const income = (await listCategories('income'))[0];

    await expect(createBill(billInput({ kind: 'income', accountId: bank.id, categoryId: expense.id }))).rejects.toMatchObject({
      code: 'CATEGORY_TYPE_MISMATCH',
    });

    const salary = await createBill(
      billInput({ name: 'Salary', kind: 'income', accountId: bank.id, categoryId: income.id, amountMinor: 250000 }),
    );
    expect(salary.kind).toBe('income');
    await payOccurrence(salary.id, '2026-02-15', '2026-02-15');

    const [received] = await listTransactions();
    expect(received).toMatchObject({ type: 'income', amountMinor: 250000, description: 'Salary' });
    expect((await getAccountBalances()).get(bank.id)).toBe(350000);
  });
});
