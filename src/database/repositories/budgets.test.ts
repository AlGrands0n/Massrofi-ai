import { db } from '../db';
import { ensureDefaultCategories, listCategories } from './categories';
import { createBudget, listBudgets, updateBudget } from './budgets';

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  await ensureDefaultCategories();
});

const base = {
  name: 'Food',
  amountMinor: 50000,
  currency: 'USD',
  periodKind: 'monthly' as const,
  startDate: '2026-12-01',
};

describe('budgets', () => {
  it('creates a category budget with default alert thresholds', async () => {
    const food = (await listCategories('expense')).find((c) => c.key === 'food')!;
    const budget = await createBudget({ ...base, categoryId: food.id });
    expect(budget.thresholds).toEqual([50, 75, 90, 100]);
    expect(budget.categoryId).toBe(food.id);
    expect(budget.rolloverEnabled).toBe(false);
  });

  it('rejects a category budget that points at an income category', async () => {
    const salary = (await listCategories('income')).find((c) => c.key === 'salary')!;
    await expect(createBudget({ ...base, categoryId: salary.id })).rejects.toMatchObject({ code: 'CATEGORY_TYPE_MISMATCH' });
  });

  it('rejects invalid thresholds', async () => {
    await expect(createBudget({ ...base, thresholds: [] })).rejects.toMatchObject({ code: 'THRESHOLD_INVALID' });
    await expect(createBudget({ ...base, thresholds: [0, 50] })).rejects.toMatchObject({ code: 'THRESHOLD_INVALID' });
    await expect(createBudget({ ...base, thresholds: [50.5] })).rejects.toMatchObject({ code: 'THRESHOLD_INVALID' });
  });

  it('requires a valid end date for custom periods and forbids rollover on them', async () => {
    await expect(createBudget({ ...base, periodKind: 'custom' })).rejects.toMatchObject({ code: 'BUDGET_RANGE_INVALID' });
    await expect(
      createBudget({ ...base, periodKind: 'custom', endDate: '2026-11-01' }),
    ).rejects.toMatchObject({ code: 'BUDGET_RANGE_INVALID' });
    await expect(
      createBudget({ ...base, periodKind: 'custom', endDate: '2026-12-10', rolloverEnabled: true }),
    ).rejects.toMatchObject({ code: 'ROLLOVER_NOT_FOR_CUSTOM' });
  });

  it('updates thresholds and archives without deleting', async () => {
    const budget = await createBudget(base);
    const updated = await updateBudget(budget.id, { thresholds: [80, 60, 60] });
    expect(updated.thresholds).toEqual([60, 80]);

    await updateBudget(budget.id, { archived: true });
    expect((await listBudgets()).length).toBe(0);
    expect((await listBudgets(true)).length).toBe(1);
  });
});
