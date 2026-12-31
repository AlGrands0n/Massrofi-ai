import { useEffect, useState } from 'react';
import { usePreferences, type Language, type ThemeMode } from '../../app/preferences';
import { useT } from '../../i18n/translate';
import type { TranslationKey } from '../../i18n/en';
import { Button, Card, PageHeader } from '../../components/common/ui';
import { BackupCard } from './BackupCard';
import { PinCard } from './PinCard';

const LANGUAGES: readonly { value: Language; labelKey: TranslationKey }[] = [
  { value: 'ar', labelKey: 'settings.language' },
  { value: 'en', labelKey: 'settings.language' },
];

const THEMES: readonly { value: ThemeMode; labelKey: TranslationKey }[] = [
  { value: 'dark', labelKey: 'settings.theme.dark' },
  { value: 'light', labelKey: 'settings.theme.light' },
  { value: 'system', labelKey: 'settings.theme.system' },
];

const LANGUAGE_NAMES: Record<Language, string> = { ar: 'العربية', en: 'English' };

export function SettingsPage() {
  const t = useT();
  const language = usePreferences((s) => s.language);
  const theme = usePreferences((s) => s.theme);
  const setLanguage = usePreferences((s) => s.setLanguage);
  const setTheme = usePreferences((s) => s.setTheme);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t('settings.title')} />

      <Card className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-ink-muted">{t('settings.language')}</h2>
        <div className="grid grid-cols-2 gap-2">
          {LANGUAGES.map((option) => (
            <Button
              key={option.value}
              variant={language === option.value ? 'primary' : 'ghost'}
              aria-pressed={language === option.value}
              onClick={() => setLanguage(option.value)}
            >
              {LANGUAGE_NAMES[option.value]}
            </Button>
          ))}
        </div>
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-ink-muted">{t('settings.theme')}</h2>
        <div className="grid grid-cols-3 gap-2">
          {THEMES.map((option) => (
            <Button
              key={option.value}
              variant={theme === option.value ? 'primary' : 'ghost'}
              aria-pressed={theme === option.value}
              onClick={() => setTheme(option.value)}
            >
              {t(option.labelKey)}
            </Button>
          ))}
        </div>
      </Card>

      <NotificationsCard />

      <OfflineCard />

      <PinCard />

      <BackupCard />
    </div>
  );
}

function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return online;
}

/** Whether the service worker has taken control, which means the app can open without a connection. */
function OfflineCard() {
  const t = useT();
  const online = useOnline();
  const ready = 'serviceWorker' in navigator && navigator.serviceWorker.controller !== null;
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-sm font-semibold text-ink-muted">{t('settings.offline')}</h2>
      <p className="text-sm">{ready ? t('settings.offline.ready') : t('settings.offline.notReady')}</p>
      <p className="text-sm text-ink-muted">
        {t('settings.connection')}: {online ? t('settings.online') : t('settings.offlineState')}
      </p>
    </Card>
  );
}

function NotificationsCard() {
  const t = useT();
  const enabled = usePreferences((s) => s.notificationsEnabled);
  const setEnabled = usePreferences((s) => s.setNotificationsEnabled);
  const [message, setMessage] = useState<string | null>(null);

  async function toggle() {
    setMessage(null);
    if (enabled) {
      setEnabled(false);
      return;
    }
    if (!('Notification' in window)) {
      setMessage(t('settings.notifications.unsupported'));
      return;
    }
    const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (permission === 'granted') setEnabled(true);
    else setMessage(t('settings.notifications.denied'));
  }

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-sm font-semibold text-ink-muted">{t('settings.notifications')}</h2>
      <p className="text-sm text-ink-muted">{t('settings.notifications.hint')}</p>
      <Button variant={enabled ? 'primary' : 'ghost'} aria-pressed={enabled} onClick={() => void toggle()}>
        {enabled ? t('settings.notifications.on') : t('settings.notifications.off')}
      </Button>
      {message ? <p className="text-sm text-loss">{message}</p> : null}
    </Card>
  );
}
