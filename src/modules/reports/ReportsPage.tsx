import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { useState } from 'react';
import { usePreferences, type Language } from '../../app/preferences';
import { getAccountBalances, listAccounts } from '../../database/repositories/accounts';
import { listBillPayments, listBills } from '../../database/repositories/bills';
import { listCategories } from '../../database/repositories/categories';
import { listTransactions } from '../../database/repositories/transactions';
import { useT } from '../../i18n/translate';
import { expenseBreakdown, monthlyFlow } from '../../services/finance/charts';
import { dailyVariableSpend, forecastMonthEnd, unpaidBillTotals } from '../../services/finance/insights';
import { sumMinor } from '../../services/finance/money';
import {
  categoryChanges,
  inRange,
  periodEndMonth,
  periodRange,
  shiftPeriod,
  type Period,
} from '../../services/finance/reports';
import { monthKey, totalsForPeriod } from '../../services/finance/summary';
import {
  buildReportHtml,
  buildWorkbook,
  isNativeApp,
  printHtml,
  saveFile,
  toCsv,
  type Rows,
} from '../../services/export/files';
import { breakdownRows, summaryRows, transactionRows, type ExportNames } from '../../services/export/tables';
import { todayIso } from '../../utils/date';
import { Button, Card, EmptyState, Field, Money, PageHeader, inputClass } from '../../components/common/ui';
import { categoryName } from '../operations/shared';
import { CategoryBreakdown, MonthlyFlowChart } from '../dashboard/SpendingCharts';

const TREND_MONTHS = 12;
const TOP_CATEGORIES = 10;
const CHANGE_LIMIT = 8;
const CSV_TYPE = 'text/csv;charset=utf-8';
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// Latin digits keep dates and amounts readable in both languages.
const LOCALE: Record<Language, string> = { ar: 'ar-u-nu-latn', en: 'en-US' };

function periodLabel(period: Period, lang: Language): string {
  if (period.kind === 'year') return String(period.year);
  const [year, month] = period.month.split('-').map(Number);
  return new Intl.DateTimeFormat(LOCALE[lang], { month: 'long', year: 'numeric' }).format(
    new Date(year, month - 1, 1),
  );
}

function periodKey(period: Period): string {
  return period.kind === 'year' ? String(period.year) : period.month;
}

interface Table {
  headers: string[];
  rows: Rows;
}

function withHeader(table: Table): Rows {
  return [table.headers, ...table.rows];
}

export function ReportsPage() {
  const t = useT();
  const lang = usePreferences((s) => s.language);
  const [period, setPeriod] = useState<Period>(() => ({ kind: 'month', month: monthKey(todayIso()) }));
  const [chosenCurrency, setChosenCurrency] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const data = useLiveQuery(async () => {
    const today = todayIso();
    const [accounts, balances, transactions, categories, bills, billPayments] = await Promise.all([
      listAccounts(),
      getAccountBalances(),
      listTransactions(),
      listCategories(undefined, true),
      listBills(),
      listBillPayments(),
    ]);
    return { today, accounts, balances, transactions, categories, bills, billPayments };
  }, []);

  if (!data) return <p className="text-sm text-ink-muted">{t('common.loading')}</p>;

  const today = data.today;
  const currencies = [
    ...new Set([...data.accounts.map((a) => a.currency), ...data.transactions.map((tx) => tx.currency)]),
  ];
  const currency = chosenCurrency !== null && currencies.includes(chosenCurrency) ? chosenCurrency : (currencies[0] ?? null);

  if (currency === null) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title={t('reports.title')} />
        <EmptyState message={t('reports.noData')} />
      </div>
    );
  }

  const range = periodRange(period);
  const previousRange = periodRange(shiftPeriod(period, -1));
  const inCurrent = (date: string) => inRange(date, range);
  const totals = totalsForPeriod(data.transactions, currency, inCurrent);
  const flow = monthlyFlow(data.transactions, currency, periodEndMonth(period), TREND_MONTHS);
  const categoryById = new Map(data.categories.map((c) => [c.id, c]));
  const nameOf = (id: string) => categoryName(categoryById.get(id), t);
  const otherLabel = t('dashboard.otherCategories');
  const breakdown = expenseBreakdown(data.transactions, currency, inCurrent, TOP_CATEGORIES);
  const changes = categoryChanges(data.transactions, currency, range, previousRange, CHANGE_LIMIT);

  // The forecast only makes sense for the month we are in now.
  const isCurrentMonth = period.kind === 'month' && period.month === monthKey(today);
  const unpaid = unpaidBillTotals(data.bills, data.billPayments, currency, range.from, range.to);
  const balanceMinor = sumMinor(
    data.accounts.filter((a) => a.currency === currency).map((a) => data.balances.get(a.id) ?? 0),
  );
  const billTransactionIds = new Set(data.billPayments.map((p) => p.transactionId));
  const forecast = isCurrentMonth
    ? forecastMonthEnd({
        today,
        monthEnd: range.to,
        balanceMinor,
        upcomingIncomeMinor: unpaid.incomeMinor,
        upcomingBillsMinor: unpaid.expenseMinor,
        dailySpendMinor: dailyVariableSpend(data.transactions, currency, today, billTransactionIds),
      })
    : null;

  const periodText = periodLabel(period, lang);
  const fileBase = `masroofi-${periodKey(period)}`;
  const Prev = lang === 'ar' ? ChevronRight : ChevronLeft;
  const Next = lang === 'ar' ? ChevronLeft : ChevronRight;

  const periodFor = (kind: Period['kind']): Period =>
    kind === 'year' ? { kind: 'year', year: Number(today.slice(0, 4)) } : { kind: 'month', month: monthKey(today) };

  const names: ExportNames = {
    accounts: new Map<string, string>(data.accounts.map((a) => [a.id, a.name])),
    categories: new Map<string, string>(data.categories.map((c) => [c.id, categoryName(c, t)])),
    typeIncome: t('ops.addIncome'),
    typeExpense: t('ops.addExpense'),
  };

  // Built only when an export is requested, so the page does not sort every transaction on each render.
  const exportTables = () => {
    const summary: Table = {
      headers: [t('accounts.currency'), t('reports.income'), t('reports.expenses'), t('reports.net'), t('dashboard.savingsRate')],
      rows: summaryRows(data.transactions, currencies, range),
    };
    const transactions: Table = {
      headers: [
        t('ops.date'),
        t('ops.type'),
        t('ops.amount'),
        t('accounts.currency'),
        t('ops.account'),
        t('ops.category'),
        t('ops.description'),
        t('ops.paymentMethod'),
        t('ops.notes'),
      ],
      rows: transactionRows(data.transactions, range, names),
    };
    const fullBreakdown = expenseBreakdown(data.transactions, currency, inCurrent, Number.POSITIVE_INFINITY);
    const categories: Table = {
      headers: [t('ops.category'), t('ops.amount')],
      rows: breakdownRows(fullBreakdown, currency, nameOf, otherLabel),
    };
    return { summary, transactions, categories };
  };

  const categoriesTitle = `${t('reports.categoriesTitle')} ${currency}`;

  const exportCsv = async () => {
    setExportError(null);
    try {
      const { transactions } = exportTables();
      await saveFile(`${fileBase}.csv`, toCsv(withHeader(transactions)), CSV_TYPE);
    } catch {
      setExportError(t('reports.exportFailed'));
    }
  };

  const exportXlsx = async () => {
    setExportError(null);
    try {
      const tables = exportTables();
      const bytes = await buildWorkbook([
        { name: t('reports.summaryTitle'), rows: withHeader(tables.summary) },
        { name: t('reports.transactionsTitle'), rows: withHeader(tables.transactions) },
        { name: categoriesTitle, rows: withHeader(tables.categories) },
      ]);
      await saveFile(`${fileBase}.xlsx`, bytes, XLSX_TYPE);
    } catch {
      setExportError(t('reports.exportFailed'));
    }
  };

  const exportPdf = () => {
    setExportError(null);
    if (isNativeApp()) {
      setExportError(t('reports.pdfNative'));
      return;
    }
    const tables = exportTables();
    const html = buildReportHtml({
      title: t('reports.title'),
      subtitle: periodText,
      lang,
      dir: lang === 'ar' ? 'rtl' : 'ltr',
      sections: [
        { heading: t('reports.summaryTitle'), headers: tables.summary.headers, rows: tables.summary.rows },
        { heading: categoriesTitle, headers: tables.categories.headers, rows: tables.categories.rows },
        { heading: t('reports.transactionsTitle'), headers: tables.transactions.headers, rows: tables.transactions.rows },
      ],
    });
    if (!printHtml(html)) setExportError(t('reports.popupBlocked'));
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t('reports.title')} />

      <Card className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2" role="group" aria-label={t('reports.period')}>
            {(['month', 'year'] as const).map((kind) => (
              <Button
                key={kind}
                variant={period.kind === kind ? 'primary' : 'ghost'}
                aria-pressed={period.kind === kind}
                onClick={() => setPeriod(periodFor(kind))}
              >
                {t(kind === 'month' ? 'reports.period.month' : 'reports.period.year')}
              </Button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" aria-label={t('reports.prev')} onClick={() => setPeriod(shiftPeriod(period, -1))}>
              <Prev size={18} aria-hidden="true" />
            </Button>
            <span className="min-w-28 text-center font-semibold">{periodText}</span>
            <Button variant="ghost" aria-label={t('reports.next')} onClick={() => setPeriod(shiftPeriod(period, 1))}>
              <Next size={18} aria-hidden="true" />
            </Button>
          </div>
        </div>

        {currencies.length > 1 ? (
          <Field label={t('accounts.currency')}>
            <select className={inputClass} value={currency} onChange={(e) => setChosenCurrency(e.target.value)}>
              {currencies.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
      </Card>

      <Card>
        <h2 className="mb-3 font-semibold">{t('reports.summaryTitle')}</h2>
        {totals.count === 0 ? (
          <p className="text-sm text-ink-muted">{t('reports.noData')}</p>
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-ink-muted">{t('reports.income')}</dt>
                <dd>
                  <Money minor={totals.incomeMinor} currency={currency} tone="gain" />
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">{t('reports.expenses')}</dt>
                <dd>
                  <Money minor={totals.expenseMinor} currency={currency} tone="loss" />
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">{t('reports.net')}</dt>
                <dd>
                  <Money
                    minor={totals.netMinor}
                    currency={currency}
                    tone={totals.netMinor >= 0 ? 'gain' : 'loss'}
                    signed
                  />
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">{t('dashboard.savingsRate')}</dt>
                <dd className="num font-semibold">
                  {totals.savingsRatePercent === null ? '—' : `${totals.savingsRatePercent}%`}
                </dd>
              </div>
            </dl>
            <p className="mt-3 text-xs text-ink-muted">{t('reports.count', { count: totals.count })}</p>
          </>
        )}
      </Card>

      {forecast ? (
        <Card className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">{t('reports.forecastTitle')}</h2>
            <span className="text-xs text-ink-muted">
              {t('reports.forecastDays', { count: forecast.remainingDays })}
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-ink-muted">{t('reports.forecast.balance')}</dt>
              <dd>
                <Money minor={forecast.balanceMinor} currency={currency} />
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">{t('reports.forecast.income')}</dt>
              <dd>
                <Money minor={forecast.incomeMinor} currency={currency} tone="gain" />
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">{t('reports.forecast.bills')}</dt>
              <dd>
                <Money minor={forecast.billsMinor} currency={currency} tone="loss" />
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">{t('reports.forecast.spend')}</dt>
              <dd>
                <Money minor={forecast.spendMinor} currency={currency} tone="loss" />
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-ink-muted">{t('reports.forecast.end')}</dt>
              <dd>
                <Money
                  minor={forecast.endBalanceMinor}
                  currency={currency}
                  tone={forecast.endBalanceMinor >= 0 ? 'gain' : 'loss'}
                />
              </dd>
            </div>
          </dl>
          <p className="text-xs text-ink-muted">{t('reports.forecastNote')}</p>
        </Card>
      ) : null}

      <Card className="flex flex-col gap-3">
        <h2 className="font-semibold">{t('reports.trendTitle')}</h2>
        <MonthlyFlowChart flow={flow} currency={currency} />
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="font-semibold">{categoriesTitle}</h2>
        {breakdown.items.length === 0 ? (
          <p className="text-sm text-ink-muted">{t('reports.noExpenses')}</p>
        ) : (
          <CategoryBreakdown breakdown={breakdown} currency={currency} nameOf={nameOf} otherLabel={otherLabel} />
        )}
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="font-semibold">{t('reports.changesTitle')}</h2>
        {changes.length === 0 ? (
          <p className="text-sm text-ink-muted">{t('reports.noChanges')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-surface-border">
            {changes.map((change) => (
              <li key={change.categoryId} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="truncate">{nameOf(change.categoryId) || '—'}</span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="num text-ink-muted">
                    {change.percent === null
                      ? t('reports.newSpending')
                      : `${change.percent > 0 ? '+' : ''}${change.percent}%`}
                  </span>
                  <Money
                    minor={change.deltaMinor}
                    currency={currency}
                    tone={change.deltaMinor > 0 ? 'loss' : 'gain'}
                    signed
                  />
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="font-semibold">{t('reports.exportTitle')}</h2>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Button variant="ghost" onClick={() => void exportCsv()}>
            <Download size={18} aria-hidden="true" />
            {t('reports.exportCsv')}
          </Button>
          <Button variant="ghost" onClick={() => void exportXlsx()}>
            <Download size={18} aria-hidden="true" />
            {t('reports.exportXlsx')}
          </Button>
          <Button variant="ghost" onClick={exportPdf}>
            <Download size={18} aria-hidden="true" />
            {t('reports.exportPdf')}
          </Button>
        </div>
        <p className="text-xs text-ink-muted">{t('reports.exportNote')}</p>
        {exportError ? (
          <p role="alert" className="text-sm text-loss">
            {exportError}
          </p>
        ) : null}
      </Card>
    </div>
  );
}
