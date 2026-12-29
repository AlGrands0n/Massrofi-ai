import { ar } from './ar';
import { en, type TranslationKey } from './en';
import { usePreferences, type Language } from '../app/preferences';
import { DomainError } from '../services/errors';

const dictionaries: Record<Language, Record<TranslationKey, string>> = { ar, en };

export function translate(lang: Language, key: TranslationKey, params?: Record<string, string | number>): string {
  let text: string = dictionaries[lang][key];
  if (params) {
    for (const [name, value] of Object.entries(params)) {
      text = text.split(`{${name}}`).join(String(value));
    }
  }
  return text;
}

/** Turns any thrown value into a message in the current language. */
export function errorMessage(lang: Language, error: unknown): string {
  if (error instanceof DomainError) {
    const key = `error.${error.code}` as TranslationKey;
    if (Object.prototype.hasOwnProperty.call(en, key)) return translate(lang, key);
  }
  return translate(lang, 'error.generic');
}

export function useT(): (key: TranslationKey, params?: Record<string, string | number>) => string {
  const lang = usePreferences((s) => s.language);
  return (key, params) => translate(lang, key, params);
}
