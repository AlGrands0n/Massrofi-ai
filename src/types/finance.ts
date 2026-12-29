/** All money amounts are integers in the currency's minor unit (e.g. cents). */

export type AccountType = 'cash_wallet' | 'bank' | 'e_wallet' | 'savings' | 'usd_cash' | 'syp_cash' | 'custom';

export type TransactionType = 'income' | 'expense';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  currency: string;
  initialBalanceMinor: number;
  color: string;
  icon: string;
  notes: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  /** Translation key for built-in categories; null for user-created ones. */
  key: string | null;
  name: string;
  kind: TransactionType;
  color: string;
  icon: string;
  sortOrder: number;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amountMinor: number;
  currency: string;
  accountId: string;
  categoryId: string;
  description: string;
  /** Calendar date, YYYY-MM-DD (lexicographically sortable). */
  date: string;
  paymentMethod: string;
  notes: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Transfer {
  id: string;
  fromAccountId: string;
  toAccountId: string;
  fromAmountMinor: number;
  fromCurrency: string;
  toAmountMinor: number;
  toCurrency: string;
  /** Units of toCurrency per 1 unit of fromCurrency; null when currencies match. */
  rate: string | null;
  date: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}
