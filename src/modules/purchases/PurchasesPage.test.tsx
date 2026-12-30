import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { db } from '../../database/db';
import { createPurchase } from '../../database/repositories/purchases';
import { PurchasesPage } from './PurchasesPage';

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

function renderPage() {
  return render(
    <MemoryRouter>
      <PurchasesPage />
    </MemoryRouter>,
  );
}

describe('PurchasesPage', () => {
  it('lists planned purchases and asks for an account when there is none', async () => {
    await createPurchase({ name: 'Bike', priceMinor: 50000, currency: 'USD' });
    renderPage();

    expect(await screen.findByText('Bike')).toBeInTheDocument();
    expect(screen.getByText('مخطط')).toBeInTheDocument();
    expect(screen.getByText('أضف حساباً أولاً ليعرف المخطط رصيدك.')).toBeInTheDocument();
  });

  it('marks a purchase as bought and offers to reopen it', async () => {
    await createPurchase({ name: 'Phone', priceMinor: 90000, currency: 'USD' });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'تم الشراء' }));

    expect(await screen.findByRole('button', { name: 'إعادته إلى المخطط' })).toBeInTheDocument();
    expect((await db.purchases.toArray())[0].status).toBe('bought');
  });
});
