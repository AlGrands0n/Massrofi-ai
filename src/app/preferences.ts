import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Language = 'ar' | 'en';
export type ThemeMode = 'dark' | 'light' | 'system';

interface PreferencesState {
  language: Language;
  theme: ThemeMode;
  setLanguage: (language: Language) => void;
  setTheme: (theme: ThemeMode) => void;
}

/** UI preferences only (not financial data). Financial data lives in IndexedDB. */
export const usePreferences = create<PreferencesState>()(
  persist(
    (set) => ({
      language: 'ar',
      theme: 'dark',
      setLanguage: (language) => set({ language }),
      setTheme: (theme) => set({ theme }),
    }),
    { name: 'masroofi-preferences' },
  ),
);
