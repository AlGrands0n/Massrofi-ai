import { render, screen } from '@testing-library/react';
import { db } from '../../database/db';
import { createAccount } from '../../database/repositories/accounts';
import { createBill } from '../../database/repositories/bills';
import { ensureDefaultCategories, listCategories } from '../../database/repositories/categories';
import { todayIso } from '../../utils/date';
import { BillsPage } from './BillsPage';

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  await ensureDefaultCategories();
});

describe('BillsPage', () => {
  it('shows a bill due today as due, and lists it under all bills', async () => {
    const account = await createAccount({
      name: 'Bank',
      type: 'bank',
      currency: 'USD',
      initialBalanceMinor: 100000,
      color: '#2563eb',
      icon: 'wallet',
    });
    const food = (await listCategories('expense'))[0];
    await createBill({
      name: 'Electricity',
      amountMinor: 4500,
      accountId: account.id,
      categoryId: food.id,
      frequency: 'monthly',
      firstDueDate: todayIso(),
      endDate: null,
    });

    render(<BillsPage />);

    // The due-date list and the bill card both show the name. The next monthly due date falls
    // inside the 31-day window too, so the list can show it again: assert at least two matches.
    const matches = await screen.findAllByText('Electricity');
    expect(matches.length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('مستحقة اليوم')).toBeInTheDocument();
  });
});
