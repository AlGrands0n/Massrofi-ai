import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { formatMinor, getCurrency } from '../../services/finance/money';

type Variant = 'primary' | 'ghost' | 'danger';

const VARIANT_CLASS: Record<Variant, string> = {
  primary: 'bg-accent text-white hover:opacity-90',
  ghost: 'border border-surface-border bg-surface-card text-ink hover:bg-surface-raised',
  danger: 'bg-loss/15 text-loss hover:bg-loss/25',
};

export function Button({
  variant = 'primary',
  className = '',
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-50 ${VARIANT_CLASS[variant]} ${className}`}
      {...rest}
    />
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-surface-border bg-surface-card p-4 ${className}`}>{children}</section>
  );
}

export function PageHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <header className="flex items-center justify-between gap-3 pb-4">
      <h1 className="text-xl font-bold">{title}</h1>
      {action}
    </header>
  );
}

export function Field({ label, error, children }: { label: string; error?: string | null; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm">
      <span className="font-medium text-ink-muted">{label}</span>
      {children}
      {error ? <span className="text-xs text-loss">{error}</span> : null}
    </label>
  );
}

export const inputClass =
  'min-h-11 w-full rounded-xl border border-surface-border bg-surface-raised px-3 text-base text-ink outline-none focus:border-accent';

export function EmptyState({ message, action }: { message: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-surface-border p-6 text-center">
      <p className="text-sm text-ink-muted">{message}</p>
      {action}
    </div>
  );
}

/** Amount with its currency code. Digits always read left-to-right inside Arabic text. */
export function Money({
  minor,
  currency,
  tone,
  signed = false,
}: {
  minor: number;
  currency: string;
  tone?: 'gain' | 'loss' | 'muted';
  signed?: boolean;
}) {
  const def = getCurrency(currency);
  const sign = signed && minor > 0 ? '+' : '';
  const toneClass = tone === 'gain' ? 'text-gain' : tone === 'loss' ? 'text-loss' : tone === 'muted' ? 'text-ink-muted' : '';
  return (
    <span className={`num whitespace-nowrap font-semibold ${toneClass}`}>
      {sign}
      {formatMinor(minor, def)} {def.code}
    </span>
  );
}
