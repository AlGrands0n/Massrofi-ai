import { useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { listAccounts } from '../../database/repositories/accounts';
import {
  addContribution,
  createSavingsGoal,
  deleteContribution,
  deleteSavingsGoal,
  listContributions,
  listSavingsGoals,
  updateSavingsGoal,
} from '../../database/repositories/savings';
import { usePreferences } from '../../app/preferences';
import { errorMessage, useT } from '../../i18n/translate';
import type { TranslationKey } from '../../i18n/en';
import { DEFAULT_CURRENCIES, getCurrency, parseMinor } from '../../services/finance/money';
import { goalProgress } from '../../services/finance/savings';
import { todayIso } from '../../utils/date';
import type { Account, ContributionKind, SavingsContribution, SavingsGoal, SavingsPriority } from '../../types/finance';
import { Button, Card, EmptyState, Field, Money, PageHeader, inputClass } from '../../components/common/ui';

const PRIORITIES: readonly SavingsPriority[] = ['high', 'medium', 'low'];

export function SavingsPage() {
  const t = useT();
  const [showForm, setShowForm] = useState(false);
  const data = useLiveQuery(async () => {
    const [goals, contributions, accounts] = await Promise.all([
      listSavingsGoals(),
      listContributions(),
      listAccounts(),
    ]);
    return { goals, contributions, accounts };
  }, []);

  if (!data) return <p className="text-sm text-ink-muted">{t('common.loading')}</p>;
  const today = todayIso();

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('savings.title')}
        action={!showForm ? <Button onClick={() => setShowForm(true)}>{t('savings.new')}</Button> : null}
      />

      {showForm ? <NewGoalForm onDone={() => setShowForm(false)} /> : null}

      {data.goals.length === 0 ? (
        <EmptyState message={t('savings.noGoals')} />
      ) : (
        <ul className="flex flex-col gap-3">
          {data.goals.map((goal) => (
            <li key={goal.id}>
              <GoalCard
                goal={goal}
                contributions={data.contributions.filter((c) => c.goalId === goal.id)}
                accounts={data.accounts}
                today={today}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function NewGoalForm({ onDone }: { onDone: () => void }) {
  const t = useT();
  const lang = usePreferences((s) => s.language);
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [target, setTarget] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [priority, setPriority] = useState<SavingsPriority>('medium');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await createSavingsGoal({
        name,
        targetMinor: parseMinor(target, getCurrency(currency)),
        currency,
        targetDate: targetDate || null,
        description,
        priority,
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
        <Field label={t('savings.name')}>
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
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
        <Field label={`${t('savings.target')} (${currency})`}>
          <input className={`${inputClass} num`} dir="ltr" inputMode="decimal" placeholder="0.00" value={target} onChange={(e) => setTarget(e.target.value)} />
        </Field>
        <Field label={`${t('savings.targetDate')} · ${t('common.optional')}`}>
          <input className={`${inputClass} num`} dir="ltr" type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
        </Field>
        <Field label={t('savings.priority')}>
          <select className={inputClass} value={priority} onChange={(e) => setPriority(e.target.value as SavingsPriority)}>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {t(`savings.priority.${p}` as TranslationKey)}
              </option>
            ))}
          </select>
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

interface GoalCardProps {
  goal: SavingsGoal;
  contributions: SavingsContribution[];
  accounts: Account[];
  today: string;
}

function GoalCard({ goal, contributions, accounts, today }: GoalCardProps) {
  const t = useT();
  const lang = usePreferences((s) => s.language);
  const def = getCurrency(goal.currency);
  const progress = goalProgress(goal, contributions, today);
  const eligible = accounts.filter((a) => !a.archived && a.currency === goal.currency);

  const [recordOpen, setRecordOpen] = useState(false);
  const [kind, setKind] = useState<ContributionKind>('deposit');
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState('');
  const [date, setDate] = useState(today);
  const [notes, setNotes] = useState('');
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const selectedAccount = eligible.some((a) => a.id === accountId) ? accountId : (eligible[0]?.id ?? '');

  async function run(action: () => Promise<unknown>, onSuccess?: () => void) {
    setError(null);
    try {
      await action();
      onSuccess?.();
    } catch (err) {
      setError(errorMessage(lang, err));
    }
  }

  async function handleRecord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    await run(
      () =>
        addContribution({
          goalId: goal.id,
          kind,
          amountMinor: parseMinor(amount, def),
          accountId: selectedAccount,
          date,
          notes,
        }),
      () => {
        setAmount('');
        setNotes('');
        setRecordOpen(false);
      },
    );
    setSaving(false);
  }

  const recent = [...contributions].slice(0, 10);

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate font-semibold">
            {goal.name}
            {goal.status === 'cancelled' ? <span className="ms-2 text-xs text-ink-muted">({t('savings.cancelled')})</span> : null}
          </div>
          <div className="text-xs text-ink-muted">{t(`savings.priority.${goal.priority}` as TranslationKey)}</div>
        </div>
        <div className="text-end">
          <div className="text-xs text-ink-muted">{t('savings.target')}</div>
          <Money minor={goal.targetMinor} currency={goal.currency} />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="h-2 w-full overflow-hidden rounded-full bg-surface-raised" role="progressbar" aria-valuenow={progress.percent} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-gain transition-all" style={{ width: `${progress.percent}%` }} />
        </div>
        <div className="flex items-center justify-between text-sm">
          <span className="num text-ink-muted">{progress.percent}%</span>
          {progress.complete ? <span className="font-semibold text-gain">{t('savings.reached')}</span> : null}
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-ink-muted">{t('savings.saved')}</dt>
          <dd>
            <Money minor={progress.savedMinor} currency={goal.currency} />
          </dd>
        </div>
        <div>
          <dt className="text-ink-muted">{t('savings.remaining')}</dt>
          <dd>
            <Money minor={progress.remainingMinor} currency={goal.currency} />
          </dd>
        </div>
        {progress.requiredMonthlyMinor !== null ? (
          <div>
            <dt className="text-ink-muted">{t('savings.required')}</dt>
            <dd>
              <Money minor={progress.requiredMonthlyMinor} currency={goal.currency} />
            </dd>
          </div>
        ) : null}
        <div>
          <dt className="text-ink-muted">{t('savings.estimated')}</dt>
          <dd className="num">{progress.estimatedCompletion ?? t('savings.noEstimate')}</dd>
        </div>
      </dl>

      {goal.status === 'active' ? (
        recordOpen ? (
          eligible.length === 0 ? (
            <p className="text-sm text-loss">{t('savings.noAccount', { currency: goal.currency })}</p>
          ) : (
            <form className="flex flex-col gap-3 rounded-xl bg-surface-raised p-3" onSubmit={handleRecord} noValidate>
              <div className="grid grid-cols-2 gap-2">
                {(['deposit', 'withdrawal'] as const).map((value) => (
                  <Button key={value} variant={kind === value ? 'primary' : 'ghost'} aria-pressed={kind === value} onClick={() => setKind(value)}>
                    {t(`savings.kind.${value}` as TranslationKey)}
                  </Button>
                ))}
              </div>
              <Field label={`${t('ops.amount')} (${goal.currency})`}>
                <input className={`${inputClass} num`} dir="ltr" inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </Field>
              <Field label={t('ops.account')}>
                <select className={inputClass} value={selectedAccount} onChange={(e) => setAccountId(e.target.value)}>
                  {eligible.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t('ops.date')}>
                <input className={`${inputClass} num`} dir="ltr" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </Field>
              <Field label={`${t('ops.notes')} · ${t('common.optional')}`}>
                <input className={inputClass} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </Field>
              <div className="flex gap-2">
                <Button type="submit" disabled={saving} className="flex-1">
                  {t('common.save')}
                </Button>
                <Button variant="ghost" className="flex-1" onClick={() => setRecordOpen(false)}>
                  {t('common.cancel')}
                </Button>
              </div>
            </form>
          )
        ) : (
          <Button variant="ghost" onClick={() => setRecordOpen(true)}>
            {t('savings.addRecord')}
          </Button>
        )
      ) : null}

      {error ? <p className="text-sm text-loss">{error}</p> : null}

      {recent.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-ink-muted">{t('savings.records')}</h3>
          <ul className="flex flex-col divide-y divide-surface-border">
            {recent.map((c) => {
              const key = `rec:${c.id}`;
              const accountName = accounts.find((a) => a.id === c.accountId)?.name ?? '—';
              return (
                <li key={c.id} className="flex flex-col gap-2 py-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 text-sm">
                      <div className="font-medium">{t(`savings.kind.${c.kind}` as TranslationKey)}</div>
                      <div className="truncate text-xs text-ink-muted">
                        {accountName} · <span className="num">{c.date}</span>
                      </div>
                    </div>
                    <Money
                      minor={c.kind === 'deposit' ? c.amountMinor : -c.amountMinor}
                      currency={c.currency}
                      tone={c.kind === 'deposit' ? 'gain' : 'loss'}
                      signed
                    />
                  </div>
                  {confirmKey === key ? (
                    <div className="flex flex-col gap-2 rounded-xl bg-loss/10 p-3 text-sm">
                      <p>{t('savings.confirmDeleteRecord')}</p>
                      <div className="flex gap-2">
                        <Button variant="danger" className="flex-1" onClick={() => void run(() => deleteContribution(c.id), () => setConfirmKey(null))}>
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

      <div className="flex flex-wrap gap-2 border-t border-surface-border pt-3">
        {goal.status === 'active' ? (
          <Button variant="ghost" onClick={() => void run(() => updateSavingsGoal(goal.id, { status: 'cancelled' }))}>
            {t('savings.cancelGoal')}
          </Button>
        ) : null}
        {confirmKey === `goal:${goal.id}` ? (
          <div className="flex w-full flex-col gap-2 rounded-xl bg-loss/10 p-3 text-sm">
            <p>{t('savings.confirmDeleteGoal')}</p>
            <div className="flex gap-2">
              <Button variant="danger" className="flex-1" onClick={() => void run(() => deleteSavingsGoal(goal.id))}>
                {t('common.delete')}
              </Button>
              <Button variant="ghost" className="flex-1" onClick={() => setConfirmKey(null)}>
                {t('common.cancel')}
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="danger" onClick={() => setConfirmKey(`goal:${goal.id}`)}>
            {t('savings.deleteGoal')}
          </Button>
        )}
      </div>
    </Card>
  );
}
