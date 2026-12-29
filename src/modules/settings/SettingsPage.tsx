import { usePreferences, type Language, type ThemeMode } from '../../app/preferences';
import { useT } from '../../i18n/translate';
import type { TranslationKey } from '../../i18n/en';
import { Button, Card, PageHeader } from '../../components/common/ui';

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
    </div>
  );
}
