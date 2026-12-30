import { useState, type ReactNode } from 'react';
import { usePreferences } from '../../app/preferences';
import { errorMessage, useT } from '../../i18n/translate';
import type { TranslationKey } from '../../i18n/en';
import { DEFAULT_CURRENCIES, convertMinor, getCurrency, parseDecimal, parseMinor, toSafeNumber, type CurrencyDef } from '../../services/finance/money';
import { installmentPlan, percentOf, splitEvenly } from '../../services/finance/calculators';
import { Card, Field, Money, PageHeader, inputClass } from '../../components/common/ui';

export function CalculatorsPage() {
  const t = useT();
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t('calc.title')} />
      <PercentCalculator />
      <SplitCalculator />
      <InstallmentCalculator />
      <CurrencyCalculator />
    </div>
  );
}

/** Errors are shown as text, so a calculator never crashes on a half-typed value. */
function useErrorText(): (err: unknown) => string {
  const lang = usePreferences((s) => s.language);
  return (err) => errorMessage(lang, err);
}

function CalculatorCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="flex flex-col gap-4">
      <h2 className="font-semibold">{title}</h2>
      {children}
    </Card>
  );
}

function AmountFields({
  amount,
  currency,
  onAmount,
  onCurrency,
}: {
  amount: string;
  currency: string;
  onAmount: (value: string) => void;
  onCurrency: (code: string) => void;
}) {
  const t = useT();
  return (
    <>
      <Field label={`${t('ops.amount')} (${currency})`}>
        <input className={`${inputClass} num`} dir="ltr" inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => onAmount(e.target.value)} />
      </Field>
      <Field label={t('accounts.currency')}>
        <select className={inputClass} value={currency} onChange={(e) => onCurrency(e.target.value)}>
          {DEFAULT_CURRENCIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.code}
            </option>
          ))}
        </select>
      </Field>
    </>
  );
}

function NumberField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <Field label={label}>
      <input className={`${inputClass} num`} dir="ltr" inputMode="decimal" placeholder="0" value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

function ResultRow({ label, minor, currency }: { label: string; minor: number; currency: string }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-ink-muted">{label}</span>
      <Money minor={minor} currency={currency} />
    </div>
  );
}

/** Summarises shares that differ by at most one minor unit: one value, or two values with their counts. */
function SharesSummary({
  shares,
  currency,
  equal,
  larger,
  smaller,
}: {
  shares: number[];
  currency: string;
  equal: TranslationKey;
  larger: TranslationKey;
  smaller: TranslationKey;
}) {
  const t = useT();
  const high = Math.max(...shares);
  const low = Math.min(...shares);
  if (high === low) return <ResultRow label={t(equal)} minor={high} currency={currency} />;
  const highCount = shares.filter((share) => share === high).length;
  return (
    <>
      <ResultRow label={t(larger)} minor={high} currency={currency} />
      <ResultRow label={t(smaller)} minor={low} currency={currency} />
      <p className="text-xs text-ink-muted">{t('calc.countLarger', { count: highCount })}</p>
    </>
  );
}

function PercentCalculator() {
  const t = useT();
  const errorText = useErrorText();
  const [currency, setCurrency] = useState('USD');
  const [amount, setAmount] = useState('');
  const [percent, setPercent] = useState('');

  let body: ReactNode = null;
  if (amount.trim() !== '' && percent.trim() !== '') {
    try {
      const amountMinor = parseMinor(amount, getCurrency(currency));
      // Two decimal places of a percent are basis points: 12.5 becomes 1250, where 100 is 1%.
      const share = percentOf(amountMinor, toSafeNumber(parseDecimal(percent, 2)));
      body = (
        <>
          <ResultRow label={t('calc.percent.share')} minor={share} currency={currency} />
          <ResultRow label={t('calc.percent.plus')} minor={amountMinor + share} currency={currency} />
          <ResultRow label={t('calc.percent.minus')} minor={amountMinor - share} currency={currency} />
        </>
      );
    } catch (err) {
      body = <p className="text-sm text-loss">{errorText(err)}</p>;
    }
  }

  return (
    <CalculatorCard title={t('calc.percent.title')}>
      <AmountFields amount={amount} currency={currency} onAmount={setAmount} onCurrency={setCurrency} />
      <NumberField label={t('calc.percent.rate')} value={percent} onChange={setPercent} />
      {body}
    </CalculatorCard>
  );
}

function SplitCalculator() {
  const t = useT();
  const errorText = useErrorText();
  const [currency, setCurrency] = useState('USD');
  const [amount, setAmount] = useState('');
  const [people, setPeople] = useState('');

  let body: ReactNode = null;
  if (amount.trim() !== '' && people.trim() !== '') {
    try {
      const totalMinor = parseMinor(amount, getCurrency(currency));
      const shares = splitEvenly(totalMinor, Number(people));
      body = (
        <>
          <ResultRow label={t('calc.split.total')} minor={totalMinor} currency={currency} />
          <SharesSummary
            shares={shares}
            currency={currency}
            equal="calc.split.share"
            larger="calc.split.larger"
            smaller="calc.split.smaller"
          />
        </>
      );
    } catch (err) {
      body = <p className="text-sm text-loss">{errorText(err)}</p>;
    }
  }

  return (
    <CalculatorCard title={t('calc.split.title')}>
      <AmountFields amount={amount} currency={currency} onAmount={setAmount} onCurrency={setCurrency} />
      <NumberField label={t('calc.split.people')} value={people} onChange={setPeople} />
      {body}
    </CalculatorCard>
  );
}

function InstallmentCalculator() {
  const t = useT();
  const errorText = useErrorText();
  const [currency, setCurrency] = useState('USD');
  const [amount, setAmount] = useState('');
  const [markup, setMarkup] = useState('');
  const [count, setCount] = useState('');

  let body: ReactNode = null;
  if (amount.trim() !== '' && markup.trim() !== '' && count.trim() !== '') {
    try {
      const principalMinor = parseMinor(amount, getCurrency(currency));
      const plan = installmentPlan(principalMinor, toSafeNumber(parseDecimal(markup, 2)), Number(count));
      body = (
        <>
          <ResultRow label={t('calc.installments.markupAmount')} minor={plan.markupMinor} currency={currency} />
          <ResultRow label={t('calc.installments.total')} minor={plan.totalMinor} currency={currency} />
          <SharesSummary
            shares={plan.installments}
            currency={currency}
            equal="calc.installments.each"
            larger="calc.installments.larger"
            smaller="calc.installments.smaller"
          />
        </>
      );
    } catch (err) {
      body = <p className="text-sm text-loss">{errorText(err)}</p>;
    }
  }

  return (
    <CalculatorCard title={t('calc.installments.title')}>
      <AmountFields amount={amount} currency={currency} onAmount={setAmount} onCurrency={setCurrency} />
      <NumberField label={t('calc.installments.markup')} value={markup} onChange={setMarkup} />
      <NumberField label={t('calc.installments.count')} value={count} onChange={setCount} />
      {body}
    </CalculatorCard>
  );
}

function CurrencyCalculator() {
  const t = useT();
  const errorText = useErrorText();
  const [from, setFrom] = useState('USD');
  const [to, setTo] = useState('SYP');
  const [amount, setAmount] = useState('');
  const [rate, setRate] = useState('');

  const fromDef: CurrencyDef = getCurrency(from);
  const toDef: CurrencyDef = getCurrency(to);

  let body: ReactNode = null;
  if (amount.trim() !== '' && (from === to || rate.trim() !== '')) {
    try {
      const amountMinor = parseMinor(amount, fromDef);
      // The same currency converts at a rate of 1, so no rate is needed.
      const converted = convertMinor(amountMinor, fromDef, toDef, from === to ? '1' : rate);
      body = <ResultRow label={t('calc.currency.result')} minor={converted} currency={to} />;
    } catch (err) {
      body = <p className="text-sm text-loss">{errorText(err)}</p>;
    }
  }

  return (
    <CalculatorCard title={t('calc.currency.title')}>
      <Field label={`${t('ops.amount')} (${from})`}>
        <input className={`${inputClass} num`} dir="ltr" inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('ops.from')}>
          <select className={inputClass} value={from} onChange={(e) => setFrom(e.target.value)}>
            {DEFAULT_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('ops.to')}>
          <select className={inputClass} value={to} onChange={(e) => setTo(e.target.value)}>
            {DEFAULT_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {from === to ? null : (
        <>
          <NumberField label={t('calc.currency.rate')} value={rate} onChange={setRate} />
          <p className="-mt-2 text-xs text-ink-muted">{t('calc.currency.hint')}</p>
        </>
      )}
      {body}
    </CalculatorCard>
  );
}
