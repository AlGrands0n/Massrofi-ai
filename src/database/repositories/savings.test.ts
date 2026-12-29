import { db } from '../db';
import { createAccount, getAccountBalances } from './accounts';
import {
  addContribution,
  createSavingsGoal,
  deleteContribution,
  deleteSavingsGoal,
  updateContribution,
  updateSavingsGoal,
} from './savings';

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

function bank(name: string, currency: string, initialBalanceMinor: number) {
  return { name, type: 'bank' as const, currency, initialBalanceMinor, color: '#000000', icon: 'landmark' };
}

async function balanceOf(accountId: string): Promise<number> {
  return (await getAccountBalances()).get(accountId) ?? Number.NaN;
}

describe('savings contributions', () => {
  it('moves money from the account into the goal and back', async () => {
    const acc = await createAccount(bank('Bank', 'USD', 100000));
    const goal = await createSavingsGoal({ name: 'Car', targetMinor: 500000, currency: 'USD' });

    await addContribution({ goalId: goal.id, kind: 'deposit', amountMinor: 30000, accountId: acc.id, date: '2026-12-01' });
    expect(await balanceOf(acc.id)).toBe(70000);

    await addContribution({ goalId: goal.id, kind: 'withdrawal', amountMinor: 10000, accountId: acc.id, date: '2026-12-02' });
    expect(await balanceOf(acc.id)).toBe(80000);
  });

  it('refuses a withdrawal larger than what the goal holds', async () => {
    const acc = await createAccount(bank('Bank', 'USD', 100000));
    const goal = await createSavingsGoal({ name: 'Car', targetMinor: 500000, currency: 'USD' });
    await addContribution({ goalId: goal.id, kind: 'deposit', amountMinor: 20000, accountId: acc.id, date: '2026-12-01' });
    await expect(
      addContribution({ goalId: goal.id, kind: 'withdrawal', amountMinor: 25000, accountId: acc.id, date: '2026-12-02' }),
    ).rejects.toMatchObject({ code: 'WITHDRAWAL_EXCEEDS_SAVED' });
  });

  it('refuses a deposit the account cannot cover', async () => {
    const acc = await createAccount(bank('Bank', 'USD', 1000));
    const goal = await createSavingsGoal({ name: 'Phone', targetMinor: 50000, currency: 'USD' });
    await expect(
      addContribution({ goalId: goal.id, kind: 'deposit', amountMinor: 1001, accountId: acc.id, date: '2026-12-01' }),
    ).rejects.toMatchObject({ code: 'INSUFFICIENT_FUNDS' });
  });

  it('re-checks funds when a deposit is edited, without counting the old amount twice', async () => {
    const acc = await createAccount(bank('Bank', 'USD', 100000));
    const goal = await createSavingsGoal({ name: 'Trip', targetMinor: 500000, currency: 'USD' });
    const dep = await addContribution({ goalId: goal.id, kind: 'deposit', amountMinor: 30000, accountId: acc.id, date: '2026-12-01' });

    await updateContribution(dep.id, { amountMinor: 90000 });
    expect(await balanceOf(acc.id)).toBe(10000);

    await expect(updateContribution(dep.id, { amountMinor: 110000 })).rejects.toMatchObject({ code: 'INSUFFICIENT_FUNDS' });
    expect(await balanceOf(acc.id)).toBe(10000);
  });

  it('returns money to the account when a deposit is deleted', async () => {
    const acc = await createAccount(bank('Bank', 'USD', 100000));
    const goal = await createSavingsGoal({ name: 'Trip', targetMinor: 500000, currency: 'USD' });
    const dep = await addContribution({ goalId: goal.id, kind: 'deposit', amountMinor: 30000, accountId: acc.id, date: '2026-12-01' });
    await deleteContribution(dep.id);
    expect(await balanceOf(acc.id)).toBe(100000);
  });

  it('keeps goal and account currencies aligned', async () => {
    const syp = await createAccount(bank('SYP', 'SYP', 100000));
    const goal = await createSavingsGoal({ name: 'Car', targetMinor: 500000, currency: 'USD' });
    await expect(
      addContribution({ goalId: goal.id, kind: 'deposit', amountMinor: 100, accountId: syp.id, date: '2026-12-01' }),
    ).rejects.toMatchObject({ code: 'CURRENCY_MISMATCH' });
  });
});

describe('savings goal rules', () => {
  it('blocks deleting a goal that has contributions', async () => {
    const acc = await createAccount(bank('Bank', 'USD', 100000));
    const goal = await createSavingsGoal({ name: 'Car', targetMinor: 500000, currency: 'USD' });
    await addContribution({ goalId: goal.id, kind: 'deposit', amountMinor: 100, accountId: acc.id, date: '2026-12-01' });
    await expect(deleteSavingsGoal(goal.id)).rejects.toMatchObject({ code: 'GOAL_HAS_CONTRIBUTIONS' });
  });

  it('blocks cancelling a goal while money is still saved in it', async () => {
    const acc = await createAccount(bank('Bank', 'USD', 100000));
    const goal = await createSavingsGoal({ name: 'Car', targetMinor: 500000, currency: 'USD' });
    await addContribution({ goalId: goal.id, kind: 'deposit', amountMinor: 100, accountId: acc.id, date: '2026-12-01' });
    await expect(updateSavingsGoal(goal.id, { status: 'cancelled' })).rejects.toMatchObject({ code: 'GOAL_HAS_SAVINGS' });
  });

  it('rejects contributions to a cancelled goal', async () => {
    const acc = await createAccount(bank('Bank', 'USD', 100000));
    const goal = await createSavingsGoal({ name: 'Old', targetMinor: 500000, currency: 'USD' });
    await updateSavingsGoal(goal.id, { status: 'cancelled' });
    await expect(
      addContribution({ goalId: goal.id, kind: 'deposit', amountMinor: 100, accountId: acc.id, date: '2026-12-01' }),
    ).rejects.toMatchObject({ code: 'GOAL_NOT_ACTIVE' });
  });
});
