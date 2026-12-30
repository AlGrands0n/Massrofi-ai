import { useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '../components/layout/AppShell';
import { ensureDefaultCategories } from '../database/repositories/categories';
import { AccountsPage } from '../modules/accounts/AccountsPage';
import { DashboardPage } from '../modules/dashboard/DashboardPage';
import { MorePage } from '../modules/more/MorePage';
import { OperationsPage } from '../modules/operations/OperationsPage';
import { CategoriesPage } from '../modules/categories/CategoriesPage';
import { BillsPage } from '../modules/bills/BillsPage';
import { CalendarPage } from '../modules/calendar/CalendarPage';
import { PurchasesPage } from '../modules/purchases/PurchasesPage';
import { BudgetPage } from '../modules/budget/BudgetPage';
import { CalculatorsPage } from '../modules/calculators/CalculatorsPage';
import { SavingsPage } from '../modules/savings/SavingsPage';
import { DebtsPage } from '../modules/debts/DebtsPage';
import { SettingsPage } from '../modules/settings/SettingsPage';
import { ComingSoonPage } from '../modules/common/ComingSoonPage';
import { ChallengesPage } from '../modules/challenges/ChallengesPage';
import { NotesPage } from '../modules/notes/NotesPage';
import { usePreferences } from './preferences';
import { useReminderNotifications } from './useReminderNotifications';

export default function App() {
  const language = usePreferences((s) => s.language);
  useReminderNotifications();
  const theme = usePreferences((s) => s.theme);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
  }, [language]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches);
      document.documentElement.classList.toggle('dark', dark);
    };
    apply();
    if (theme !== 'system') return;
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);

  useEffect(() => {
    ensureDefaultCategories().catch((error: unknown) => {
      console.error('Failed to seed default categories', error);
    });
  }, []);

  return (
    <HashRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route path="operations" element={<OperationsPage />} />
          <Route path="budget" element={<BudgetPage />} />
          <Route path="reports" element={<ComingSoonPage labelKey="nav.reports" />} />
          <Route path="more" element={<MorePage />} />
          <Route path="accounts" element={<AccountsPage />} />
          <Route path="categories" element={<CategoriesPage />} />
          <Route path="savings" element={<SavingsPage />} />
          <Route path="debts" element={<DebtsPage />} />
          <Route path="bills" element={<BillsPage />} />
          <Route path="calendar" element={<CalendarPage />} />
          <Route path="purchases" element={<PurchasesPage />} />
          <Route path="notes" element={<NotesPage />} />
          <Route path="challenges" element={<ChallengesPage />} />
          <Route path="calculators" element={<CalculatorsPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
