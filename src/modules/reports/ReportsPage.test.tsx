import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { db } from '../../database/db';
import { createAccount } from '../../database/repositories/accounts';
import { todayIso } from '../../utils/date';
import { ReportsPage } from './ReportsPage';

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

function renderPage() {
  return render(
    <MemoryRouter>
      <ReportsPage />
    </MemoryRouter>,
  );
}

describe('ReportsPage', () => {
  it('shows the empty state when there is nothing to report', async () => {
    renderPage();

    expect(await screen.findByText('لا توجد عمليات في هذه الفترة.')).toBeInTheDocument();
  });

  it('shows the summary, the month-end forecast and the export actions once there is data', async () => {
    const account = await createAccount({
      name: 'Cash',
      type: 'cash_wallet',
      currency: 'USD',
      initialBalanceMinor: 0,
      color: '#10b981',
      icon: 'wallet',
    });
    await db.transactions.add({
      id: 'expense-1',
      type: 'expense',
      amountMinor: 1250,
      currency: 'USD',
      accountId: account.id,
      categoryId: 'none',
      description: 'Lunch',
      date: todayIso(),
      paymentMethod: '',
      notes: '',
      tags: [],
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });
    renderPage();

    expect(await screen.findByRole('heading', { name: 'الملخص' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'تقدير نهاية الشهر' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'PDF (طباعة)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'ملف Excel (.xlsx)' })).toBeInTheDocument();
  });
});
