import { Link } from 'react-router-dom';
import { MORE_NAV } from '../../app/navigation';
import { useT } from '../../i18n/translate';
import { PageHeader } from '../../components/common/ui';

export function MorePage() {
  const t = useT();
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t('more.title')} />
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {MORE_NAV.map((item) => (
          <li key={item.path}>
            <Link
              to={item.path}
              className="flex min-h-24 flex-col items-start justify-between gap-3 rounded-2xl border border-surface-border bg-surface-card p-4 text-sm font-semibold transition hover:bg-surface-raised"
            >
              <item.icon size={22} className="text-accent" aria-hidden />
              {t(item.labelKey)}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
