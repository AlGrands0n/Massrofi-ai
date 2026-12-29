import { billWindow, dueDatesBetween, isScheduledDate, nextDueDate, occurrenceState } from './bills';

describe('bill schedules', () => {
  it('keeps the 31st across months and clamps it to the last day when a month is shorter', () => {
    const bill = { frequency: 'monthly' as const, firstDueDate: '2026-01-31', endDate: null };
    expect(dueDatesBetween(bill, '2026-01-01', '2026-04-30')).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
    ]);
  });

  it('moves a yearly 29 February to the 28th in common years and returns to the 29th in leap years', () => {
    const bill = { frequency: 'yearly' as const, firstDueDate: '2024-02-29', endDate: null };
    expect(dueDatesBetween(bill, '2024-01-01', '2028-12-31')).toEqual([
      '2024-02-29',
      '2025-02-28',
      '2026-02-28',
      '2027-02-28',
      '2028-02-29',
    ]);
  });

  it('steps weekly bills by seven days', () => {
    const bill = { frequency: 'weekly' as const, firstDueDate: '2026-12-26', endDate: null };
    expect(dueDatesBetween(bill, '2026-12-26', '2027-01-15')).toEqual(['2026-12-26', '2027-01-02', '2027-01-09']);
  });

  it('stops at the end date and returns nothing before the first due date', () => {
    const ended = { frequency: 'monthly' as const, firstDueDate: '2026-01-10', endDate: '2026-03-05' };
    expect(dueDatesBetween(ended, '2026-01-01', '2026-12-31')).toEqual(['2026-01-10', '2026-02-10']);

    const later = { frequency: 'monthly' as const, firstDueDate: '2026-05-10', endDate: null };
    expect(dueDatesBetween(later, '2026-01-01', '2026-04-30')).toEqual([]);
  });

  it('recognises only real due dates as scheduled', () => {
    const bill = { frequency: 'monthly' as const, firstDueDate: '2026-01-15', endDate: null };
    expect(isScheduledDate(bill, '2026-02-15')).toBe(true);
    expect(isScheduledDate(bill, '2026-02-16')).toBe(false);
  });

  it('finds the next due date, or nothing once the schedule has ended', () => {
    const bill = { frequency: 'monthly' as const, firstDueDate: '2026-01-15', endDate: null };
    expect(nextDueDate(bill, '2026-02-16')).toBe('2026-03-15');

    const ended = { frequency: 'monthly' as const, firstDueDate: '2026-01-10', endDate: '2026-01-20' };
    expect(nextDueDate(ended, '2026-02-01')).toBeNull();
  });
});

describe('occurrence state', () => {
  it('reports paid first, then overdue, due today, and scheduled', () => {
    expect(occurrenceState('2026-12-20', true, '2026-12-29')).toBe('paid');
    expect(occurrenceState('2026-12-20', false, '2026-12-29')).toBe('overdue');
    expect(occurrenceState('2026-12-29', false, '2026-12-29')).toBe('due');
    expect(occurrenceState('2027-01-02', false, '2026-12-29')).toBe('scheduled');
  });

  it('keeps the window from 60 days back to 31 days ahead', () => {
    expect(billWindow('2026-12-29')).toEqual({ from: '2026-10-30', to: '2027-01-29' });
  });
});
