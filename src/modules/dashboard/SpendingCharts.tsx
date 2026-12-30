import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { usePreferences } from '../../app/preferences';
import { useT } from '../../i18n/translate';
import type { ExpenseBreakdown, MonthFlow } from '../../services/finance/charts';
import { formatMinor, getCurrency } from '../../services/finance/money';
import { Money } from '../../components/common/ui';

// Fixed fills that read well on both the light and the dark surface.
const INCOME_FILL = '#10b981';
const EXPENSE_FILL = '#ef4444';

const tooltipStyle = {
  background: 'rgb(var(--c-card))',
  border: '1px solid rgb(var(--c-border))',
  borderRadius: 8,
};
const tooltipTextStyle = { color: 'rgb(var(--c-ink))' };

function monthLabel(month: string, lang: string): string {
  const [year, monthNumber] = month.split('-').map(Number);
  return new Intl.DateTimeFormat(lang, { month: 'short' }).format(new Date(year, monthNumber - 1, 1));
}

export function MonthlyFlowChart({ flow, currency }: { flow: readonly MonthFlow[]; currency: string }) {
  const t = useT();
  const lang = usePreferences((s) => s.language);
  const def = getCurrency(currency);
  const compact = new Intl.NumberFormat(lang, { notation: 'compact' });
  const data = flow.map((m) => ({
    label: monthLabel(m.month, lang),
    income: m.incomeMinor,
    expense: m.expenseMinor,
  }));

  return (
    <div className="h-56 w-full text-ink-muted">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.15} />
          <XAxis dataKey="label" tick={{ fill: 'currentColor', fontSize: 12 }} tickLine={false} axisLine={false} />
          <YAxis
            width={48}
            tick={{ fill: 'currentColor', fontSize: 12 }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(value: number) => compact.format(value / 10 ** def.minorDigits)}
          />
          <Tooltip
            formatter={(value) => formatMinor(Number(value), def)}
            contentStyle={tooltipStyle}
            labelStyle={tooltipTextStyle}
            itemStyle={tooltipTextStyle}
            cursor={{ fill: 'currentColor', fillOpacity: 0.08 }}
          />
          <Legend formatter={(value: string) => <span className="text-ink">{value}</span>} />
          <Bar dataKey="income" name={t('dashboard.incomeSeries')} fill={INCOME_FILL} radius={[4, 4, 0, 0]} />
          <Bar dataKey="expense" name={t('dashboard.expenseSeries')} fill={EXPENSE_FILL} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

interface BreakdownRow {
  key: string;
  label: string;
  amountMinor: number;
}

export function CategoryBreakdown({
  breakdown,
  currency,
  nameOf,
  otherLabel,
}: {
  breakdown: ExpenseBreakdown;
  currency: string;
  nameOf: (categoryId: string) => string;
  otherLabel: string;
}) {
  const rows: BreakdownRow[] = breakdown.items.map((item) => ({
    key: item.categoryId,
    label: nameOf(item.categoryId) || '—',
    amountMinor: item.amountMinor,
  }));
  if (breakdown.otherMinor > 0) {
    rows.push({ key: 'other', label: otherLabel, amountMinor: breakdown.otherMinor });
  }
  const total = rows.reduce((sum, row) => sum + row.amountMinor, 0);

  return (
    <ul className="flex flex-col gap-3">
      {rows.map((row) => {
        const percent = total === 0 ? 0 : Math.round((row.amountMinor * 100) / total);
        return (
          <li key={row.key} className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="truncate">{row.label}</span>
              <span className="flex shrink-0 items-center gap-2">
                <span className="num text-ink-muted">{percent}%</span>
                <Money minor={row.amountMinor} currency={currency} />
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-surface-border">
              <div className="h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
