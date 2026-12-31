import { useState, type ChangeEvent } from 'react';
import { usePreferences } from '../../app/preferences';
import { Button, Card } from '../../components/common/ui';
import { errorMessage, useT } from '../../i18n/translate';
import {
  backupFileName,
  countRecords,
  createBackup,
  parseBackup,
  restoreBackup,
  type BackupFile,
} from '../../services/backup/backup';
import { downloadFile } from '../../services/export/files';

interface Notice {
  tone: 'ok' | 'error';
  text: string;
}

export function BackupCard() {
  const t = useT();
  const lang = usePreferences((s) => s.language);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, setPending] = useState<BackupFile | null>(null);
  const [busy, setBusy] = useState(false);

  async function exportBackup() {
    setNotice(null);
    setBusy(true);
    try {
      const backup = await createBackup();
      downloadFile(backupFileName(), JSON.stringify(backup, null, 2), 'application/json');
    } catch (error) {
      setNotice({ tone: 'error', text: errorMessage(lang, error) });
    } finally {
      setBusy(false);
    }
  }

  async function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Clear the input so choosing the same file again still fires a change event.
    event.target.value = '';
    if (!file) return;
    setNotice(null);
    try {
      setPending(parseBackup(JSON.parse(await file.text())));
    } catch (error) {
      setPending(null);
      const text = error instanceof SyntaxError ? t('error.BACKUP_INVALID') : errorMessage(lang, error);
      setNotice({ tone: 'error', text });
    }
  }

  async function confirmRestore() {
    if (!pending) return;
    setBusy(true);
    try {
      await restoreBackup(pending);
      setPending(null);
      setNotice({ tone: 'ok', text: t('settings.backup.restored') });
    } catch (error) {
      setNotice({ tone: 'error', text: errorMessage(lang, error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-sm font-semibold text-ink-muted">{t('settings.backup')}</h2>
      <p className="text-sm text-ink-muted">{t('settings.backup.hint')}</p>

      <Button variant="ghost" disabled={busy} onClick={() => void exportBackup()}>
        {t('settings.backup.export')}
      </Button>

      <label className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl border border-surface-border bg-surface-card px-4 text-sm font-semibold text-ink hover:bg-surface-raised">
        {t('settings.backup.restore')}
        <input
          type="file"
          accept="application/json,.json"
          className="sr-only"
          onChange={(e) => void chooseFile(e)}
        />
      </label>

      {pending ? (
        <div className="flex flex-col gap-3 rounded-xl border border-loss/40 p-3">
          <p className="text-sm">
            {t('settings.backup.preview', { date: pending.exportedAt.slice(0, 10), count: countRecords(pending) })}
          </p>
          <p className="text-sm text-loss">{t('settings.backup.restoreWarning')}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="danger" disabled={busy} onClick={() => void confirmRestore()}>
              {t('settings.backup.confirmRestore')}
            </Button>
            <Button variant="ghost" onClick={() => setPending(null)}>
              {t('common.cancel')}
            </Button>
          </div>
        </div>
      ) : null}

      {notice ? (
        <p role="alert" className={`text-sm ${notice.tone === 'error' ? 'text-loss' : 'text-gain'}`}>
          {notice.text}
        </p>
      ) : null}
    </Card>
  );
}
