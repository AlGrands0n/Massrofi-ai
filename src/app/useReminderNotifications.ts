import { useEffect } from 'react';
import { loadReminderData } from '../database/reminderData';
import { translate } from '../i18n/translate';
import { formatMinor, getCurrency } from '../services/finance/money';
import { pendingNotifications, upcomingReminders } from '../services/finance/reminders';
import { todayIso } from '../utils/date';
import { usePreferences } from './preferences';

const STORAGE_KEY = 'masroofi-notified';
const CHECK_INTERVAL_MS = 30 * 60 * 1000;
/** Notify about items due today or tomorrow, and anything overdue. */
const NOTIFY_WINDOW_DAYS = 1;

/** Maps reminder keys to the day each was sent. Storage can be unavailable; then reminders may repeat. */
function readNotified(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function writeNotified(value: Record<string, string>): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Storage is unavailable; the next check may notify again, which is acceptable.
  }
}

/**
 * Sends a browser notification for bills and debts that are due soon or overdue, once per item per
 * day, while the app is open. Does nothing unless the user has turned notifications on and the
 * browser has granted permission. Without a server there is no background delivery.
 */
export function useReminderNotifications(): void {
  const enabled = usePreferences((s) => s.notificationsEnabled);
  const language = usePreferences((s) => s.language);

  useEffect(() => {
    if (!enabled || !('Notification' in window) || Notification.permission !== 'granted') return;
    let active = true;

    const check = async () => {
      const today = todayIso();
      const sources = await loadReminderData(today);
      if (!active) return;

      const reminders = upcomingReminders({ today, days: NOTIFY_WINDOW_DAYS, ...sources });
      const notified = readNotified();
      const pending = pendingNotifications(reminders, notified, today);
      if (pending.length === 0) return;

      const next: Record<string, string> = {};
      for (const [key, day] of Object.entries(notified)) {
        if (day === today) next[key] = day;
      }
      for (const reminder of pending) {
        const amount = `${formatMinor(reminder.amountMinor, getCurrency(reminder.currency))} ${reminder.currency}`;
        const status = translate(language, reminder.overdue ? 'notifications.overdue' : 'notifications.dueSoon');
        new Notification(reminder.title, { body: `${amount} · ${status}`, tag: reminder.key });
        next[reminder.key] = today;
      }
      writeNotified(next);
    };

    const run = () => {
      check().catch((error: unknown) => {
        console.error('Reminder check failed', error);
      });
    };
    run();
    const timer = window.setInterval(run, CHECK_INTERVAL_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [enabled, language]);
}
