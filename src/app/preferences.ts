import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Language = 'ar' | 'en';
export type ThemeMode = 'dark' | 'light' | 'system';

interface PreferencesState {
  language: Language;
  theme: ThemeMode;
  /** Browser notifications for bills and debts due soon. Only effective while the app is open. */
  notificationsEnabled: boolean;
  setLanguage: (language: Language) => void;
  setTheme: (theme: ThemeMode) => void;
  setNotificationsEnabled: (enabled: boolean) => void;
}

/** UI preferences only (not financial data). Financial data lives in IndexedDB. */
export const usePreferences = create<PreferencesState>()(
  persist(
    (set) => ({
      language: 'ar',
      theme: 'dark',
      notificationsEnabled: false,
      setLanguage: (language) => set({ language }),
      setTheme: (theme) => set({ theme }),
      setNotificationsEnabled: (notificationsEnabled) => set({ notificationsEnabled }),
    }),
    { name: 'masroofi-preferences' },
  ),
);
