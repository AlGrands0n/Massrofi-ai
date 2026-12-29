import { db } from '../db';
import type { Category, TransactionType } from '../../types/finance';
import { createAccount, getAccountBalances, archiveAccount } from './accounts';
import { ensureDefaultCategories, listCategories, deleteCategory, createCategory, updateCategory } from './categories';
import { createTransaction, updateTransaction, deleteTransaction, listTransactions } from './transactions';
import { createTransfer } from './transfers';

async function categoryByKey(kind: TransactionType, key: string): Promise<Category> {
  const found = (await db.categories.toArray()).find((c) => c.kind === kind && c.key === key);
  if (!found) throw new Error(`missing default category ${kind}/${key}`);
  return found;
}

function accountInput(name: string, currency: string, initialBalanceMinor: number) {
  return { name, type: 'cash_wallet' as const, currency, initialBalanceMinor, color: '#000000', icon: 'wallet' };
}

function txInput(overrides: Partial<Parameters<typeof createTransaction>[0]>) {
  return {
    type: 'expense' as const,
    amountMinor: 1000,
    currency: 'USD',
    accountId: '',
    categoryId: '',
    description: 'test',
    date: '2026-12-01',
    ...overrides,
  };
}

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  await ensureDefaultCategories();
});

describe('default categories', () => {
  it('seeds the built-in categories once', async () => {
    expect(await ensureDefaultCategories()).toBe(0);
    expect((await listCategories('expense')).length).toBe(16);
    expect((await listCategories('income')).length).toBe(8);
  });
});

describe('balances', () => {
  it('derives balances from income, expenses, edits and transfers', async () => {
    const cash = await createAccount(accountInput('Cash', 'USD', 10000));
    const bank = await createAccount(accountInput('Bank', 'USD', 0));
    const salary = await categoryByKey('income', 'salary');
    const food = await categoryByKey('expense', 'food');

    await createTransaction(txInput({ type: 'income', amountMinor: 50000, accountId: cash.id, categoryId: salary.id, description: 'Salary' }));
    const lunch = await createTransaction(txInput({ amountMinor: 2550, accountId: cash.id, categoryId: food.id, description: 'Lunch' }));
    await createTransfer({ fromAccountId: cash.id, toAccountId: bank.id, fromAmountMinor: 20000, date: '2026-12-03' });

    let balances = await getAccountBalances();
    expect(balances.get(cash.id)).toBe(10000 + 50000 - 2550 - 20000);
    expect(balances.get(bank.id)).toBe(20000);

    await updateTransaction(lunch.id, { amountMinor: 3000 });
    balances = await getAccountBalances();
    expect(balances.get(cash.id)).toBe(10000 + 50000 - 3000 - 20000);

    await deleteTransaction(lunch.id);
    balances = await getAccountBalances();
    expect(balances.get(cash.id)).toBe(10000 + 50000 - 20000);
  });

  it('keeps archived accounts visible in the balance snapshot', async () => {
    const acc = await createAccount(accountInput('Old', 'USD', 500));
    await archiveAccount(acc.id);
    expect((await getAccountBalances()).get(acc.id)).toBe(500);
  });
});

describe('transaction validation', () => {
  it('rejects a currency that differs from the account currency', async () => {
    const cash = await createAccount(accountInput('Cash', 'USD', 0));
    const food = await categoryByKey('expense', 'food');
    await expect(
      createTransaction(txInput({ currency: 'SYP', accountId: cash.id, categoryId: food.id })),
    ).rejects.toMatchObject({ code: 'CURRENCY_MISMATCH' });
  });

  it('rejects a category whose kind does not match the transaction type', async () => {
    const cash = await createAccount(accountInput('Cash', 'USD', 0));
    const salary = await categoryByKey('income', 'salary');
    await expect(
      createTransaction(txInput({ type: 'expense', accountId: cash.id, categoryId: salary.id })),
    ).rejects.toMatchObject({ code: 'CATEGORY_TYPE_MISMATCH' });
  });

  it('rejects zero, negative and non-integer amounts', async () => {
    const cash = await createAccount(accountInput('Cash', 'USD', 0));
    const food = await categoryByKey('expense', 'food');
    for (const amountMinor of [0, -5, 1.5]) {
      await expect(
        createTransaction(txInput({ amountMinor, accountId: cash.id, categoryId: food.id })),
      ).rejects.toMatchObject({ code: 'AMOUNT_INVALID' });
    }
  });

  it('rejects invalid calendar dates', async () => {
    const cash = await createAccount(accountInput('Cash', 'USD', 0));
    const food = await categoryByKey('expense', 'food');
    await expect(
      createTransaction(txInput({ date: '2026-02-30', accountId: cash.id, categoryId: food.id })),
    ).rejects.toMatchObject({ code: 'DATE_INVALID' });
  });

  it('lists transactions newest first', async () => {
    const cash = await createAccount(accountInput('Cash', 'USD', 0));
    const food = await categoryByKey('expense', 'food');
    await createTransaction(txInput({ date: '2026-12-01', accountId: cash.id, categoryId: food.id }));
    await createTransaction(txInput({ date: '2026-12-05', accountId: cash.id, categoryId: food.id }));
    const rows = await listTransactions();
    expect(rows.map((r) => r.date)).toEqual(['2026-12-05', '2026-12-01']);
  });
});

describe('category deletion', () => {
  it('refuses to delete a category that is used by a transaction', async () => {
    const cash = await createAccount(accountInput('Cash', 'USD', 0));
    const food = await categoryByKey('expense', 'food');
    await createTransaction(txInput({ accountId: cash.id, categoryId: food.id }));
    await expect(deleteCategory(food.id)).rejects.toMatchObject({ code: 'CATEGORY_IN_USE' });
  });

  it('deletes an unused category', async () => {
    const bonuses = await categoryByKey('income', 'bonuses');
    await deleteCategory(bonuses.id);
    expect((await listCategories('income')).some((c) => c.id === bonuses.id)).toBe(false);
  });
});

describe('category editing', () => {
  it('renames custom categories but keeps built-in names translated by key', async () => {
    const custom = await createCategory({ name: '  Coffee  ', kind: 'expense', color: '#000000', icon: 'coffee' });
    expect(custom.name).toBe('Coffee');
    const renamed = await updateCategory(custom.id, { name: 'Cafes', color: '#111111' });
    expect(renamed.name).toBe('Cafes');
    expect(renamed.color).toBe('#111111');

    const food = await categoryByKey('expense', 'food');
    const updated = await updateCategory(food.id, { name: 'Changed', color: '#222222' });
    expect(updated.name).toBe('Food and Drinks');
    expect(updated.color).toBe('#222222');
  });

  it('archives and restores a category without deleting it', async () => {
    const food = await categoryByKey('expense', 'food');
    await updateCategory(food.id, { archived: true });
    expect((await listCategories('expense')).some((c) => c.id === food.id)).toBe(false);
    await updateCategory(food.id, { archived: false });
    expect((await listCategories('expense')).some((c) => c.id === food.id)).toBe(true);
  });

  it('rejects an empty name for a custom category', async () => {
    const custom = await createCategory({ name: 'X', kind: 'income', color: '#000000', icon: 'tag' });
    await expect(updateCategory(custom.id, { name: '   ' })).rejects.toMatchObject({ code: 'NAME_REQUIRED' });
  });
});

describe('transfers', () => {
  it('rejects transfers between the same account and non-positive amounts', async () => {
    const cash = await createAccount(accountInput('Cash', 'USD', 1000));
    await expect(
      createTransfer({ fromAccountId: cash.id, toAccountId: cash.id, fromAmountMinor: 100, date: '2026-12-01' }),
    ).rejects.toMatchObject({ code: 'SAME_ACCOUNT' });
    await expect(
      createTransfer({ fromAccountId: cash.id, toAccountId: cash.id, fromAmountMinor: 0, date: '2026-12-01' }),
    ).rejects.toMatchObject({ code: 'SAME_ACCOUNT' });
  });

  it('requires a rate for cross-currency transfers and converts with it', async () => {
    const usd = await createAccount(accountInput('USD cash', 'USD', 10000));
    const syp = await createAccount(accountInput('SYP cash', 'SYP', 0));

    await expect(
      createTransfer({ fromAccountId: usd.id, toAccountId: syp.id, fromAmountMinor: 10000, date: '2026-12-01' }),
    ).rejects.toMatchObject({ code: 'RATE_REQUIRED' });

    const transfer = await createTransfer({
      fromAccountId: usd.id,
      toAccountId: syp.id,
      fromAmountMinor: 10000,
      date: '2026-12-01',
      rate: '12500',
    });
    expect(transfer.toAmountMinor).toBe(125000000);
    expect(transfer.rate).toBe('12500');

    const balances = await getAccountBalances();
    expect(balances.get(usd.id)).toBe(0);
    expect(balances.get(syp.id)).toBe(125000000);
  });

  it('refuses transfers involving an archived account', async () => {
    const a = await createAccount(accountInput('A', 'USD', 1000));
    const b = await createAccount(accountInput('B', 'USD', 0));
    await archiveAccount(b.id);
    await expect(
      createTransfer({ fromAccountId: a.id, toAccountId: b.id, fromAmountMinor: 100, date: '2026-12-01' }),
    ).rejects.toMatchObject({ code: 'ACCOUNT_ARCHIVED' });
  });
});
