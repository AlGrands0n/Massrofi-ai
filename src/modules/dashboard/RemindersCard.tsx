import { usePreferences } from '../../app/preferences';
import { useT } from '../../i18n/translate';
import type { Reminder } from '../../services/finance/reminders';
import { Card, Money } from '../../components/common/ui';

const SHOWN = 5;

export function RemindersCard({ reminders }: { reminders: readonly Reminder[] }) {
  const t = useT();
  const lang = usePreferences((s) => s.language);
  const dateFormat = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', timeZone: 'UTC' });

  return (
    <Card>
      <h2 className="mb-3 font-semibold">{t('dashboard.reminders')}</h2>
      {reminders.length === 0 ? (
        <p className="text-sm text-ink-muted">{t('dashboard.noReminders')}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-surface-border">
          {reminders.slice(0, SHOWN).map((reminder) => {
            const date = dateFormat.format(new Date(`${reminder.date}T00:00:00Z`));
            const detail = [reminder.overdue ? t('dashboard.overdue') : null, date].filter(Boolean).join(' · ');
            return (
              <li key={reminder.key} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{reminder.title}</div>
                  <div className={`num text-xs ${reminder.overdue ? 'text-loss' : 'text-ink-muted'}`}>{detail}</div>
                </div>
                <Money
                  minor={reminder.amountMinor}
                  currency={reminder.currency}
                  tone={reminder.income ? 'gain' : 'loss'}
                  signed={reminder.income}
                />
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
