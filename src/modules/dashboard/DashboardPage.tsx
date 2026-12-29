import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { getAccountBalances, listAccounts } from '../../database/repositories/accounts';
import { listTransactions } from '../../database/repositories/transactions';
import { useT } from '../../i18n/translate';
import { sumMinor } from '../../services/finance/money';
import { monthKey, totalsForPeriod, type PeriodTotals } from '../../services/finance/summary';
import { todayIso } from '../../utils/date';
import { Button, Card, EmptyState, Money, PageHeader } from '../../components/common/ui';

interface CurrencyOverview {
  currency: string;
  balanceMinor: number;
  month: PeriodTotals;
}

export function DashboardPage() {
  const t = useT();
  const data = useLiveQuery(async () => {
    const [accounts, balances, transactions] = await Promise.all([
      listAccounts(),
      getAccountBalances(),
      listTransactions(),
    ]);
    return { accounts, balances, transactions };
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
  }));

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
            </Card>
          ))}
        </>
      )}
    </div>
  );
}
