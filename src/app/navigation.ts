import {
  ArrowLeftRight,
  BarChart3,
  Calculator,
  CalendarDays,
  HandCoins,
  Home,
  MoreHorizontal,
  PieChart,
  PiggyBank,
  Receipt,
  Settings,
  ShoppingCart,
  StickyNote,
  Tags,
  Trophy,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { TranslationKey } from '../i18n/en';

export interface NavItem {
  path: string;
  labelKey: TranslationKey;
  icon: LucideIcon;
}

/** Bottom navigation on mobile, sidebar on desktop. */
export const PRIMARY_NAV: readonly NavItem[] = [
  { path: '/', labelKey: 'nav.home', icon: Home },
  { path: '/operations', labelKey: 'nav.operations', icon: ArrowLeftRight },
  { path: '/budget', labelKey: 'nav.budget', icon: PieChart },
  { path: '/reports', labelKey: 'nav.reports', icon: BarChart3 },
  { path: '/more', labelKey: 'nav.more', icon: MoreHorizontal },
];

/** Entries listed under the More section. */
export const MORE_NAV: readonly NavItem[] = [
  { path: '/accounts', labelKey: 'more.accounts', icon: Wallet },
  { path: '/savings', labelKey: 'more.savings', icon: PiggyBank },
  { path: '/debts', labelKey: 'more.debts', icon: HandCoins },
  { path: '/bills', labelKey: 'more.bills', icon: Receipt },
  { path: '/calendar', labelKey: 'more.calendar', icon: CalendarDays },
  { path: '/purchases', labelKey: 'more.purchases', icon: ShoppingCart },
  { path: '/categories', labelKey: 'more.categories', icon: Tags },
  { path: '/challenges', labelKey: 'more.challenges', icon: Trophy },
  { path: '/notes', labelKey: 'more.notes', icon: StickyNote },
  { path: '/calculators', labelKey: 'more.calculators', icon: Calculator },
  { path: '/settings', labelKey: 'more.settings', icon: Settings },
];
