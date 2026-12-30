import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { usePreferences } from '../../app/preferences';
import { listBillPayments, listBills } from '../../database/repositories/bills';
import { listDebtPayments, listDebts } from '../../database/repositories/debts';
import { listTransactions } from '../../database/repositories/transactions';
import type { TranslationKey } from '../../i18n/en';
import { useT } from '../../i18n/translate';
import type { OccurrenceState } from '../../services/finance/bills';
import {
  eventsByDay,
  monthGrid,
  type CalendarDebt,
  type CalendarEvent,
} from '../../services/finance/calendar';
import { shiftMonth } from '../../services/finance/charts';
import { debtSummary } from '../../services/finance/debts';
import { monthKey } from '../../services/finance/summary';
import { addDays, todayIso } from '../../utils/date';
import { Button, Card, Money, PageHeader } from '../../components/common/ui';

const BILL_STATE_KEY: Record<OccurrenceState, TranslationKey> = {
  paid: 'bills.state.paid',
  overdue: 'bills.state.overdue',
  due: 'bills.state.due',
  scheduled: 'bills.state.scheduled',
};

const DOT_CLASS: Record<CalendarEvent['kind'], string> = {
  bill: 'bg-accent',
  debt: 'bg-loss',
  transaction: 'bg-ink-muted',
};

/** A Sunday, used to label weekdays without depending on the device's time zone. */
const KNOWN_SUNDAY = '2024-01-07';

function formatUtc(lang: string, options: Intl.DateTimeFormatOptions, iso: string): string {
  return new Intl.DateTimeFormat(lang, { ...options, timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));
}

export function CalendarPage() {
  const t = useT();
  const lang = usePreferences((s) => s.language);
  const today = todayIso();
  const [month, setMonth] = useState(() => monthKey(today));
  const [selected, setSelected] = useState(today);

  const data = useLiveQuery(async () => {
    const [bills, billPayments, debts, debtPayments, transactions] = await Promise.all([
      listBills(),
      listBillPayments(),
      listDebts(),
      listDebtPayments(),
      listTransactions(),
    ]);
    const now = todayIso();
    const calendarDebts: CalendarDebt[] = debts.map((debt) => ({
      id: debt.id,
      direction: debt.direction,
      dueDate: debt.dueDate,
      currency: debt.currency,
      remainingMinor: debtSummary(
        debt,
        debtPayments.filter((p) => p.debtId === debt.id),
        now,
      ).remainingMinor,
    }));
    const personNames = new Map(debts.map((d): [string, string] => [`debt:${d.id}`, d.personName]));
    return { bills, billPayments, debts: calendarDebts, personNames, transactions };
  }, []);

  if (!data) return <p className="text-sm text-ink-muted">{t('common.loading')}</p>;

  const weekStartsOn = lang === 'ar' ? 6 : 0;
  const weeks = monthGrid(month, weekStartsOn);
  const byDay = eventsByDay(
    { bills: data.bills, billPayments: data.billPayments, debts: data.debts, transactions: data.transactions },
    month,
    today,
  );
  const selectedEvents = byDay.get(selected) ?? [];

  const monthLabel = formatUtc(lang, { month: 'long', year: 'numeric' }, `${month}-01`);
  const dayLabel = (date: string) => formatUtc(lang, { weekday: 'long', day: 'numeric', month: 'long' }, date);
  const headers = Array.from({ length: 7 }, (_, i) =>
    formatUtc(lang, { weekday: 'short' }, addDays(KNOWN_SUNDAY, (weekStartsOn + i) % 7)),
  );

  // In Arabic the layout runs right to left, so "previous" points right.
  const PrevIcon = lang === 'ar' ? ChevronRight : ChevronLeft;
  const NextIcon = lang === 'ar' ? ChevronLeft : ChevronRight;
  const showMonth = (next: string) => {
    setMonth(next);
    setSelected(`${next}-01`);
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('calendar.title')}
        action={
          <Button
            variant="ghost"
            onClick={() => {
              setMonth(monthKey(today));
              setSelected(today);
            }}
          >
            {t('calendar.today')}
          </Button>
        }
      />

      <Card className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            aria-label={t('calendar.prev')}
            onClick={() => showMonth(shiftMonth(month, -1))}
            className="flex h-11 w-11 items-center justify-center rounded-xl hover:bg-surface-raised"
          >
            <PrevIcon className="h-5 w-5" />
          </button>
          <h2 className="font-semibold">{monthLabel}</h2>
          <button
            type="button"
            aria-label={t('calendar.next')}
            onClick={() => showMonth(shiftMonth(month, 1))}
            className="flex h-11 w-11 items-center justify-center rounded-xl hover:bg-surface-raised"
          >
            <NextIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-xs text-ink-muted">
          {headers.map((header) => (
            <span key={header}>{header}</span>
          ))}
        </div>

        <div className="flex flex-col gap-1">
          {weeks.map((week, weekIndex) => (
            <div key={weekIndex} className="grid grid-cols-7 gap-1">
              {week.map((date, dayIndex) => {
                if (date === null) return <span key={dayIndex} />;
                const kinds = [...new Set((byDay.get(date) ?? []).map((e) => e.kind))];
                const isSelected = date === selected;
                const isToday = date === today;
                return (
                  <button
                    key={date}
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={dayLabel(date)}
                    onClick={() => setSelected(date)}
                    className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl border text-sm ${
                      isSelected ? 'border-accent bg-accent/15' : 'border-transparent hover:bg-surface-raised'
                    } ${isToday ? 'font-bold text-accent' : ''}`}
                  >
                    <span className="num">{Number(date.slice(8))}</span>
                    <span className="flex h-1.5 items-center gap-0.5">
                      {kinds.map((kind) => (
                        <span key={kind} className={`h-1.5 w-1.5 rounded-full ${DOT_CLASS[kind]}`} />
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="font-semibold">{dayLabel(selected)}</h2>
        {selectedEvents.length === 0 ? (
          <p className="text-sm text-ink-muted">{t('calendar.empty')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-surface-border">
            {selectedEvents.map((event) => (
              <EventRow key={event.key} event={event} personName={data.personNames.get(event.key) ?? ''} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function EventRow({ event, personName }: { event: CalendarEvent; personName: string }) {
  const t = useT();

  if (event.kind === 'bill') {
    const stateKey: TranslationKey =
      event.state === 'paid' && event.income ? 'bills.state.received' : BILL_STATE_KEY[event.state];
    return (
      <li className="flex items-center justify-between gap-3 py-2.5">
        <div className="min-w-0">
          <div className="truncate text-sm font-medium">{event.name}</div>
          <div className="text-xs text-ink-muted">
            {t(event.income ? 'bills.kind.income' : 'bills.kind.expense')} · {t(stateKey)}
          </div>
        </div>
        <Money minor={event.amountMinor} currency={event.currency} tone={event.income ? 'gain' : 'loss'} signed={event.income} />
      </li>
    );
  }

  if (event.kind === 'debt') {
    const owedToMe = event.direction === 'owed_to_me';
    return (
      <li className="flex items-center justify-between gap-3 py-2.5">
        <div className="min-w-0">
          <div className="truncate text-sm font-medium">{personName || t('calendar.kind.debt')}</div>
          <div className="text-xs text-ink-muted">
            {t('calendar.kind.debt')} · {t(owedToMe ? 'calendar.debtOwedToMe' : 'calendar.debtOwedByMe')}
          </div>
        </div>
        <Money minor={event.remainingMinor} currency={event.currency} tone={owedToMe ? 'gain' : 'loss'} />
      </li>
    );
  }

  return (
    <li className="flex items-center justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <div className="truncate text-sm font-medium">{event.description || t('calendar.kind.transaction')}</div>
        <div className="text-xs text-ink-muted">{t('calendar.kind.transaction')}</div>
      </div>
      <Money minor={event.amountMinor} currency={event.currency} tone={event.income ? 'gain' : 'loss'} signed={event.income} />
    </li>
  );
}
