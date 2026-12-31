import { useState, type FormEvent } from 'react';
import { Button, Card, Field, inputClass } from '../../components/common/ui';
import { useT } from '../../i18n/translate';
import {
  clearPinRecord,
  createPinRecord,
  isValidPin,
  loadPinRecord,
  PIN_MAX_LENGTH,
  savePinRecord,
  verifyPin,
  type PinRecord,
} from '../../services/security/pin';

type Mode = 'idle' | 'set' | 'change' | 'remove';

interface Notice {
  tone: 'ok' | 'error';
  text: string;
}

function digitsOnly(value: string): string {
  return value.replace(/[^0-9]/g, '').slice(0, PIN_MAX_LENGTH);
}

export function PinCard() {
  const t = useT();
  const [record, setRecord] = useState<PinRecord | null>(() => loadPinRecord());
  const [mode, setMode] = useState<Mode>('idle');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);

  function reset() {
    setMode('idle');
    setCurrent('');
    setNext('');
    setRepeat('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    setBusy(true);
    try {
      if (mode === 'change' || mode === 'remove') {
        if (record === null || !(await verifyPin(current, record))) {
          setNotice({ tone: 'error', text: t('settings.pin.wrongCurrent') });
          return;
        }
      }
      if (mode === 'remove') {
        clearPinRecord();
        setRecord(null);
        reset();
        setNotice({ tone: 'ok', text: t('settings.pin.removed') });
        return;
      }
      if (!isValidPin(next)) {
        setNotice({ tone: 'error', text: t('settings.pin.invalid') });
        return;
      }
      if (next !== repeat) {
        setNotice({ tone: 'error', text: t('settings.pin.mismatch') });
        return;
      }
      const created = await createPinRecord(next);
      savePinRecord(created);
      setRecord(created);
      reset();
      setNotice({ tone: 'ok', text: t('settings.pin.saved') });
    } catch {
      setNotice({ tone: 'error', text: t('error.generic') });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-sm font-semibold text-ink-muted">{t('settings.pin')}</h2>
      <p className="text-sm text-ink-muted">{t('settings.pin.hint')}</p>
      <p className="text-sm text-loss">{t('settings.pin.forget')}</p>

      {mode === 'idle' ? (
        <div className="flex flex-wrap gap-2">
          {record === null ? (
            <Button variant="ghost" onClick={() => setMode('set')}>
              {t('settings.pin.set')}
            </Button>
          ) : (
            <>
              <Button variant="ghost" onClick={() => setMode('change')}>
                {t('settings.pin.change')}
              </Button>
              <Button variant="danger" onClick={() => setMode('remove')}>
                {t('settings.pin.remove')}
              </Button>
            </>
          )}
        </div>
      ) : (
        <form className="flex flex-col gap-3" onSubmit={(e) => void submit(e)}>
          {mode === 'change' || mode === 'remove' ? (
            <Field label={t('settings.pin.current')}>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                className={`${inputClass} num`}
                value={current}
                onChange={(e) => setCurrent(digitsOnly(e.target.value))}
              />
            </Field>
          ) : null}
          {mode === 'set' || mode === 'change' ? (
            <>
              <Field label={t('settings.pin.new')}>
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  className={`${inputClass} num`}
                  value={next}
                  onChange={(e) => setNext(digitsOnly(e.target.value))}
                />
              </Field>
              <Field label={t('settings.pin.confirm')}>
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  className={`${inputClass} num`}
                  value={repeat}
                  onChange={(e) => setRepeat(digitsOnly(e.target.value))}
                />
              </Field>
            </>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant={mode === 'remove' ? 'danger' : 'primary'} disabled={busy}>
              {mode === 'remove' ? t('settings.pin.remove') : t('common.save')}
            </Button>
            <Button variant="ghost" onClick={reset}>
              {t('common.cancel')}
            </Button>
          </div>
        </form>
      )}

      {notice ? (
        <p role="alert" className={`text-sm ${notice.tone === 'error' ? 'text-loss' : 'text-gain'}`}>
          {notice.text}
        </p>
      ) : null}
    </Card>
  );
}
