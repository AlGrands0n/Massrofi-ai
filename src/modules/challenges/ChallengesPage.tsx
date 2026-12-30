import { useLiveQuery } from 'dexie-react-hooks';
import { useState, type FormEvent } from 'react';
import { usePreferences } from '../../app/preferences';
import { listAccounts } from '../../database/repositories/accounts';
import {
  createChallenge,
  deleteChallenge,
  listChallengeChecks,
  listChallenges,
  setWeekChecked,
} from '../../database/repositories/challenges';
import { listTransactions } from '../../database/repositories/transactions';
import type { TranslationKey } from '../../i18n/en';
import { errorMessage, useT } from '../../i18n/translate';
import {
  challengeTotalMinor,
  currentWeek,
  noSpendProgress,
  savingsProgress,
  weekPlan,
} from '../../services/finance/challenges';
import { formatMinor, getCurrency, parseMinor, type CurrencyDef } from '../../services/finance/money';
import type { Challenge, ChallengeCheck, ChallengeKind, Transaction } from '../../types/finance';
import { todayIso } from '../../utils/date';
import { Button, Card, EmptyState, Field, Money, PageHeader, inputClass } from '../../components/common/ui';

const KIND_KEY: Record<ChallengeKind, TranslationKey> = {
  ladder: 'challenges.kind.ladder',
  fixed: 'challenges.kind.fixed',
  nospend: 'challenges.kind.nospend',
};

export function ChallengesPage() {
  const t = useT();
  const [showForm, setShowForm] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const data = useLiveQuery(async () => {
    const [accounts, challenges, checks, transactions] = await Promise.all([
      listAccounts(),
      listChallenges(),
      listChallengeChecks(),
      listTransactions(),
    ]);
    return { accounts, challenges, checks, transactions };
  }, []);

  if (!data) return <p className="text-sm text-ink-muted">{t('common.loading')}</p>;

  const today = todayIso();
  const currencies = [...new Set(data.accounts.map((a) => a.currency))];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('challenges.title')}
        action={
          !showForm && currencies.length > 0 ? <Button onClick={() => setShowForm(true)}>{t('challenges.new')}</Button> : null
        }
      />

      {currencies.length === 0 ? <EmptyState message={t('challenges.needAccount')} /> : null}

      {showForm && currencies.length > 0 ? (
        <NewChallengeForm currencies={currencies} today={today} onDone={() => setShowForm(false)} />
      ) : null}

      {actionError ? (
        <p role="alert" className="text-sm text-loss">
          {actionError}
        </p>
      ) : null}

      {data.challenges.length === 0 ? (
        currencies.length > 0 && !showForm ? <EmptyState message={t('challenges.empty')} /> : null
      ) : (
        <ul className="flex flex-col gap-3">
          {data.challenges.map((challenge) => (
            <li key={challenge.id}>
              <ChallengeCard
                challenge={challenge}
                checks={data.checks.filter((c) => c.challengeId === challenge.id)}
                transactions={data.transactions}
                today={today}
                onError={setActionError}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Parses a money field, or returns null while it is empty or not yet valid (used for the preview). */
function tryParse(text: string, def: CurrencyDef): number | null {
  if (text.trim() === '') return null;
  try {
    return parseMinor(text, def);
  } catch {
    return null;
  }
}

function NewChallengeForm({ currencies, today, onDone }: { currencies: string[]; today: string; onDone: () => void }) {
  const t = useT();
  const lang = usePreferences((s) => s.language);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<ChallengeKind>('ladder');
  const [currency, setCurrency] = useState(currencies[0] ?? '');
  const [stepText, setStepText] = useState('');
  const [lengthText, setLengthText] = useState('');
  const [startDate, setStartDate] = useState(today);
  const [error, setError] = useState<string | null>(null);

  const isNoSpend = kind === 'nospend';
  const length = Number(lengthText);
  const def = getCurrency(currency);
  const stepPreview = isNoSpend ? null : tryParse(stepText, def);
  const totalPreview =
    stepPreview !== null && Number.isSafeInteger(length) && length >= 1 && kind !== 'nospend'
      ? challengeTotalMinor({ kind, stepMinor: stepPreview, length })
      : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    try {
      const stepMinor = isNoSpend ? 0 : parseMinor(stepText, getCurrency(currency));
      await createChallenge({ name, kind, currency, stepMinor, length, startDate });
      onDone();
    } catch (err) {
      setError(errorMessage(lang, err));
    }
  }

  return (
    <Card>
      <form className="flex flex-col gap-3" onSubmit={(e) => void submit(e)}>
        <Field label={t('challenges.name')}>
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('challenges.kindLabel')}>
            <select className={inputClass} value={kind} onChange={(e) => setKind(e.target.value as ChallengeKind)}>
              <option value="ladder">{t('challenges.kind.ladder')}</option>
              <option value="fixed">{t('challenges.kind.fixed')}</option>
              <option value="nospend">{t('challenges.kind.nospend')}</option>
            </select>
          </Field>
          <Field label={t('challenges.currency')}>
            <select className={inputClass} value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {currencies.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {isNoSpend ? null : (
          <Field label={t(kind === 'ladder' ? 'challenges.stepLadder' : 'challenges.stepFixed')}>
            <input
              className={`${inputClass} num`}
              inputMode="decimal"
              value={stepText}
              onChange={(e) => setStepText(e.target.value)}
            />
          </Field>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label={t(isNoSpend ? 'challenges.lengthDays' : 'challenges.lengthWeeks')}>
            <input
              className={`${inputClass} num`}
              inputMode="numeric"
              value={lengthText}
              onChange={(e) => setLengthText(e.target.value)}
            />
          </Field>
          <Field label={t('challenges.startDate')}>
            <input
              type="date"
              className={`${inputClass} num`}
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </Field>
        </div>
        {totalPreview !== null ? (
          <p className="text-sm text-ink-muted">
            {t('challenges.totalPreview', { amount: `${formatMinor(totalPreview, def)} ${def.code}` })}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-loss">
            {error}
          </p>
        ) : null}
        <div className="flex gap-2">
          <Button type="submit">{t('challenges.add')}</Button>
          <Button variant="ghost" onClick={onDone}>
            {t('common.cancel')}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function ChallengeCard({
  challenge,
  checks,
  transactions,
  today,
  onError,
}: {
  challenge: Challenge;
  checks: readonly ChallengeCheck[];
  transactions: readonly Transaction[];
  today: string;
  onError: (message: string | null) => void;
}) {
  const t = useT();
  const lang = usePreferences((s) => s.language);
  const [confirming, setConfirming] = useState(false);

  async function run(action: () => Promise<unknown>) {
    onError(null);
    try {
      await action();
    } catch (err) {
      onError(errorMessage(lang, err));
    }
  }

  return (
    <Card className="flex flex-col gap-3">
      <div className="min-w-0">
        <h3 className="truncate font-semibold">{challenge.name}</h3>
        <span className="text-xs text-ink-muted">
          {t(KIND_KEY[challenge.kind])} · {t('challenges.startsOn', { date: challenge.startDate })}
        </span>
      </div>

      {challenge.kind === 'nospend' ? (
        <NoSpendSection challenge={challenge} transactions={transactions} today={today} />
      ) : (
        <SavingsSection
          challenge={challenge}
          checks={checks}
          today={today}
          onToggle={(week, checked) => void run(() => setWeekChecked(challenge.id, week, checked))}
        />
      )}

      <div className="flex gap-2">
        {confirming ? (
          <>
            <Button variant="danger" onClick={() => void run(() => deleteChallenge(challenge.id))}>
              {t('common.confirm')}
            </Button>
            <Button variant="ghost" onClick={() => setConfirming(false)}>
              {t('common.cancel')}
            </Button>
          </>
        ) : (
          <Button variant="ghost" onClick={() => setConfirming(true)}>
            {t('common.delete')}
          </Button>
        )}
      </div>
    </Card>
  );
}

function SavingsSection({
  challenge,
  checks,
  today,
  onToggle,
}: {
  challenge: Challenge;
  checks: readonly ChallengeCheck[];
  today: string;
  onToggle: (week: number, checked: boolean) => void;
}) {
  const t = useT();
  const def = getCurrency(challenge.currency);
  const progress = savingsProgress(challenge, checks);
  const checked = new Set(checks.map((c) => c.week));
  const week = currentWeek(challenge, today);
  const percent = progress.targetMinor > 0 ? Math.round((progress.savedMinor * 100) / progress.targetMinor) : 0;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span>
          {t('challenges.saved')}: <Money minor={progress.savedMinor} currency={challenge.currency} />
        </span>
        <span className="num text-ink-muted">
          {progress.checkedWeeks}/{progress.totalWeeks}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-border">
        <div className="h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
      </div>
      <p className="text-xs text-ink-muted">
        {t('challenges.target')}: {formatMinor(progress.targetMinor, def)} {def.code}
      </p>

      <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6">
        {weekPlan(challenge).map(({ week: number, amountMinor }) => {
          const isChecked = checked.has(number);
          const isCurrent = number === week;
          return (
            <li key={number}>
              <button
                type="button"
                aria-pressed={isChecked}
                aria-label={t('challenges.weekLabel', { week: number })}
                onClick={() => onToggle(number, !isChecked)}
                className={`flex w-full flex-col items-center gap-0.5 rounded-xl border p-1.5 text-xs ${
                  isChecked ? 'border-accent bg-accent/15 text-accent' : 'border-surface-border'
                } ${isCurrent ? 'ring-1 ring-accent' : ''}`}
              >
                <span className="num font-semibold">{number}</span>
                <span className="num text-ink-muted">{formatMinor(amountMinor, def)}</span>
              </button>
            </li>
          );
        })}
      </ul>

      {progress.completed ? <p className="text-sm text-gain">{t('challenges.completed')}</p> : null}
    </div>
  );
}

function NoSpendSection({
  challenge,
  transactions,
  today,
}: {
  challenge: Challenge;
  transactions: readonly Transaction[];
  today: string;
}) {
  const t = useT();
  const progress = noSpendProgress(challenge, transactions, today);

  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-3 gap-3 text-sm">
        <div>
          <dt className="text-ink-muted">{t('challenges.noSpendDays')}</dt>
          <dd className="num font-semibold">
            {progress.noSpendDays}/{progress.targetDays}
          </dd>
        </div>
        <div>
          <dt className="text-ink-muted">{t('challenges.spentDays')}</dt>
          <dd className="num font-semibold">{progress.spentDays}</dd>
        </div>
        <div>
          <dt className="text-ink-muted">{t('challenges.daysLeft')}</dt>
          <dd className="num font-semibold">{Math.max(0, progress.targetDays - progress.elapsedDays)}</dd>
        </div>
      </dl>
      {progress.completed ? <p className="text-sm text-gain">{t('challenges.completed')}</p> : null}
      {progress.spentDays > 0 && !progress.completed ? (
        <p className="text-xs text-ink-muted">{t('challenges.spentNote')}</p>
      ) : null}
    </div>
  );
}
