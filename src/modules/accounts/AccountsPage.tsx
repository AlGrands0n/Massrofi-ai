import { useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { archiveAccount, createAccount, getAccountBalances, listAccounts, type NewAccountInput } from '../../database/repositories/accounts';
import { DEFAULT_CURRENCIES, parseMinor, getCurrency } from '../../services/finance/money';
import { errorMessage, useT } from '../../i18n/translate';
import { usePreferences } from '../../app/preferences';
import type { AccountType } from '../../types/finance';
import type { TranslationKey } from '../../i18n/en';
import { Button, Card, EmptyState, Field, Money, PageHeader, inputClass } from '../../components/common/ui';

const ACCOUNT_TYPES: readonly AccountType[] = ['cash_wallet', 'bank', 'e_wallet', 'savings', 'usd_cash', 'syp_cash', 'custom'];

const DEFAULT_ICON: Record<AccountType, string> = {
  cash_wallet: 'wallet',
  bank: 'landmark',
  e_wallet: 'smartphone',
  savings: 'piggy-bank',
  usd_cash: 'banknote',
  syp_cash: 'banknote',
  custom: 'circle',
};

const DEFAULT_COLOR = '#14b8a6';

export function AccountsPage() {
  const t = useT();
  const lang = usePreferences((s) => s.language);
  const [showForm, setShowForm] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [archivingId, setArchivingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('cash_wallet');
  const [currency, setCurrency] = useState('USD');
  const [initial, setInitial] = useState('');

  const data = useLiveQuery(async () => {
    const [accounts, balances] = await Promise.all([listAccounts(showArchived), getAccountBalances()]);
    return { accounts, balances };
  }, [showArchived]);

  function resetForm() {
    setName('');
    setType('cash_wallet');
    setCurrency('USD');
    setInitial('');
    setFormError(null);
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setFormError(null);
    try {
      const initialBalanceMinor = initial.trim() === '' ? 0 : parseMinor(initial, getCurrency(currency));
      const input: NewAccountInput = {
        name,
        type,
        currency,
        initialBalanceMinor,
        color: DEFAULT_COLOR,
        icon: DEFAULT_ICON[type],
      };
      await createAccount(input);
      resetForm();
      setShowForm(false);
    } catch (error) {
      setFormError(errorMessage(lang, error));
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive(id: string) {
    try {
      await archiveAccount(id);
    } catch (error) {
      setFormError(errorMessage(lang, error));
    } finally {
      setArchivingId(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('accounts.title')}
        action={
          !showForm ? (
            <Button onClick={() => setShowForm(true)}>{t('accounts.new')}</Button>
          ) : null
        }
      />

      {showForm ? (
        <Card>
          <form className="flex flex-col gap-4" onSubmit={handleCreate} noValidate>
            <Field label={t('accounts.name')}>
              <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} required />
            </Field>
            <Field label={t('accounts.type')}>
              <select className={inputClass} value={type} onChange={(e) => setType(e.target.value as AccountType)}>
                {ACCOUNT_TYPES.map((value) => (
                  <option key={value} value={value}>
                    {t(`type.${value}` as TranslationKey)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('accounts.currency')}>
              <select className={inputClass} value={currency} onChange={(e) => setCurrency(e.target.value)}>
                {DEFAULT_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} · {lang === 'ar' ? c.nameAr : c.nameEn}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('accounts.initialBalance')}>
              <input
                className={`${inputClass} num`}
                inputMode="decimal"
                dir="ltr"
                value={initial}
                onChange={(e) => setInitial(e.target.value)}
                placeholder="0.00"
              />
            </Field>
            {formError ? <p className="text-sm text-loss">{formError}</p> : null}
            <div className="flex gap-3">
              <Button type="submit" disabled={saving} className="flex-1">
                {t('common.save')}
              </Button>
              <Button
                variant="ghost"
                className="flex-1"
                onClick={() => {
                  resetForm();
                  setShowForm(false);
                }}
              >
                {t('common.cancel')}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      <label className="flex items-center gap-2 text-sm text-ink-muted">
        <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
        {t('accounts.showArchived')}
      </label>

      {!data ? (
        <p className="text-sm text-ink-muted">{t('common.loading')}</p>
      ) : data.accounts.length === 0 ? (
        <EmptyState message={t('accounts.empty')} />
      ) : (
        <ul className="flex flex-col gap-3">
          {data.accounts.map((account) => (
            <li key={account.id}>
              <Card className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate font-semibold">
                      {account.name}
                      {account.archived ? <span className="ms-2 text-xs text-ink-muted">({t('accounts.archived')})</span> : null}
                    </div>
                    <div className="text-xs text-ink-muted">{t(`type.${account.type}` as TranslationKey)}</div>
                  </div>
                  <div className="text-end">
                    <div className="text-xs text-ink-muted">{t('accounts.balance')}</div>
                    <Money minor={data.balances.get(account.id) ?? 0} currency={account.currency} />
                  </div>
                </div>
                {!account.archived ? (
                  archivingId === account.id ? (
                    <div className="flex flex-col gap-2 rounded-xl bg-loss/10 p-3 text-sm">
                      <p>{t('accounts.archiveConfirm')}</p>
                      <div className="flex gap-2">
                        <Button variant="danger" className="flex-1" onClick={() => handleArchive(account.id)}>
                          {t('common.confirm')}
                        </Button>
                        <Button variant="ghost" className="flex-1" onClick={() => setArchivingId(null)}>
                          {t('common.cancel')}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <Button variant="ghost" onClick={() => setArchivingId(account.id)}>
                      {t('common.archive')}
                    </Button>
                  )
                ) : null}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
