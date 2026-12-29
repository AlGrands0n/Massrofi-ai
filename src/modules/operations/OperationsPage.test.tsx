import { fireEvent, render, screen } from '@testing-library/react';
import { db } from '../../database/db';
import { createAccount } from '../../database/repositories/accounts';
import { ensureDefaultCategories, listCategories } from '../../database/repositories/categories';
import { createTransaction } from '../../database/repositories/transactions';
import { OperationsPage } from './OperationsPage';

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  await ensureDefaultCategories();
});

describe('OperationsPage search', () => {
  it('narrows the list as the search text changes, and says so when nothing matches', async () => {
    const account = await createAccount({
      name: 'Bank',
      type: 'bank',
      currency: 'USD',
      initialBalanceMinor: 100000,
      color: '#2563eb',
      icon: 'wallet',
    });
    const food = (await listCategories('expense'))[0];
    await createTransaction({
      type: 'expense',
      amountMinor: 500,
      currency: 'USD',
      accountId: account.id,
      categoryId: food.id,
      description: 'Morning coffee',
      date: '2026-12-10',
    });
    await createTransaction({
      type: 'expense',
      amountMinor: 900,
      currency: 'USD',
      accountId: account.id,
      categoryId: food.id,
      description: 'Bus ticket',
      date: '2026-12-11',
    });

    render(<OperationsPage />);
    expect(await screen.findByText('Morning coffee')).toBeInTheDocument();
    expect(screen.getByText('Bus ticket')).toBeInTheDocument();

    const search = screen.getByPlaceholderText('ابحث في الوصف والملاحظات والوسوم…');
    fireEvent.change(search, { target: { value: 'coffee' } });
    expect(screen.getByText('Morning coffee')).toBeInTheDocument();
    expect(screen.queryByText('Bus ticket')).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'no such thing' } });
    expect(screen.getByText('لا توجد عمليات تطابق هذه التصفية.')).toBeInTheDocument();
  });
});
