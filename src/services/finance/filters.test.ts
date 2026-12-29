import type { Transaction, Transfer } from '../../types/finance';
import { NO_FILTERS, hasActiveFilters, normalizeText, transactionMatches, transferMatches } from './filters';

const tx = (overrides: Partial<Transaction> = {}): Transaction => ({
  id: 'tx1',
  type: 'expense',
  amountMinor: 1000,
  currency: 'USD',
  accountId: 'acc-bank',
  categoryId: 'cat-food',
  description: 'Morning coffee',
  date: '2026-12-10',
  paymentMethod: '',
  notes: '',
  tags: [],
  createdAt: '2026-12-10T00:00:00.000Z',
  updatedAt: '2026-12-10T00:00:00.000Z',
  ...overrides,
});

const transfer = (overrides: Partial<Transfer> = {}): Transfer => ({
  id: 'tr1',
  fromAccountId: 'acc-bank',
  toAccountId: 'acc-cash',
  fromAmountMinor: 5000,
  fromCurrency: 'USD',
  toAmountMinor: 5000,
  toCurrency: 'USD',
  rate: null,
  date: '2026-12-12',
  notes: '',
  createdAt: '2026-12-12T00:00:00.000Z',
  updatedAt: '2026-12-12T00:00:00.000Z',
  ...overrides,
});

describe('normalizeText', () => {
  it('treats alef variants, ta marbuta and diacritics as equal to their plain forms', () => {
    expect(normalizeText('أحمد')).toBe(normalizeText('احمد'));
    expect(normalizeText('مدرسة')).toBe(normalizeText('مدرسه'));
    expect(normalizeText('قَهْوَة')).toBe('قهوه');
  });

  it('turns Arabic-Indic digits into Latin digits and lowercases spaced text', () => {
    expect(normalizeText('٢٠٢٦-١٢')).toBe('2026-12');
    expect(normalizeText('  Coffee   SHOP ')).toBe('coffee shop');
  });
});

describe('transactionMatches', () => {
  it('matches everything when no filter is set', () => {
    expect(transactionMatches(tx(), NO_FILTERS, ['Morning coffee'])).toBe(true);
  });

  it('filters by kind, and hides transactions entirely when only transfers are wanted', () => {
    expect(transactionMatches(tx(), { ...NO_FILTERS, kind: 'income' }, [])).toBe(false);
    expect(transactionMatches(tx(), { ...NO_FILTERS, kind: 'expense' }, [])).toBe(true);
    expect(transactionMatches(tx(), { ...NO_FILTERS, kind: 'transfer' }, [])).toBe(false);
  });

  it('filters by account', () => {
    expect(transactionMatches(tx(), { ...NO_FILTERS, accountId: 'acc-cash' }, [])).toBe(false);
    expect(transactionMatches(tx(), { ...NO_FILTERS, accountId: 'acc-bank' }, [])).toBe(true);
  });

  it('treats both date bounds as inclusive', () => {
    expect(transactionMatches(tx(), { ...NO_FILTERS, from: '2026-12-10' }, [])).toBe(true);
    expect(transactionMatches(tx(), { ...NO_FILTERS, from: '2026-12-11' }, [])).toBe(false);
    expect(transactionMatches(tx(), { ...NO_FILTERS, to: '2026-12-10' }, [])).toBe(true);
    expect(transactionMatches(tx(), { ...NO_FILTERS, to: '2026-12-09' }, [])).toBe(false);
  });

  it('requires every word of the query to appear, in any searchable field', () => {
    const fields = ['Morning coffee', 'Bank'];
    expect(transactionMatches(tx(), { ...NO_FILTERS, query: 'morning coffee' }, fields)).toBe(true);
    expect(transactionMatches(tx(), { ...NO_FILTERS, query: 'coffee bank' }, fields)).toBe(true);
    expect(transactionMatches(tx(), { ...NO_FILTERS, query: 'coffee tea' }, fields)).toBe(false);
  });

  it('finds Arabic text regardless of spelling variants', () => {
    // The stored text uses ta marbuta (ة); the query types the same word with ه.
    const fields = ['القهوة الصباحية'];
    expect(transactionMatches(tx(), { ...NO_FILTERS, query: 'القهوه' }, fields)).toBe(true);
    expect(transactionMatches(tx(), { ...NO_FILTERS, query: 'الشاي' }, fields)).toBe(false);
  });
});

describe('transferMatches', () => {
  it('is hidden by income or expense filters and by any category filter', () => {
    expect(transferMatches(transfer(), { ...NO_FILTERS, kind: 'income' }, [])).toBe(false);
    expect(transferMatches(transfer(), { ...NO_FILTERS, kind: 'transfer' }, [])).toBe(true);
    expect(transferMatches(transfer(), { ...NO_FILTERS, categoryId: 'cat-food' }, [])).toBe(false);
  });

  it('matches an account on either side of the transfer', () => {
    expect(transferMatches(transfer(), { ...NO_FILTERS, accountId: 'acc-cash' }, [])).toBe(true);
    expect(transferMatches(transfer(), { ...NO_FILTERS, accountId: 'acc-other' }, [])).toBe(false);
  });
});

describe('hasActiveFilters', () => {
  it('ignores a query that is only spaces', () => {
    expect(hasActiveFilters(NO_FILTERS)).toBe(false);
    expect(hasActiveFilters({ ...NO_FILTERS, query: '   ' })).toBe(false);
    expect(hasActiveFilters({ ...NO_FILTERS, query: 'coffee' })).toBe(true);
  });
});
