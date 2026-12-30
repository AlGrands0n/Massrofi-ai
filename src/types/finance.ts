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

export type SavingsPriority = 'low' | 'medium' | 'high';
export type SavingsGoalStatus = 'active' | 'completed' | 'cancelled';

export interface SavingsGoal {
  id: string;
  name: string;
  targetMinor: number;
  currency: string;
  /** YYYY-MM-DD or null when the goal has no deadline. */
  targetDate: string | null;
  description: string;
  priority: SavingsPriority;
  status: SavingsGoalStatus;
  createdAt: string;
  updatedAt: string;
}

/** deposit moves money from an account into a goal; withdrawal moves it back. */
export type ContributionKind = 'deposit' | 'withdrawal';

export interface SavingsContribution {
  id: string;
  goalId: string;
  kind: ContributionKind;
  amountMinor: number;
  currency: string;
  accountId: string;
  date: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type DebtDirection = 'owed_by_me' | 'owed_to_me';

export interface Debt {
  id: string;
  direction: DebtDirection;
  personName: string;
  amountMinor: number;
  currency: string;
  originalDate: string;
  /** YYYY-MM-DD or null when there is no due date. */
  dueDate: string | null;
  description: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type BudgetPeriodKind = 'weekly' | 'monthly' | 'custom';

export interface Budget {
  id: string;
  name: string;
  amountMinor: number;
  currency: string;
  periodKind: BudgetPeriodKind;
  /** First day the budget applies, YYYY-MM-DD. */
  startDate: string;
  /** Required for custom periods; null otherwise. */
  endDate: string | null;
  /** null means the budget covers all expenses in the currency. */
  categoryId: string | null;
  /** Carry unused amount (or overspend) into the next period. Not available for custom periods. */
  rolloverEnabled: boolean;
  /** Percent levels that trigger an alert, e.g. [50, 75, 90, 100]. */
  thresholds: number[];
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type BillFrequency = 'weekly' | 'monthly' | 'yearly';

/** expense: a bill paid out of an account. income: money received on a schedule, such as a salary. */
export type BillKind = 'expense' | 'income';

/** A recurring entry. Its due dates are computed from the schedule, never stored. */
export interface Bill {
  id: string;
  name: string;
  kind: BillKind;
  amountMinor: number;
  /** Follows the account currency; paying or receiving creates a transaction in this currency. */
  currency: string;
  /** Category of the matching kind (expense or income) the transaction is recorded under. */
  categoryId: string;
  /** Account the payment is taken from. */
  accountId: string;
  frequency: BillFrequency;
  /** First due date, YYYY-MM-DD. Monthly and yearly bills keep its day of month. */
  firstDueDate: string;
  /** No due dates after this day; null means open-ended. */
  endDate: string | null;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

/**
 * Record of one paid due date. The id is `${billId}|${dueDate}`, so each due date can be paid
 * at most once, and reopening the app never creates a second record.
 */
export interface BillPayment {
  id: string;
  billId: string;
  dueDate: string;
  /** Date the payment was made; also the date of the expense transaction. */
  paidOn: string;
  transactionId: string;
  createdAt: string;
}

export type PurchaseStatus = 'planned' | 'bought';

/**
 * Something the user plans to buy. Whether it is affordable, and when, is computed from balances
 * and recent cash flow, so no estimate is stored.
 */
export interface Purchase {
  id: string;
  name: string;
  priceMinor: number;
  currency: string;
  /** Day the user wants the money ready by, YYYY-MM-DD; null when there is no deadline. */
  targetDate: string | null;
  notes: string;
  status: PurchaseStatus;
  createdAt: string;
  updatedAt: string;
}

/**
 * ladder: week k saves k × step (so the total grows each week). fixed: the same step every week.
 * nospend: a window of days in which nothing is spent.
 */
export type ChallengeKind = 'ladder' | 'fixed' | 'nospend';

export interface Challenge {
  id: string;
  name: string;
  kind: ChallengeKind;
  currency: string;
  /** Amount for week 1 (ladder) or every week (fixed), in minor units. Zero for no-spend. */
  stepMinor: number;
  /** Number of weeks for ladder and fixed challenges, or days for no-spend challenges. */
  length: number;
  /** First day of the challenge, YYYY-MM-DD. */
  startDate: string;
  createdAt: string;
  updatedAt: string;
}

/** A week of a savings challenge the user marked as saved. The id is `${challengeId}|${week}`. */
export interface ChallengeCheck {
  id: string;
  challengeId: string;
  week: number;
  checkedOn: string;
  createdAt: string;
}

export interface Note {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

/** out: I paid someone; in: someone paid me. */
export type DebtFlow = 'in' | 'out';

export interface DebtPayment {
  id: string;
  debtId: string;
  amountMinor: number;
  currency: string;
  flow: DebtFlow;
  /** Account the money moved through; null when the payment was not tied to an account. */
  accountId: string | null;
  date: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}
