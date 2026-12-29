import { useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { createCategory, deleteCategory, listCategories, updateCategory } from '../../database/repositories/categories';
import { listTransactions } from '../../database/repositories/transactions';
import { errorMessage, useT } from '../../i18n/translate';
import { usePreferences } from '../../app/preferences';
import type { Category, TransactionType } from '../../types/finance';
import { Button, Card, Field, PageHeader, inputClass } from '../../components/common/ui';
import { categoryName } from '../operations/shared';

const COLORS = ['#f59e0b', '#3b82f6', '#8b5cf6', '#10b981', '#ef4444', '#14b8a6', '#ec4899', '#64748b'];

export function CategoriesPage() {
  const t = useT();
  const lang = usePreferences((s) => s.language);
  const [showForm, setShowForm] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<TransactionType>('expense');
  const [color, setColor] = useState(COLORS[0]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const data = useLiveQuery(async () => {
    const [categories, transactions] = await Promise.all([listCategories(undefined, true), listTransactions()]);
    const usage = new Map<string, number>();
    for (const tx of transactions) usage.set(tx.categoryId, (usage.get(tx.categoryId) ?? 0) + 1);
    return { categories, usage };
  }, []);

  async function run(action: () => Promise<unknown>, onSuccess?: () => void) {
    setError(null);
    try {
      await action();
      onSuccess?.();
    } catch (err) {
      setError(errorMessage(lang, err));
    }
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    await run(
      () => createCategory({ name, kind, color, icon: 'tag' }),
      () => {
        setName('');
        setShowForm(false);
      },
    );
    setSaving(false);
  }

  function renderSection(group: TransactionType, categories: Category[], usage: Map<string, number>) {
    const rows = categories.filter((c) => c.kind === group && (showArchived || !c.archived));
    return (
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold text-ink-muted">
          {group === 'expense' ? t('categories.expense') : t('categories.income')}
        </h2>
        <ul className="flex flex-col gap-2">
          {rows.map((category) => {
            const count = usage.get(category.id) ?? 0;
            const isEditing = editingId === category.id;
            return (
              <li key={category.id}>
                <Card className="flex flex-col gap-3 p-3">
                  <div className="flex items-center gap-3">
                    <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: category.color }} aria-hidden />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold">
                        {categoryName(category, t)}
                        {category.archived ? <span className="ms-2 text-xs text-ink-muted">({t('accounts.archived')})</span> : null}
                      </div>
                      <div className="num text-xs text-ink-muted">{t('categories.usage', { count })}</div>
                    </div>
                  </div>

                  {isEditing ? (
                    <form
                      className="flex gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void run(() => updateCategory(category.id, { name: editName }), () => setEditingId(null));
                      }}
                    >
                      <input className={inputClass} value={editName} onChange={(e) => setEditName(e.target.value)} />
                      <Button type="submit">{t('common.save')}</Button>
                      <Button variant="ghost" onClick={() => setEditingId(null)}>
                        {t('common.cancel')}
                      </Button>
                    </form>
                  ) : null}

                  {confirmId === category.id ? (
                    <div className="flex flex-col gap-2 rounded-xl bg-loss/10 p-3 text-sm">
                      <p>{t('categories.deleteConfirm')}</p>
                      <div className="flex gap-2">
                        <Button variant="danger" className="flex-1" onClick={() => void run(() => deleteCategory(category.id), () => setConfirmId(null))}>
                          {t('common.delete')}
                        </Button>
                        <Button variant="ghost" className="flex-1" onClick={() => setConfirmId(null)}>
                          {t('common.cancel')}
                        </Button>
                      </div>
                    </div>
                  ) : !isEditing ? (
                    <div className="flex flex-wrap gap-2">
                      {category.key === null ? (
                        <Button
                          variant="ghost"
                          onClick={() => {
                            setEditingId(category.id);
                            setEditName(category.name);
                          }}
                        >
                          {t('common.edit')}
                        </Button>
                      ) : null}
                      {count > 0 ? (
                        <Button
                          variant="ghost"
                          onClick={() => void run(() => updateCategory(category.id, { archived: !category.archived }))}
                        >
                          {category.archived ? t('categories.restore') : t('common.archive')}
                        </Button>
                      ) : (
                        <Button variant="danger" onClick={() => setConfirmId(category.id)}>
                          {t('common.delete')}
                        </Button>
                      )}
                    </div>
                  ) : null}
                </Card>
              </li>
            );
          })}
        </ul>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('categories.title')}
        action={!showForm ? <Button onClick={() => setShowForm(true)}>{t('categories.new')}</Button> : null}
      />

      {showForm ? (
        <Card>
          <form className="flex flex-col gap-4" onSubmit={handleCreate} noValidate>
            <Field label={t('accounts.name')}>
              <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              {(['expense', 'income'] as const).map((value) => (
                <Button key={value} variant={kind === value ? 'primary' : 'ghost'} aria-pressed={kind === value} onClick={() => setKind(value)}>
                  {value === 'expense' ? t('ops.addExpense') : t('ops.addIncome')}
                </Button>
              ))}
            </div>
            <div className="flex flex-col gap-2 text-sm">
              <span className="font-medium text-ink-muted">{t('categories.color')}</span>
              <div className="flex flex-wrap gap-2">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={c}
                    aria-pressed={color === c}
                    onClick={() => setColor(c)}
                    className={`h-9 w-9 rounded-full border-2 ${color === c ? 'border-ink' : 'border-transparent'}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
            <div className="flex gap-3">
              <Button type="submit" disabled={saving} className="flex-1">
                {t('common.save')}
              </Button>
              <Button variant="ghost" className="flex-1" onClick={() => setShowForm(false)}>
                {t('common.cancel')}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      <label className="flex items-center gap-2 text-sm text-ink-muted">
        <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
        {t('accounts.showArchived')}
      </label>

      {error ? <p className="text-sm text-loss">{error}</p> : null}

      {!data ? (
        <p className="text-sm text-ink-muted">{t('common.loading')}</p>
      ) : (
        <>
          <p className="text-xs text-ink-muted">{t('categories.archiveHint')}</p>
          {renderSection('expense', data.categories, data.usage)}
          {renderSection('income', data.categories, data.usage)}
        </>
      )}
    </div>
  );
}
