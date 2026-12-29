import { useState, type FormEvent } from 'react';
import type { Account, Category, Transaction, TransactionType } from '../../types/finance';
import { createTransaction, updateTransaction, type NewTransactionInput } from '../../database/repositories/transactions';
import { getCurrency, minorToDecimal, parseMinor } from '../../services/finance/money';
import { errorMessage, useT } from '../../i18n/translate';
import { usePreferences } from '../../app/preferences';
import { todayIso } from '../../utils/date';
import { Button, Card, Field, inputClass } from '../../components/common/ui';
import { accountLabel, categoryName } from './shared';

interface Props {
  accounts: readonly Account[];
  categories: readonly Category[];
  initialType: TransactionType;
  editing: Transaction | null;
  onDone: () => void;
}

export function TransactionForm({ accounts, categories, initialType, editing, onDone }: Props) {
  const t = useT();
  const lang = usePreferences((s) => s.language);
  const [type, setType] = useState<TransactionType>(editing?.type ?? initialType);
  const [accountId, setAccountId] = useState(editing?.accountId ?? accounts[0]?.id ?? '');
  const [categoryId, setCategoryId] = useState(editing?.categoryId ?? '');
  const [amount, setAmount] = useState(() =>
    editing ? minorToDecimal(editing.amountMinor, getCurrency(editing.currency).minorDigits) : '',
  );
  const [description, setDescription] = useState(editing?.description ?? '');
  const [date, setDate] = useState(editing?.date ?? todayIso());
  const [paymentMethod, setPaymentMethod] = useState(editing?.paymentMethod ?? '');
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [tags, setTags] = useState(editing?.tags.join(', ') ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const account = accounts.find((a) => a.id === accountId);
  const usableCategories = categories.filter((c) => c.kind === type && (!c.archived || c.id === categoryId));

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !account) return;
    if (!categoryId) {
      setError(t('error.CATEGORY_REQUIRED'));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const input: NewTransactionInput = {
        type,
        amountMinor: parseMinor(amount, getCurrency(account.currency)),
        currency: account.currency,
        accountId: account.id,
        categoryId,
        description,
        date,
        paymentMethod,
        notes,
        tags: tags.split(','),
      };
      if (editing) await updateTransaction(editing.id, input);
      else await createTransaction(input);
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
        <h2 className="font-semibold">
          {editing ? t('ops.editTitle') : type === 'expense' ? t('ops.addExpense') : t('ops.addIncome')}
        </h2>

        <div className="grid grid-cols-2 gap-2">
          {(['expense', 'income'] as const).map((value) => (
            <Button
              key={value}
              variant={type === value ? 'primary' : 'ghost'}
              aria-pressed={type === value}
              onClick={() => {
                setType(value);
                setCategoryId('');
              }}
            >
              {value === 'expense' ? t('ops.addExpense') : t('ops.addIncome')}
            </Button>
          ))}
        </div>

        <Field label={`${t('ops.amount')}${account ? ` (${account.currency})` : ''}`}>
          <input
            className={`${inputClass} num`}
            dir="ltr"
            inputMode="decimal"
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>

        <Field label={t('ops.account')}>
          <select className={inputClass} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {accountLabel(a)}
              </option>
            ))}
          </select>
        </Field>

        <Field label={t('ops.category')}>
          <select className={inputClass} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">—</option>
            {usableCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {categoryName(c, t)}
              </option>
            ))}
          </select>
        </Field>

        <Field label={t('ops.date')}>
          <input className={`${inputClass} num`} dir="ltr" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>

        <Field label={t('ops.description')}>
          <input className={inputClass} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>

        <Field label={`${t('ops.paymentMethod')} · ${t('common.optional')}`}>
          <input className={inputClass} value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} />
        </Field>

        <Field label={`${t('ops.notes')} · ${t('common.optional')}`}>
          <textarea className={`${inputClass} min-h-20 py-2`} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>

        <Field label={`${t('ops.tags')} · ${t('common.optional')}`}>
          <input className={inputClass} value={tags} onChange={(e) => setTags(e.target.value)} />
          <span className="text-xs text-ink-muted">{t('ops.tagsHint')}</span>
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
