import { render, screen } from '@testing-library/react';
import type { Reminder } from '../../services/finance/reminders';
import { RemindersCard } from './RemindersCard';

const reminders: Reminder[] = [
  {
    key: 'debt:d1',
    kind: 'debt',
    title: 'Sami',
    date: '2026-12-20',
    amountMinor: 10000,
    currency: 'USD',
    income: false,
    overdue: true,
  },
  {
    key: 'bill:salary:2027-01-01',
    kind: 'bill',
    title: 'Salary',
    date: '2027-01-01',
    amountMinor: 300000,
    currency: 'USD',
    income: true,
    overdue: false,
  },
];

describe('RemindersCard', () => {
  it('lists reminders with their titles and marks overdue items', () => {
    render(<RemindersCard reminders={reminders} />);
    expect(screen.getByText('Sami')).toBeInTheDocument();
    expect(screen.getByText('Salary')).toBeInTheDocument();
    expect(screen.getByText(/متأخرة/)).toBeInTheDocument();
  });

  it('shows the empty message when nothing is due soon', () => {
    render(<RemindersCard reminders={[]} />);
    expect(screen.getByText('لا توجد فواتير أو ديون مستحقة قريباً.')).toBeInTheDocument();
  });
});
