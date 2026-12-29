import { useState, type FormEvent } from 'react';
import type { Account } from '../../types/finance';
import { createTransfer } from '../../database/repositories/transfers';
import { getCurrency, parseMinor } from '../../services/finance/money';
import { errorMessage, useT } from '../../i18n/translate';
import { usePreferences } from '../../app/preferences';
import { todayIso } from '../../utils/date';
import { Button, Card, Field, inputClass } from '../../components/common/ui';
import { accountLabel } from './shared';

interface Props {
  accounts: readonly Account[];
  onDone: () => void;
}

export function TransferForm({ accounts, onDone }: Props) {
  const t = useT();
  const lang = usePreferences((s) => s.language);
  const [fromId, setFromId] = useState(accounts[0]?.id ?? '');
  const [toId, setToId] = useState(accounts[1]?.id ?? accounts[0]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [rate, setRate] = useState('');
  const [date, setDate] = useState(todayIso());
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const from = accounts.find((a) => a.id === fromId);
  const to = accounts.find((a) => a.id === toId);
  const crossCurrency = Boolean(from && to && from.currency !== to.currency);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !from) return;
    setSaving(true);
    setError(null);
    try {
      await createTransfer({
        fromAccountId: fromId,
        toAccountId: toId,
        fromAmountMinor: parseMinor(amount, getCurrency(from.currency)),
        date,
        rate: crossCurrency ? rate : undefined,
        notes,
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
        <h2 className="font-semibold">{t('ops.addTransfer')}</h2>

        <Field label={t('ops.fromAccount')}>
          <select className={inputClass} value={fromId} onChange={(e) => setFromId(e.target.value)}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {accountLabel(a)}
              </option>
            ))}
          </select>
        </Field>

        <Field label={t('ops.toAccount')}>
          <select className={inputClass} value={toId} onChange={(e) => setToId(e.target.value)}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {accountLabel(a)}
              </option>
            ))}
          </select>
        </Field>

        <Field label={`${t('ops.amount')}${from ? ` (${from.currency})` : ''}`}>
          <input
            className={`${inputClass} num`}
            dir="ltr"
            inputMode="decimal"
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>

        {crossCurrency && from && to ? (
          <Field label={t('ops.rate')}>
            <input
              className={`${inputClass} num`}
              dir="ltr"
              inputMode="decimal"
              placeholder="0.00"
              value={rate}
              onChange={(e) => setRate(e.target.value)}
            />
            <span className="text-xs text-ink-muted">{t('ops.rateHint', { from: from.currency, to: to.currency })}</span>
          </Field>
        ) : from && to ? (
          <p className="text-xs text-ink-muted">{t('ops.sameCurrency')}</p>
        ) : null}

        <Field label={t('ops.date')}>
          <input className={`${inputClass} num`} dir="ltr" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>

        <Field label={`${t('ops.notes')} · ${t('common.optional')}`}>
          <textarea className={`${inputClass} min-h-20 py-2`} value={notes} onChange={(e) => setNotes(e.target.value)} />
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
