import type { Account, Category } from '../../types/finance';
import type { TranslationKey } from '../../i18n/en';

/** Built-in categories are shown in the user's language; custom ones keep their own name. */
export function categoryName(category: Category | undefined, t: (key: TranslationKey) => string): string {
  if (!category) return '';
  return category.key ? t(`category.${category.key}` as TranslationKey) : category.name;
}

export function accountLabel(account: Account): string {
  return `${account.name} · ${account.currency}`;
}
