import { NavLink, Outlet } from 'react-router-dom';
import { PRIMARY_NAV, MORE_NAV } from '../../app/navigation';
import { useT } from '../../i18n/translate';

const linkBase = 'flex flex-col items-center justify-center gap-1 rounded-xl text-xs font-medium transition';

export function AppShell() {
  const t = useT();
  return (
    <div className="min-h-dvh md:flex">
      <aside className="hidden w-60 shrink-0 border-e border-surface-border bg-surface-card md:flex md:flex-col md:gap-1 md:p-4">
        <div className="px-2 pb-4 pt-2">
          <div className="text-lg font-extrabold">{t('app.name')}</div>
          <div className="text-xs text-ink-muted">{t('app.subtitle')}</div>
        </div>
        {[...PRIMARY_NAV, ...MORE_NAV].map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/'}
            className={({ isActive }) =>
              `flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium ${
                isActive ? 'bg-accent/15 text-accent' : 'text-ink-muted hover:bg-surface-raised'
              }`
            }
          >
            <item.icon size={18} aria-hidden />
            {t(item.labelKey)}
          </NavLink>
        ))}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-surface-border bg-surface-base/90 px-4 py-3 backdrop-blur pt-[calc(0.75rem+env(safe-area-inset-top))] md:hidden">
          <span className="text-lg font-extrabold">{t('app.name')}</span>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-4 md:pb-8 md:pt-8">
          <Outlet />
        </main>
      </div>

      <nav
        aria-label={t('nav.home')}
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-surface-border bg-surface-card pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {PRIMARY_NAV.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/'}
            className={({ isActive }) =>
              `${linkBase} min-h-16 ${isActive ? 'text-accent' : 'text-ink-muted'}`
            }
          >
            <item.icon size={22} aria-hidden />
            <span>{t(item.labelKey)}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
