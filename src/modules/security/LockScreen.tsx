import { Lock } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useLock } from '../../app/lockStore';
import { Button, Field, inputClass } from '../../components/common/ui';
import { useT } from '../../i18n/translate';
import { isValidPin, loadPinRecord, PIN_MAX_LENGTH, verifyPin } from '../../services/security/pin';

/** Shown instead of the app while it is locked, so no financial data is rendered behind it. */
export function LockScreen() {
  const t = useT();
  const unlock = useLock((s) => s.unlock);
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const record = loadPinRecord();
    if (record === null) {
      unlock();
      return;
    }
    setChecking(true);
    let matches = false;
    try {
      matches = await verifyPin(pin, record);
    } catch {
      matches = false;
    }
    setChecking(false);
    setPin('');
    if (matches) {
      setError(null);
      unlock();
    } else {
      setError(t('lock.wrong'));
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-surface-base p-6">
      <form className="flex w-full max-w-xs flex-col items-center gap-4" onSubmit={(e) => void submit(e)}>
        <span className="flex size-14 items-center justify-center rounded-2xl bg-accent/15 text-accent">
          <Lock size={28} aria-hidden="true" />
        </span>
        <h1 className="text-xl font-bold">{t('lock.title')}</h1>
        <p className="text-center text-sm text-ink-muted">{t('lock.hint')}</p>
        <Field label={t('lock.pinLabel')}>
          <input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            autoFocus
            maxLength={PIN_MAX_LENGTH}
            className={`${inputClass} num text-center text-xl tracking-[0.3em]`}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/[^0-9]/g, ''))}
          />
        </Field>
        {error ? (
          <p role="alert" className="text-sm text-loss">
            {error}
          </p>
        ) : null}
        <Button type="submit" className="w-full" disabled={checking || !isValidPin(pin)}>
          {t('lock.unlock')}
        </Button>
      </form>
    </main>
  );
}
