import type { Transaction } from '../../types/finance';
import { inRange, type DateRange } from '../finance/reports';
import { getCurrency, minorToDecimal } from '../finance/money';
import type { ExpenseBreakdown } from '../finance/charts';
import { totalsForPeriod } from '../finance/summary';

export interface ExportNames {
  accounts: ReadonlyMap<string, string>;
  categories: ReadonlyMap<string, string>;
  typeIncome: string;
  typeExpense: string;
}

/** A decimal amount as a number, so spreadsheets treat it as a figure. */
function decimalOf(minor: number, currency: string): number {
  return Number(minorToDecimal(minor, getCurrency(currency).minorDigits));
}

/** One row per transaction in the range, oldest first, across every currency. */
export function transactionRows(
  transactions: readonly Transaction[],
  range: DateRange,
  names: ExportNames,
): (string | number)[][] {
  return transactions
    .filter((t) => inRange(t.date, range))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    .map((t) => [
      t.date,
      t.type === 'income' ? names.typeIncome : names.typeExpense,
      decimalOf(t.amountMinor, t.currency),
      t.currency,
      names.accounts.get(t.accountId) ?? '',
      names.categories.get(t.categoryId) ?? '',
      t.description,
      t.paymentMethod,
      t.notes,
    ]);
}

/** One row per currency: income, expenses, net and savings rate for the range. */
export function summaryRows(
  transactions: readonly Transaction[],
  currencies: readonly string[],
  range: DateRange,
): (string | number)[][] {
  return currencies.map((currency) => {
    const totals = totalsForPeriod(transactions, currency, (date) => inRange(date, range));
    return [
      currency,
      decimalOf(totals.incomeMinor, currency),
      decimalOf(totals.expenseMinor, currency),
      decimalOf(totals.netMinor, currency),
      totals.savingsRatePercent ?? '',
    ];
  });
}

/** Expense categories of one currency, largest first, with an 'other' row when some were folded. */
export function breakdownRows(
  breakdown: ExpenseBreakdown,
  currency: string,
  nameOf: (categoryId: string) => string,
  otherLabel: string,
): (string | number)[][] {
  const rows: (string | number)[][] = breakdown.items.map((item) => [
    nameOf(item.categoryId),
    decimalOf(item.amountMinor, currency),
  ]);
  if (breakdown.otherMinor > 0) rows.push([otherLabel, decimalOf(breakdown.otherMinor, currency)]);
  return rows;
}
