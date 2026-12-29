import type { TranslationKey } from '../../i18n/en';
import { useT } from '../../i18n/translate';
import { Card, PageHeader } from '../../components/common/ui';

/**
 * Honest placeholder for sections that are not built yet. It says so plainly
 * instead of showing fake data or controls that do nothing.
 */
export function ComingSoonPage({ labelKey }: { labelKey: TranslationKey }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t(labelKey)} />
      <Card>
        <h2 className="font-semibold">{t('comingSoon.title')}</h2>
        <p className="mt-1 text-sm text-ink-muted">{t('comingSoon.body')}</p>
      </Card>
    </div>
  );
}
