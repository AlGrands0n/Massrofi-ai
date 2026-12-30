import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { getAccountBalances, listAccounts } from '../../database/repositories/accounts';
import { listCategories } from '../../database/repositories/categories';
import { listTransactions } from '../../database/repositories/transactions';
import { loadReminderData } from '../../database/reminderData';
import { useT } from '../../i18n/translate';
import { sumMinor } from '../../services/finance/money';
import { upcomingReminders } from '../../services/finance/reminders';
import { monthKey, totalsForPeriod, type PeriodTotals } from '../../services/finance/summary';
import { expenseBreakdown, monthlyFlow, type ExpenseBreakdown, type MonthFlow } from '../../services/finance/charts';
import { todayIso } from '../../utils/date';
import { Button, Card, EmptyState, Money, PageHeader } from '../../components/common/ui';
import { categoryName } from '../operations/shared';
import { CategoryBreakdown, MonthlyFlowChart } from './SpendingCharts';
import { RemindersCard } from './RemindersCard';

interface CurrencyOverview {
  currency: string;
  balanceMinor: number;
  month: PeriodTotals;
  flow: MonthFlow[];
  breakdown: ExpenseBreakdown;
  hasHistory: boolean;
}

const RECENT_LIMIT = 5;
const TREND_MONTHS = 6;
const CATEGORY_SLICES = 5;
const REMINDER_DAYS = 3;

export function DashboardPage() {
  const t = useT();
  const data = useLiveQuery(async () => {
    const today = todayIso();
    const [accounts, balances, transactions, categories, reminderData] = await Promise.all([
      listAccounts(),
      getAccountBalances(),
      listTransactions(),
      listCategories(undefined, true),
      loadReminderData(today),
    ]);
    const reminders = upcomingReminders({ today, days: REMINDER_DAYS, ...reminderData });
    return { accounts, balances, transactions, categories, reminders };
  }, []);

  if (!data) return <p className="text-sm text-ink-muted">{t('common.loading')}</p>;

  const current = monthKey(todayIso());
  const currencies = [...new Set(data.accounts.map((a) => a.currency))];
  const overview: CurrencyOverview[] = currencies.map((currency) => ({
    currency,
    balanceMinor: sumMinor(
      data.accounts.filter((a) => a.currency === currency).map((a) => data.balances.get(a.id) ?? 0),
    ),
    month: totalsForPeriod(data.transactions, currency, (date) => monthKey(date) === current),
    flow: monthlyFlow(data.transactions, currency, current, TREND_MONTHS),
    breakdown: expenseBreakdown(data.transactions, currency, (date) => monthKey(date) === current, CATEGORY_SLICES),
    hasHistory: data.transactions.some((tx) => tx.currency === currency),
  }));

  const categoryById = new Map(data.categories.map((c) => [c.id, c]));
  const recent = data.transactions.slice(0, RECENT_LIMIT);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t('dashboard.title')} />

      {data.accounts.length === 0 ? (
        <EmptyState
          message={t('dashboard.noAccounts')}
          action={
            <Link to="/accounts">
              <Button>{t('dashboard.addAccount')}</Button>
            </Link>
          }
        />
      ) : (
        <>
          {overview.map((o) => (
            <Card key={o.currency} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <span className="text-sm text-ink-muted">
                  {t('dashboard.totalBalance')} · {o.currency}
                </span>
                <span className="text-2xl">
                  <Money minor={o.balanceMinor} currency={o.currency} />
                </span>
              </div>

              {o.month.count === 0 ? (
                <p className="text-sm text-ink-muted">{t('dashboard.noActivity')}</p>
              ) : (
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <dt className="text-ink-muted">{t('dashboard.monthIncome')}</dt>
                    <dd>
                      <Money minor={o.month.incomeMinor} currency={o.currency} tone="gain" />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">{t('dashboard.monthExpense')}</dt>
                    <dd>
                      <Money minor={o.month.expenseMinor} currency={o.currency} tone="loss" />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">{t('dashboard.netFlow')}</dt>
                    <dd>
                      <Money minor={o.month.netMinor} currency={o.currency} signed />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">{t('dashboard.savingsRate')}</dt>
                    <dd className="num font-semibold">
                      {o.month.savingsRatePercent === null ? '—' : `${o.month.savingsRatePercent}%`}
                    </dd>
                  </div>
                </dl>
              )}

              {o.hasHistory && (
                <>
                  <section className="flex flex-col gap-2">
                    <h3 className="text-sm font-semibold">{t('dashboard.trendTitle')}</h3>
                    <MonthlyFlowChart flow={o.flow} currency={o.currency} />
                  </section>
                  <section className="flex flex-col gap-3">
                    <h3 className="text-sm font-semibold">{t('dashboard.breakdownTitle')}</h3>
                    {o.breakdown.items.length === 0 ? (
                      <p className="text-sm text-ink-muted">{t('dashboard.noExpenses')}</p>
                    ) : (
                      <CategoryBreakdown
                        breakdown={o.breakdown}
                        currency={o.currency}
                        nameOf={(id) => categoryName(categoryById.get(id), t)}
                        otherLabel={t('dashboard.otherCategories')}
                      />
                    )}
                  </section>
                </>
              )}
            </Card>
          ))}

          <RemindersCard reminders={data.reminders} />

          <Card>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">{t('dashboard.recent')}</h2>
              <Link to="/operations" className="text-sm text-accent">
                {t('dashboard.viewAll')}
              </Link>
            </div>
            {recent.length === 0 ? (
              <p className="text-sm text-ink-muted">{t('ops.empty')}</p>
            ) : (
              <ul className="flex flex-col divide-y divide-surface-border">
                {recent.map((tx) => {
                  const category = categoryById.get(tx.categoryId);
                  return (
                    <li key={tx.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">{tx.description || categoryName(category, t)}</div>
                        <div className="num text-xs text-ink-muted">{tx.date}</div>
                      </div>
                      <Money
                        minor={tx.type === 'income' ? tx.amountMinor : -tx.amountMinor}
                        currency={tx.currency}
                        tone={tx.type === 'income' ? 'gain' : 'loss'}
                        signed
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
