import { fireEvent, render, screen } from '@testing-library/react';
import { db } from '../../database/db';
import { createBudget } from '../../database/repositories/budgets';
import { BudgetPage } from './BudgetPage';

beforeEach(async () => {
  await db.budgets.clear();
});

describe('BudgetPage', () => {
  it('shows the empty state when no budgets exist', async () => {
    render(<BudgetPage />);
    expect(await screen.findByText(/لا توجد ميزانيات بعد/)).toBeInTheDocument();
  });

  it('lists a saved budget with its usage bar at zero before any spending', async () => {
    await createBudget({
      name: 'Groceries plan',
      amountMinor: 100000,
      currency: 'USD',
      periodKind: 'monthly',
      startDate: '2026-12-01',
    });
    render(<BudgetPage />);
    expect(await screen.findByText('Groceries plan')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  });

  it('edits a budget in place and shows the saved name', async () => {
    await createBudget({
      name: 'Groceries plan',
      amountMinor: 100000,
      currency: 'USD',
      periodKind: 'monthly',
      startDate: '2026-12-01',
    });
    render(<BudgetPage />);
    expect(await screen.findByText('Groceries plan')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'تعديل' }));
    const nameInput = screen.getByDisplayValue('Groceries plan');
    fireEvent.change(nameInput, { target: { value: 'Groceries updated' } });
    fireEvent.click(screen.getByRole('button', { name: 'حفظ' }));

    expect(await screen.findByText('Groceries updated')).toBeInTheDocument();
    expect(screen.queryByText('Groceries plan')).not.toBeInTheDocument();
  });
});
