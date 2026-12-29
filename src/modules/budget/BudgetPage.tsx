import { useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { createBudget, deleteBudget, listBudgets, updateBudget } from '../../database/repositories/budgets';
import { listCategories } from '../../database/repositories/categories';
import { listTransactions } from '../../database/repositories/transactions';
import { usePreferences } from '../../app/preferences';
import { errorMessage, useT } from '../../i18n/translate';
import type { TranslationKey } from '../../i18n/en';
import { DEFAULT_CURRENCIES, getCurrency, minorToDecimal, parseMinor } from '../../services/finance/money';
import { budgetStatus, type BudgetStatus } from '../../services/finance/budgets';
import { lastDayOfMonth, todayIso } from '../../utils/date';
import type { Budget, BudgetPeriodKind, Category } from '../../types/finance';
import { Button, Card, EmptyState, Field, Money, PageHeader, inputClass } from '../../components/common/ui';
import { categoryName } from '../operations/shared';

/** Weeks start on Saturday (0 = Sunday … 6 = Saturday). Shown to the user on the form. */
const WEEK_STARTS_ON = 6;
const PERIOD_KINDS: readonly BudgetPeriodKind[] = ['monthly', 'weekly', 'custom'];
const ALERT_LEVELS: readonly number[] = [50, 75, 90, 100];

export function BudgetPage() {
  const t = useT();
  const [showForm, setShowForm] = useState(false);
  const data = useLiveQuery(async () => {
    const [budgets, transactions, categories] = await Promise.all([
      listBudgets(),
      listTransactions(),
      listCategories('expense', true),
    ]);
    return { budgets, transactions, categories };
  }, []);

  if (!data) return <p className="text-sm text-ink-muted">{t('common.loading')}</p>;
  const today = todayIso();

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('budget.title')}
        action={!showForm ? <Button onClick={() => setShowForm(true)}>{t('budget.new')}</Button> : null}
      />

      {showForm ? <BudgetForm categories={data.categories} editing={null} onDone={() => setShowForm(false)} /> : null}

      {data.budgets.length === 0 ? (
        <EmptyState message={t('budget.empty')} />
      ) : (
        <ul className="flex flex-col gap-3">
          {data.budgets.map((budget) => (
            <li key={budget.id}>
              <BudgetCard
                budget={budget}
                status={budgetStatus(budget, data.transactions, today, WEEK_STARTS_ON)}
                categories={data.categories}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

interface BudgetFormProps {
  categories: Category[];
  /** Null creates a budget; a budget is edited in place. */
  editing: Budget | null;
  onDone: () => void;
}

/**
 * Creates or edits a budget. When editing, the currency and period type are fixed: the repository
 * keeps them because past periods were measured with them.
 */
function BudgetForm({ categories, editing, onDone }: BudgetFormProps) {
  const t = useT();
  const lang = usePreferences((s) => s.language);
  const today = todayIso();
  const [name, setName] = useState(editing?.name ?? '');
  const [currency, setCurrency] = useState(editing?.currency ?? 'USD');
  const [amount, setAmount] = useState(editing ? minorToDecimal(editing.amountMinor, getCurrency(editing.currency).minorDigits) : '');
  const [periodKind, setPeriodKind] = useState<BudgetPeriodKind>(editing?.periodKind ?? 'monthly');
  const [startDate, setStartDate] = useState(editing?.startDate ?? `${today.slice(0, 7)}-01`);
  const [endDate, setEndDate] = useState(editing?.endDate ?? lastDayOfMonth(today));
  const [categoryId, setCategoryId] = useState(editing?.categoryId ?? '');
  const [rolloverEnabled, setRolloverEnabled] = useState(editing?.rolloverEnabled ?? false);
  const [thresholds, setThresholds] = useState<number[]>(editing ? [...editing.thresholds] : [...ALERT_LEVELS]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isCustom = periodKind === 'custom';

  function toggleThreshold(level: number) {
    setThresholds((current) => (current.includes(level) ? current.filter((v) => v !== level) : [...current, level]));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const amountMinor = parseMinor(amount, getCurrency(currency));
      if (editing) {
        await updateBudget(editing.id, {
          name,
          amountMinor,
          startDate,
          endDate: isCustom ? endDate : null,
          categoryId: categoryId || null,
          rolloverEnabled: !isCustom && rolloverEnabled,
          thresholds,
        });
      } else {
        await createBudget({
          name,
          amountMinor,
          currency,
          periodKind,
          startDate,
          endDate: isCustom ? endDate : null,
          categoryId: categoryId || null,
          rolloverEnabled: !isCustom && rolloverEnabled,
          thresholds,
        });
      }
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
        <Field label={t('budget.name')}>
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={t('accounts.currency')}>
          <select className={inputClass} value={currency} disabled={editing !== null} onChange={(e) => setCurrency(e.target.value)}>
            {DEFAULT_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code}
              </option>
            ))}
          </select>
        </Field>
        <Field label={`${t('budget.amount')} (${currency})`}>
          <input className={`${inputClass} num`} dir="ltr" inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label={t('budget.period')}>
          <select
            className={inputClass}
            value={periodKind}
            disabled={editing !== null}
            onChange={(e) => setPeriodKind(e.target.value as BudgetPeriodKind)}
          >
            {PERIOD_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {t(`budget.period.${kind}` as TranslationKey)}
              </option>
            ))}
          </select>
        </Field>
        {periodKind === 'weekly' ? <p className="-mt-2 text-xs text-ink-muted">{t('budget.weekHint')}</p> : null}
        <Field label={t('budget.startDate')}>
          <input className={`${inputClass} num`} dir="ltr" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </Field>
        {isCustom ? (
          <Field label={t('budget.endDate')}>
            <input className={`${inputClass} num`} dir="ltr" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </Field>
        ) : null}
        <Field label={`${t('budget.category')} · ${t('common.optional')}`}>
          <select className={inputClass} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">{t('budget.allExpenses')}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {categoryName(c, t)}
              </option>
            ))}
          </select>
        </Field>

        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-1 h-5 w-5 accent-accent"
            checked={!isCustom && rolloverEnabled}
            disabled={isCustom}
            onChange={(e) => setRolloverEnabled(e.target.checked)}
          />
          <span className="flex flex-col gap-0.5">
            <span className="font-medium">{t('budget.rollover')}</span>
            <span className="text-xs text-ink-muted">{t('budget.rolloverHint')}</span>
          </span>
        </label>

        <div className="flex flex-col gap-2 text-sm">
          <span className="font-medium text-ink-muted">{t('budget.alerts')}</span>
          <div className="flex flex-wrap gap-2">
            {ALERT_LEVELS.map((level) => {
              const on = thresholds.includes(level);
              return (
                <Button key={level} variant={on ? 'primary' : 'ghost'} aria-pressed={on} onClick={() => toggleThreshold(level)}>
                  <span className="num">{level}%</span>
                </Button>
              );
            })}
          </div>
        </div>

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

interface BudgetCardProps {
  budget: Budget;
  status: BudgetStatus;
  categories: Category[];
}

function BudgetCard({ budget, status, categories }: BudgetCardProps) {
  const t = useT();
  const lang = usePreferences((s) => s.language);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (editing) {
    return <BudgetForm categories={categories} editing={budget} onDone={() => setEditing(false)} />;
  }

  const scope =
    budget.categoryId === null ? t('budget.allExpenses') : categoryName(categories.find((c) => c.id === budget.categoryId), t) || '—';
  const barWidth = Math.min(100, status.usagePercent ?? 0);
  const reached = new Set(status.crossedThresholds);

  async function handleDelete() {
    setError(null);
    try {
      await deleteBudget(budget.id);
    } catch (err) {
      setError(errorMessage(lang, err));
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate font-semibold">{budget.name}</div>
          <div className="text-xs text-ink-muted">
            {scope} · {t(`budget.period.${budget.periodKind}` as TranslationKey)}
          </div>
          <div className="num text-xs text-ink-muted" dir="ltr">
            {status.period.start} – {status.period.end}
          </div>
        </div>
        <div className="text-end">
          <div className="text-xs text-ink-muted">{t('budget.limit')}</div>
          <Money minor={status.limitMinor} currency={budget.currency} />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div
          className="h-2 w-full overflow-hidden rounded-full bg-surface-raised"
          role="progressbar"
          aria-valuenow={barWidth}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className={`h-full rounded-full transition-all ${status.exceeded ? 'bg-loss' : 'bg-accent'}`} style={{ width: `${barWidth}%` }} />
        </div>
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="num text-ink-muted">{status.usagePercent === null ? '—' : `${status.usagePercent}%`}</span>
          <div className="flex flex-wrap justify-end gap-2">
            {budget.thresholds.map((level) => (
              <span
                key={level}
                className={`num rounded-full px-2.5 py-1 text-xs font-semibold ${reached.has(level) ? 'bg-loss/15 text-loss' : 'bg-surface-raised text-ink-muted'}`}
              >
                {level}%
              </span>
            ))}
          </div>
        </div>
        {status.usagePercent === null ? <p className="text-sm text-ink-muted">{t('budget.noLimit')}</p> : null}
      </div>

      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-ink-muted">{t('budget.spent')}</dt>
          <dd>
            <Money minor={status.spentMinor} currency={budget.currency} />
          </dd>
        </div>
        <div>
          <dt className="text-ink-muted">{status.exceeded ? t('budget.overBy') : t('budget.remaining')}</dt>
          <dd>
            <Money
              minor={status.exceeded ? status.spentMinor - status.limitMinor : status.remainingMinor}
              currency={budget.currency}
              tone={status.exceeded ? 'loss' : 'gain'}
            />
          </dd>
        </div>
        <div>
          <dt className="text-ink-muted">{t('budget.averageDaily')}</dt>
          <dd>
            <Money minor={status.averageDailyMinor} currency={budget.currency} />
          </dd>
        </div>
        <div>
          <dt className="text-ink-muted">{t('budget.projected')}</dt>
          <dd>
            <Money minor={status.expectedEndMinor} currency={budget.currency} tone={status.willExceed ? 'loss' : undefined} />
          </dd>
        </div>
        {budget.rolloverEnabled ? (
          <div>
            <dt className="text-ink-muted">{t('budget.carried')}</dt>
            <dd>
              <Money minor={status.carryMinor} currency={budget.currency} signed />
            </dd>
          </div>
        ) : null}
      </dl>

      <div className="flex flex-col gap-1 text-sm text-ink-muted">
        <span className="num">{t('budget.daysLeft', { count: status.daysRemaining })}</span>
        {status.willExceed && !status.exceeded ? <span className="font-semibold text-loss">{t('budget.willExceed')}</span> : null}
      </div>

      {error ? <p className="text-sm text-loss">{error}</p> : null}

      <div className="flex flex-wrap gap-2 border-t border-surface-border pt-3">
        {confirmDelete ? (
          <div className="flex w-full flex-col gap-2 rounded-xl bg-loss/10 p-3 text-sm">
            <p>{t('budget.confirmDelete')}</p>
            <div className="flex gap-2">
              <Button variant="danger" className="flex-1" onClick={() => void handleDelete()}>
                {t('common.delete')}
              </Button>
              <Button variant="ghost" className="flex-1" onClick={() => setConfirmDelete(false)}>
                {t('common.cancel')}
              </Button>
            </div>
          </div>
        ) : (
          <>
            <Button variant="ghost" onClick={() => setEditing(true)}>
              {t('common.edit')}
            </Button>
            <Button variant="danger" onClick={() => setConfirmDelete(true)}>
              {t('budget.deleteBudget')}
            </Button>
          </>
        )}
      </div>
    </Card>
  );
}
