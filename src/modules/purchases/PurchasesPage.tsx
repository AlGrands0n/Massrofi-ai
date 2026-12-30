import { useLiveQuery } from 'dexie-react-hooks';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { usePreferences } from '../../app/preferences';
import { getAccountBalances, listAccounts } from '../../database/repositories/accounts';
import {
  createPurchase,
  deletePurchase,
  listPurchases,
  setPurchaseStatus,
} from '../../database/repositories/purchases';
import { listTransactions } from '../../database/repositories/transactions';
import { errorMessage, useT } from '../../i18n/translate';
import { formatMinor, getCurrency, parseMinor, sumMinor } from '../../services/finance/money';
import { averageMonthlyNetMinor, planPurchase } from '../../services/finance/purchases';
import type { Purchase } from '../../types/finance';
import { todayIso } from '../../utils/date';
import { Button, Card, EmptyState, Field, Money, PageHeader, inputClass } from '../../components/common/ui';

export function PurchasesPage() {
  const t = useT();
  const [showForm, setShowForm] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const data = useLiveQuery(async () => {
    const [accounts, balances, transactions, purchases] = await Promise.all([
      listAccounts(),
      getAccountBalances(),
      listTransactions(),
      listPurchases(),
    ]);
    return { accounts, balances, transactions, purchases };
  }, []);

  if (!data) return <p className="text-sm text-ink-muted">{t('common.loading')}</p>;

  const today = todayIso();
  const currencies = [...new Set(data.accounts.map((a) => a.currency))];
  const statsFor = (currency: string) => ({
    availableMinor: sumMinor(
      data.accounts.filter((a) => a.currency === currency).map((a) => data.balances.get(a.id) ?? 0),
    ),
    surplusMinor: averageMonthlyNetMinor(data.transactions, currency, today),
  });

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('purchases.title')}
        action={
          !showForm && currencies.length > 0 ? <Button onClick={() => setShowForm(true)}>{t('purchases.new')}</Button> : null
        }
      />

      {currencies.length === 0 ? (
        <EmptyState
          message={t('purchases.needAccount')}
          action={
            <Link to="/accounts">
              <Button>{t('dashboard.addAccount')}</Button>
            </Link>
          }
        />
      ) : null}

      {showForm && currencies.length > 0 ? (
        <NewPurchaseForm currencies={currencies} onDone={() => setShowForm(false)} />
      ) : null}

      {actionError ? (
        <p role="alert" className="text-sm text-loss">
          {actionError}
        </p>
      ) : null}

      {data.purchases.length === 0 ? (
        currencies.length > 0 ? <EmptyState message={t('purchases.empty')} /> : null
      ) : (
        <ul className="flex flex-col gap-3">
          {data.purchases.map((purchase) => {
            const stats = statsFor(purchase.currency);
            return (
              <li key={purchase.id}>
                <PurchaseCard
                  purchase={purchase}
                  availableMinor={stats.availableMinor}
                  surplusMinor={stats.surplusMinor}
                  today={today}
                  onError={setActionError}
                />
              </li>
            );
          })}
        </ul>
      )}

      <p className="text-xs text-ink-muted">{t('purchases.surplusNote')}</p>
    </div>
  );
}

function NewPurchaseForm({ currencies, onDone }: { currencies: string[]; onDone: () => void }) {
  const t = useT();
  const lang = usePreferences((s) => s.language);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState(currencies[0] ?? '');
  const [targetDate, setTargetDate] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    try {
      const priceMinor = parseMinor(price, getCurrency(currency));
      await createPurchase({ name, priceMinor, currency, targetDate: targetDate || null });
      onDone();
    } catch (err) {
      setError(errorMessage(lang, err));
    }
  }

  return (
    <Card>
      <form className="flex flex-col gap-3" onSubmit={(e) => void submit(e)}>
        <Field label={t('purchases.name')}>
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('purchases.price')}>
            <input
              className={`${inputClass} num`}
              inputMode="decimal"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </Field>
          <Field label={t('purchases.currency')}>
            <select className={inputClass} value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {currencies.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label={t('purchases.targetDate')}>
          <input
            type="date"
            className={`${inputClass} num`}
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
          />
        </Field>
        {error ? (
          <p role="alert" className="text-sm text-loss">
            {error}
          </p>
        ) : null}
        <div className="flex gap-2">
          <Button type="submit">{t('purchases.add')}</Button>
          <Button variant="ghost" onClick={onDone}>
            {t('common.cancel')}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function PurchaseCard({
  purchase,
  availableMinor,
  surplusMinor,
  today,
  onError,
}: {
  purchase: Purchase;
  availableMinor: number;
  surplusMinor: number;
  today: string;
  onError: (message: string | null) => void;
}) {
  const t = useT();
  const lang = usePreferences((s) => s.language);
  const [confirming, setConfirming] = useState(false);
  const bought = purchase.status === 'bought';
  const def = getCurrency(purchase.currency);
  const plan = planPurchase({
    priceMinor: purchase.priceMinor,
    availableMinor,
    monthlySurplusMinor: surplusMinor,
    today,
    targetDate: purchase.targetDate,
  });

  async function run(action: () => Promise<unknown>) {
    onError(null);
    try {
      await action();
    } catch (err) {
      onError(errorMessage(lang, err));
    }
  }

  let outlook: string;
  if (plan.affordableNow) outlook = t('purchases.affordableNow');
  else if (plan.monthsNeeded !== null && plan.reachDate !== null) {
    outlook = t('purchases.reachEstimate', { date: plan.reachDate, months: plan.monthsNeeded });
  } else outlook = t('purchases.notReachable');

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate font-semibold">{purchase.name}</h3>
          <span className="text-xs text-ink-muted">{bought ? t('purchases.bought') : t('purchases.planned')}</span>
        </div>
        <Money minor={purchase.priceMinor} currency={purchase.currency} />
      </div>

      {bought ? null : (
        <>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-ink-muted">{t('purchases.available')}</dt>
              <dd>
                <Money minor={availableMinor} currency={purchase.currency} />
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">{t('purchases.surplus')}</dt>
              <dd>
                <Money minor={surplusMinor} currency={purchase.currency} tone={surplusMinor >= 0 ? 'gain' : 'loss'} signed />
              </dd>
            </div>
          </dl>

          <div className="flex flex-col gap-1 text-sm">
            <p className={plan.affordableNow ? 'text-gain' : ''}>{outlook}</p>
            {plan.requiredMonthlyMinor !== null && !plan.affordableNow ? (
              <>
                <p>
                  {t('purchases.requiredMonthly', {
                    amount: `${formatMinor(plan.requiredMonthlyMinor, def)} ${def.code}`,
                  })}
                </p>
                <p className={plan.onTrack ? 'text-gain' : 'text-loss'}>
                  {plan.onTrack ? t('purchases.onTrack') : t('purchases.behind')}
                </p>
              </>
            ) : null}
          </div>
        </>
      )}

      <div className="flex flex-wrap gap-2">
        <Button
          variant="ghost"
          onClick={() => void run(() => setPurchaseStatus(purchase.id, bought ? 'planned' : 'bought'))}
        >
          {bought ? t('purchases.reopen') : t('purchases.markBought')}
        </Button>
        {confirming ? (
          <>
            <Button variant="danger" onClick={() => void run(() => deletePurchase(purchase.id))}>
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
