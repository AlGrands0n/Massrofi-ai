import { useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { listAccounts } from '../../database/repositories/accounts';
import {
  addDebtPayment,
  createDebt,
  deleteDebt,
  deleteDebtPayment,
  listDebtPayments,
  listDebts,
} from '../../database/repositories/debts';
import { usePreferences } from '../../app/preferences';
import { errorMessage, useT } from '../../i18n/translate';
import type { TranslationKey } from '../../i18n/en';
import { DEFAULT_CURRENCIES, getCurrency, parseMinor } from '../../services/finance/money';
import { debtSummary, type DebtStatus } from '../../services/finance/debts';
import { todayIso } from '../../utils/date';
import type { Account, Debt, DebtDirection, DebtPayment } from '../../types/finance';
import { Button, Card, EmptyState, Field, Money, PageHeader, inputClass } from '../../components/common/ui';

const DIRECTIONS: readonly DebtDirection[] = ['owed_by_me', 'owed_to_me'];

export function DebtsPage() {
  const t = useT();
  const [showForm, setShowForm] = useState(false);
  const data = useLiveQuery(async () => {
    const [debts, payments, accounts] = await Promise.all([listDebts(), listDebtPayments(), listAccounts()]);
    return { debts, payments, accounts };
  }, []);

  if (!data) return <p className="text-sm text-ink-muted">{t('common.loading')}</p>;
  const today = todayIso();

  const sections: { direction: DebtDirection; titleKey: TranslationKey }[] = [
    { direction: 'owed_by_me', titleKey: 'debts.sectionOwe' },
    { direction: 'owed_to_me', titleKey: 'debts.sectionOwed' },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('debts.title')}
        action={!showForm ? <Button onClick={() => setShowForm(true)}>{t('debts.new')}</Button> : null}
      />

      {showForm ? <NewDebtForm onDone={() => setShowForm(false)} /> : null}

      {data.debts.length === 0 ? (
        <EmptyState message={t('debts.noDebts')} />
      ) : (
        sections.map((section) => {
          const rows = data.debts.filter((d) => d.direction === section.direction);
          if (rows.length === 0) return null;
          return (
            <section key={section.direction} className="flex flex-col gap-3">
              <h2 className="text-sm font-semibold text-ink-muted">{t(section.titleKey)}</h2>
              <ul className="flex flex-col gap-3">
                {rows.map((debt) => (
                  <li key={debt.id}>
                    <DebtCard
                      debt={debt}
                      payments={data.payments.filter((p) => p.debtId === debt.id)}
                      accounts={data.accounts}
                      today={today}
                    />
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}
    </div>
  );
}

function NewDebtForm({ onDone }: { onDone: () => void }) {
  const t = useT();
  const lang = usePreferences((s) => s.language);
  const [direction, setDirection] = useState<DebtDirection>('owed_by_me');
  const [personName, setPersonName] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [amount, setAmount] = useState('');
  const [originalDate, setOriginalDate] = useState(todayIso());
  const [dueDate, setDueDate] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await createDebt({
        direction,
        personName,
        amountMinor: parseMinor(amount, getCurrency(currency)),
        currency,
        originalDate,
        dueDate: dueDate || null,
        description,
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
        <div className="grid grid-cols-2 gap-2">
          {DIRECTIONS.map((value) => (
            <Button key={value} variant={direction === value ? 'primary' : 'ghost'} aria-pressed={direction === value} onClick={() => setDirection(value)}>
              {t(`debts.direction.${value}` as TranslationKey)}
            </Button>
          ))}
        </div>
        <Field label={t('debts.person')}>
          <input className={inputClass} value={personName} onChange={(e) => setPersonName(e.target.value)} />
        </Field>
        <Field label={t('accounts.currency')}>
          <select className={inputClass} value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {DEFAULT_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code}
              </option>
            ))}
          </select>
        </Field>
        <Field label={`${t('ops.amount')} (${currency})`}>
          <input className={`${inputClass} num`} dir="ltr" inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label={t('debts.originalDate')}>
          <input className={`${inputClass} num`} dir="ltr" type="date" value={originalDate} onChange={(e) => setOriginalDate(e.target.value)} />
        </Field>
        <Field label={`${t('debts.dueDate')} · ${t('common.optional')}`}>
          <input className={`${inputClass} num`} dir="ltr" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </Field>
        <Field label={`${t('ops.description')} · ${t('common.optional')}`}>
          <input className={inputClass} value={description} onChange={(e) => setDescription(e.target.value)} />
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

interface DebtCardProps {
  debt: Debt;
  payments: DebtPayment[];
  accounts: Account[];
  today: string;
}

const STATUS_CLASS: Record<DebtStatus, string> = {
  open: 'text-ink-muted',
  overdue: 'text-loss',
  settled: 'text-gain',
};

function DebtCard({ debt, payments, accounts, today }: DebtCardProps) {
  const t = useT();
  const lang = usePreferences((s) => s.language);
  const def = getCurrency(debt.currency);
  const summary = debtSummary(debt, payments, today);
  const eligible = accounts.filter((a) => !a.archived && a.currency === debt.currency);
  const isPaying = debt.direction === 'owed_by_me';

  const [paymentOpen, setPaymentOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today);
  const [accountId, setAccountId] = useState('');
  const [notes, setNotes] = useState('');
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const selectedAccount = eligible.some((a) => a.id === accountId) ? accountId : '';

  async function run(action: () => Promise<unknown>, onSuccess?: () => void) {
    setError(null);
    try {
      await action();
      onSuccess?.();
    } catch (err) {
      setError(errorMessage(lang, err));
    }
  }

  async function handlePayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    await run(
      () =>
        addDebtPayment({
          debtId: debt.id,
          amountMinor: parseMinor(amount, def),
          date,
          accountId: selectedAccount || null,
          notes,
        }),
      () => {
        setAmount('');
        setNotes('');
        setPaymentOpen(false);
      },
    );
    setSaving(false);
  }

  const sortedPayments = [...payments];
  const paidPercent = debt.amountMinor > 0 ? Math.min(100, Math.round((summary.paidMinor * 100) / debt.amountMinor)) : 0;

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate font-semibold">{debt.personName}</div>
          {debt.description ? <div className="truncate text-xs text-ink-muted">{debt.description}</div> : null}
          <div className="num text-xs text-ink-muted">
            {debt.dueDate ? `${t('debts.dueDate')}: ${debt.dueDate}` : t('debts.originalDate') + ': ' + debt.originalDate}
          </div>
        </div>
        <div className="text-end">
          <div className={`text-xs font-semibold ${STATUS_CLASS[summary.status]}`}>
            {t(`debts.status.${summary.status}` as TranslationKey)}
          </div>
          <Money minor={debt.amountMinor} currency={debt.currency} />
        </div>
      </div>

      <div className="h-2 w-full overflow-hidden rounded-full bg-surface-raised" role="progressbar" aria-valuenow={paidPercent} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-gain transition-all" style={{ width: `${paidPercent}%` }} />
      </div>

      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-ink-muted">{t('debts.paid')}</dt>
          <dd>
            <Money minor={summary.paidMinor} currency={debt.currency} />
          </dd>
        </div>
        <div>
          <dt className="text-ink-muted">{t('debts.remaining')}</dt>
          <dd>
            <Money minor={summary.remainingMinor} currency={debt.currency} tone={summary.status === 'overdue' ? 'loss' : undefined} />
          </dd>
        </div>
      </dl>

      {summary.remainingMinor > 0 ? (
        paymentOpen ? (
          <form className="flex flex-col gap-3 rounded-xl bg-surface-raised p-3" onSubmit={handlePayment} noValidate>
            <Field label={`${t('ops.amount')} (${debt.currency})`}>
              <input className={`${inputClass} num`} dir="ltr" inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            <Field label={t('ops.date')}>
              <input className={`${inputClass} num`} dir="ltr" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field label={`${t('ops.account')} · ${t('common.optional')}`}>
              <select className={inputClass} value={selectedAccount} onChange={(e) => setAccountId(e.target.value)}>
                <option value="">{t('debts.noAccount')}</option>
                {eligible.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={`${t('ops.notes')} · ${t('common.optional')}`}>
              <input className={inputClass} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
            <div className="flex gap-2">
              <Button type="submit" disabled={saving} className="flex-1">
                {isPaying ? t('debts.pay') : t('debts.receive')}
              </Button>
              <Button variant="ghost" className="flex-1" onClick={() => setPaymentOpen(false)}>
                {t('common.cancel')}
              </Button>
            </div>
          </form>
        ) : (
          <Button variant="ghost" onClick={() => setPaymentOpen(true)}>
            {t('debts.addPayment')}
          </Button>
        )
      ) : null}

      {error ? <p className="text-sm text-loss">{error}</p> : null}

      {sortedPayments.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-ink-muted">{t('debts.payments')}</h3>
          <ul className="flex flex-col divide-y divide-surface-border">
            {sortedPayments.map((p) => {
              const key = `pay:${p.id}`;
              const accountName = accounts.find((a) => a.id === p.accountId)?.name ?? t('debts.noAccount');
              return (
                <li key={p.id} className="flex flex-col gap-2 py-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 text-xs text-ink-muted">
                      <span className="num">{p.date}</span> · {accountName}
                    </div>
                    <Money minor={p.flow === 'in' ? p.amountMinor : -p.amountMinor} currency={p.currency} signed tone={p.flow === 'in' ? 'gain' : 'loss'} />
                  </div>
                  {confirmKey === key ? (
                    <div className="flex flex-col gap-2 rounded-xl bg-loss/10 p-3 text-sm">
                      <p>{t('debts.confirmDeletePayment')}</p>
                      <div className="flex gap-2">
                        <Button variant="danger" className="flex-1" onClick={() => void run(() => deleteDebtPayment(p.id), () => setConfirmKey(null))}>
                          {t('common.delete')}
                        </Button>
                        <Button variant="ghost" className="flex-1" onClick={() => setConfirmKey(null)}>
                          {t('common.cancel')}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <Button variant="danger" className="self-start" onClick={() => setConfirmKey(key)}>
                      {t('common.delete')}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      <div className="border-t border-surface-border pt-3">
        {confirmKey === `debt:${debt.id}` ? (
          <div className="flex flex-col gap-2 rounded-xl bg-loss/10 p-3 text-sm">
            <p>{t('debts.confirmDelete')}</p>
            <div className="flex gap-2">
              <Button variant="danger" className="flex-1" onClick={() => void run(() => deleteDebt(debt.id))}>
                {t('common.delete')}
              </Button>
              <Button variant="ghost" className="flex-1" onClick={() => setConfirmKey(null)}>
                {t('common.cancel')}
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="danger" onClick={() => setConfirmKey(`debt:${debt.id}`)}>
            {t('debts.deleteDebt')}
          </Button>
        )}
      </div>
    </Card>
  );
}
