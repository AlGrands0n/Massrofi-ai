import { db } from '../db';
import { createPurchase, deletePurchase, listPurchases, setPurchaseStatus } from './purchases';

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('purchases', () => {
  it('creates a planned purchase with a trimmed name', async () => {
    const purchase = await createPurchase({ name: '  Laptop  ', priceMinor: 120000, currency: 'USD' });
    expect(purchase).toMatchObject({
      name: 'Laptop',
      priceMinor: 120000,
      currency: 'USD',
      targetDate: null,
      notes: '',
      status: 'planned',
    });
    expect(await listPurchases()).toHaveLength(1);
  });

  it('keeps an optional target date', async () => {
    const purchase = await createPurchase({
      name: 'Bike',
      priceMinor: 50000,
      currency: 'SYP',
      targetDate: '2027-06-30',
    });
    expect(purchase.targetDate).toBe('2027-06-30');
  });

  it('rejects invalid input', async () => {
    await expect(createPurchase({ name: '   ', priceMinor: 100, currency: 'USD' })).rejects.toMatchObject({
      code: 'NAME_REQUIRED',
    });
    await expect(createPurchase({ name: 'X', priceMinor: 0, currency: 'USD' })).rejects.toMatchObject({
      code: 'AMOUNT_INVALID',
    });
    await expect(createPurchase({ name: 'X', priceMinor: 1.5, currency: 'USD' })).rejects.toMatchObject({
      code: 'AMOUNT_INVALID',
    });
    await expect(
      createPurchase({ name: 'X', priceMinor: 100, currency: 'USD', targetDate: '2027-02-30' }),
    ).rejects.toMatchObject({ code: 'DATE_INVALID' });
    await expect(createPurchase({ name: 'X', priceMinor: 100, currency: 'XXX' })).rejects.toMatchObject({
      code: 'CURRENCY_UNSUPPORTED',
    });
    expect(await listPurchases()).toHaveLength(0);
  });

  it('marks a purchase bought and can reopen it', async () => {
    const purchase = await createPurchase({ name: 'Phone', priceMinor: 90000, currency: 'USD' });
    const bought = await setPurchaseStatus(purchase.id, 'bought');
    expect(bought.status).toBe('bought');
    const reopened = await setPurchaseStatus(purchase.id, 'planned');
    expect(reopened.status).toBe('planned');
  });

  it('deletes a purchase, and reports unknown ids', async () => {
    const purchase = await createPurchase({ name: 'Chair', priceMinor: 20000, currency: 'USD' });
    await deletePurchase(purchase.id);
    expect(await listPurchases()).toHaveLength(0);

    await expect(deletePurchase(purchase.id)).rejects.toMatchObject({ code: 'PURCHASE_NOT_FOUND' });
    await expect(setPurchaseStatus(purchase.id, 'bought')).rejects.toMatchObject({ code: 'PURCHASE_NOT_FOUND' });
  });
});
