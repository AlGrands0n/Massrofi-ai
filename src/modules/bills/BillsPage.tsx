import { useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { listAccounts } from '../../database/repositories/accounts';
import { listCategories } from '../../database/repositories/categories';
import {
  billPaymentId,
  createBill,
  deleteBill,
  listBillPayments,
  listBills,
  payOccurrence,
  unpayOccurrence,
  updateBill,
} from '../../database/repositories/bills';
import { usePreferences } from '../../app/preferences';
import { errorMessage, useT } from '../../i18n/translate';
import type { TranslationKey } from '../../i18n/en';
import { getCurrency, parseMinor } from '../../services/finance/money';
import { billWindow, dueDatesBetween, nextDueDate, occurrenceState, type OccurrenceState } from '../../services/finance/bills';
import { todayIso } from '../../utils/date';
import type { Account, Bill, BillFrequency, BillKind, Category } from '../../types/finance';
import { Button, Card, EmptyState, Field, Money, PageHeader, inputClass } from '../../components/common/ui';
import { accountLabel, categoryName } from '../operations/shared';

const FREQUENCIES: readonly BillFrequency[] = ['monthly', 'weekly', 'yearly'];
const KINDS: readonly BillKind[] = ['expense', 'income'];

interface DueRow {
  bill: Bill;
  dueDate: string;
  state: OccurrenceState;
}

export function BillsPage() {
  const t = useT();
  const [showForm, setShowForm] = useState(false);
  const data = useLiveQuery(async () => {
    const [bills, payments, accounts, categories] = await Promise.all([
      listBills(),
      listBillPayments(),
      listAccounts(),
      listCategories(undefined, true),
    ]);
    return { bills, payments, accounts, categories };
  }, []);

  if (!data) return <p className="text-sm text-ink-muted">{t('common.loading')}</p>;
  const today = todayIso();
  const activeAccounts = data.accounts.filter((a) => !a.archived);

  const paidIds = new Set(data.payments.map((p) => p.id));
  const { from, to } = billWindow(today);
  const rows: DueRow[] = [];
  for (const bill of data.bills) {
    for (const dueDate of dueDatesBetween(bill, from, to)) {
      const paid = paidIds.has(billPaymentId(bill.id, dueDate));
      rows.push({ bill, dueDate, state: occurrenceState(dueDate, paid, today) });
    }
  }
  rows.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.bill.name.localeCompare(b.bill.name));

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('bills.title')}
        action={!showForm ? <Button onClick={() => setShowForm(true)}>{t('bills.new')}</Button> : null}
      />

      {showForm ? (
        <NewBillForm accounts={activeAccounts} categories={data.categories} onDone={() => setShowForm(false)} />
      ) : null}

      {data.bills.length === 0 ? (
        <EmptyState message={t('bills.empty')} />
      ) : (
        <>
          <section className="flex flex-col gap-3">
            <h2 className="text-sm font-semibold text-ink-muted">{t('bills.upcoming')}</h2>
            {rows.length === 0 ? (
              <p className="text-sm text-ink-muted">{t('bills.noUpcoming')}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {rows.map((row) => (
                  <li key={`${row.bill.id}|${row.dueDate}`}>
                    <DueRowItem row={row} today={today} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="text-sm font-semibold text-ink-muted">{t('bills.list')}</h2>
            <ul className="flex flex-col gap-3">
              {data.bills.map((bill) => (
                <li key={bill.id}>
                  <BillCard
                    bill={bill}
                    accountName={data.accounts.find((a) => a.id === bill.accountId)?.name ?? '—'}
                    categories={data.categories}
                    hasPayments={data.payments.some((p) => p.billId === bill.id)}
                    nextDue={nextDueDate(bill, today)}
                  />
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}

function DueRowItem({ row, today }: { row: DueRow; today: string }) {
  const t = useT();
  const lang = usePreferences((s) => s.language);
  const [error, setError] = useState<string | null>(null);
  const paid = row.state === 'paid';
  const income = row.bill.kind === 'income';
  const tone = row.state === 'overdue' ? 'text-loss' : paid ? 'text-gain' : 'text-ink-muted';
  // Income is received rather than paid, so the wording follows the kind.
  const stateKey = paid && income ? 'bills.state.received' : `bills.state.${row.state}`;

  async function handleToggle() {
    setError(null);
    try {
      if (paid) await unpayOccurrence(row.bill.id, row.dueDate);
      else await payOccurrence(row.bill.id, row.dueDate, today);
    } catch (err) {
      setError(errorMessage(lang, err));
    }
  }

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate font-medium">{row.bill.name}</div>
          <div className="num text-xs text-ink-muted" dir="ltr">
            {row.dueDate}
          </div>
        </div>
        <div className="text-end">
          <Money minor={row.bill.amountMinor} currency={row.bill.currency} signed={income} />
          <div className={`text-xs font-semibold ${tone}`}>{t(stateKey as TranslationKey)}</div>
        </div>
      </div>
      {error ? <p className="text-sm text-loss">{error}</p> : null}
      <Button variant={paid ? 'ghost' : 'primary'} className="self-start" onClick={() => void handleToggle()}>
        {paid ? t('bills.undo') : income ? t('bills.receive') : t('bills.pay')}
      </Button>
    </Card>
  );
}

function NewBillForm({ accounts, categories, onDone }: { accounts: Account[]; categories: Category[]; onDone: () => void }) {
  const t = useT();
  const lang = usePreferences((s) => s.language);
  const today = todayIso();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<BillKind>('expense');
  const [accountId, setAccountId] = useState('');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [frequency, setFrequency] = useState<BillFrequency>('monthly');
  const [firstDueDate, setFirstDueDate] = useState(today);
  const [endDate, setEndDate] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (accounts.length === 0) {
    return (
      <Card className="flex flex-col gap-3">
        <p className="text-sm text-loss">{t('bills.noAccount')}</p>
        <Button variant="ghost" onClick={onDone}>
          {t('common.close')}
        </Button>
      </Card>
    );
  }

  const selectedAccount: Account | undefined = accounts.find((a) => a.id === accountId) ?? accounts[0];
  // Only categories of the chosen kind are offered: an income cannot be filed as an expense.
  const kindCategories = categories.filter((c) => c.kind === kind && !c.archived);
  const selectedCategoryId = kindCategories.some((c) => c.id === categoryId) ? categoryId : (kindCategories[0]?.id ?? '');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !selectedAccount) return;
    setSaving(true);
    setError(null);
    try {
      await createBill({
        name,
        kind,
        amountMinor: parseMinor(amount, getCurrency(selectedAccount.currency)),
        accountId: selectedAccount.id,
        categoryId: selectedCategoryId,
        frequency,
        firstDueDate,
        endDate: endDate || null,
      });
      onDone();
    } catch (err) {
      setError(errorMessage(lang, err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
        <Field label={t('ops.type')}>
          <select
            className={inputClass}
            value={kind}
            onChange={(e) => {
              setKind(e.target.value as BillKind);
              setCategoryId('');
            }}
          >
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`bills.kind.${k}` as TranslationKey)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('bills.name')}>
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={t('ops.account')}>
          <select className={inputClass} value={selectedAccount?.id ?? ''} onChange={(e) => setAccountId(e.target.value)}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {accountLabel(a)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={`${t('ops.amount')} (${selectedAccount?.currency ?? ''})`}>
          <input className={`${inputClass} num`} dir="ltr" inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <p className="-mt-2 text-xs text-ink-muted">{t('bills.currencyHint')}</p>
        <Field label={t('ops.category')}>
          <select className={inputClass} value={selectedCategoryId} onChange={(e) => setCategoryId(e.target.value)}>
            {kindCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {categoryName(c, t)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('bills.frequency')}>
          <select className={inputClass} value={frequency} onChange={(e) => setFrequency(e.target.value as BillFrequency)}>
            {FREQUENCIES.map((f) => (
              <option key={f} value={f}>
                {t(`bills.frequency.${f}` as TranslationKey)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('bills.firstDueDate')}>
          <input className={`${inputClass} num`} dir="ltr" type="date" value={firstDueDate} onChange={(e) => setFirstDueDate(e.target.value)} />
        </Field>
        <Field label={`${t('bills.stopAfter')} · ${t('common.optional')}`}>
          <input className={`${inputClass} num`} dir="ltr" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </Field>

        {error ? <p className="text-sm text-loss">{error}</p> : null}
        <div className="flex gap-3">
          <Button type="submit" disabled={saving} className="flex-1">
            {t('common.save')}
          </Button>
          <Button variant="ghost" className="flex-1" onClick={onDone}>
            {t('common.cancel')}
          </Button>
        </div>
      </form>
    </Card>
  );
}

interface BillCardProps {
  bill: Bill;
  accountName: string;
  categories: Category[];
  hasPayments: boolean;
  nextDue: string | null;
}

function BillCard({ bill, accountName, categories, hasPayments, nextDue }: BillCardProps) {
  const t = useT();
  const lang = usePreferences((s) => s.language);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const category = categories.find((c) => c.id === bill.categoryId);

  async function run(action: () => Promise<unknown>) {
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(errorMessage(lang, err));
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate font-semibold">{bill.name}</div>
          <div className="text-xs text-ink-muted">
            {t(`bills.kind.${bill.kind}` as TranslationKey)} · {categoryName(category, t) || '—'} · {accountName} ·{' '}
            {t(`bills.frequency.${bill.frequency}` as TranslationKey)}
          </div>
        </div>
        <Money minor={bill.amountMinor} currency={bill.currency} signed={bill.kind === 'income'} />
      </div>

      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-ink-muted">{t('bills.next')}</dt>
          <dd className="num">{nextDue ?? t('bills.none')}</dd>
        </div>
        <div>
          <dt className="text-ink-muted">{t('bills.stopAfter')}</dt>
          <dd className="num">{bill.endDate ?? '—'}</dd>
        </div>
      </dl>

      {error ? <p className="text-sm text-loss">{error}</p> : null}

      <div className="flex flex-col gap-3 border-t border-surface-border pt-3">
        {hasPayments ? (
          <>
            <p className="text-xs text-ink-muted">{t('bills.hasPayments')}</p>
            <Button variant="ghost" className="self-start" onClick={() => void run(() => updateBill(bill.id, { archived: true }))}>
              {t('common.archive')}
            </Button>
          </>
        ) : confirmDelete ? (
          <div className="flex flex-col gap-2 rounded-xl bg-loss/10 p-3 text-sm">
            <p>{t('bills.confirmDelete')}</p>
            <div className="flex gap-2">
              <Button variant="danger" className="flex-1" onClick={() => void run(() => deleteBill(bill.id))}>
                {t('common.delete')}
              </Button>
              <Button variant="ghost" className="flex-1" onClick={() => setConfirmDelete(false)}>
                {t('common.cancel')}
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="danger" className="self-start" onClick={() => setConfirmDelete(true)}>
            {t('bills.deleteBill')}
          </Button>
        )}
      </div>
    </Card>
  );
}
