import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { listAccounts } from '../../database/repositories/accounts';
import { listCategories } from '../../database/repositories/categories';
import { deleteTransaction, listTransactions } from '../../database/repositories/transactions';
import { deleteTransfer, listTransfers } from '../../database/repositories/transfers';
import { errorMessage, useT } from '../../i18n/translate';
import { usePreferences } from '../../app/preferences';
import type { Account, Category, Transaction, TransactionType, Transfer } from '../../types/finance';
import { Button, Card, EmptyState, Money, PageHeader } from '../../components/common/ui';
import { TransactionForm } from './TransactionForm';
import { TransferForm } from './TransferForm';
import { categoryName } from './shared';

type FormState =
  | { kind: 'closed' }
  | { kind: 'transaction'; type: TransactionType; editing: Transaction | null }
  | { kind: 'transfer' };

type Row =
  | { key: string; date: string; createdAt: string; kind: 'transaction'; item: Transaction }
  | { key: string; date: string; createdAt: string; kind: 'transfer'; item: Transfer };

export function OperationsPage() {
  const t = useT();
  const lang = usePreferences((s) => s.language);
  const [form, setForm] = useState<FormState>({ kind: 'closed' });
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const data = useLiveQuery(async () => {
    const [accounts, categories, transactions, transfers] = await Promise.all([
      listAccounts(true),
      listCategories(undefined, true),
      listTransactions(),
      listTransfers(),
    ]);
    return { accounts, categories, transactions, transfers };
  }, []);

  if (!data) return <p className="text-sm text-ink-muted">{t('common.loading')}</p>;

  const activeAccounts = data.accounts.filter((a) => !a.archived);
  const accountById = new Map<string, Account>(data.accounts.map((a) => [a.id, a]));
  const categoryById = new Map<string, Category>(data.categories.map((c) => [c.id, c]));

  const rows: Row[] = [
    ...data.transactions.map<Row>((item) => ({
      key: `tx:${item.id}`,
      date: item.date,
      createdAt: item.createdAt,
      kind: 'transaction',
      item,
    })),
    ...data.transfers.map<Row>((item) => ({
      key: `tr:${item.id}`,
      date: item.date,
      createdAt: item.createdAt,
      kind: 'transfer',
      item,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

  async function handleDelete(row: Row) {
    setError(null);
    try {
      if (row.kind === 'transaction') await deleteTransaction(row.item.id);
      else await deleteTransfer(row.item.id);
      setConfirmKey(null);
    } catch (err) {
      setError(errorMessage(lang, err));
    }
  }

  const closeForm = () => setForm({ kind: 'closed' });

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t('ops.title')} />

      {activeAccounts.length === 0 ? (
        <EmptyState
          message={t('ops.noAccounts')}
          action={
            <Link to="/accounts">
              <Button>{t('dashboard.addAccount')}</Button>
            </Link>
          }
        />
      ) : (
        <>
          {form.kind === 'closed' ? (
            <div className="grid grid-cols-3 gap-2">
              <Button onClick={() => setForm({ kind: 'transaction', type: 'expense', editing: null })}>
                {t('ops.addExpense')}
              </Button>
              <Button variant="ghost" onClick={() => setForm({ kind: 'transaction', type: 'income', editing: null })}>
                {t('ops.addIncome')}
              </Button>
              <Button variant="ghost" onClick={() => setForm({ kind: 'transfer' })}>
                {t('ops.addTransfer')}
              </Button>
            </div>
          ) : null}

          {form.kind === 'transaction' ? (
            <TransactionForm
              key={form.editing?.id ?? `new-${form.type}`}
              accounts={activeAccounts}
              categories={data.categories}
              initialType={form.type}
              editing={form.editing}
              onDone={closeForm}
            />
          ) : null}
          {form.kind === 'transfer' ? <TransferForm accounts={activeAccounts} onDone={closeForm} /> : null}

          {error ? <p className="text-sm text-loss">{error}</p> : null}

          {rows.length === 0 ? (
            <EmptyState message={t('ops.empty')} />
          ) : (
            <ul className="flex flex-col gap-3">
              {rows.map((row) => {
                const isConfirming = confirmKey === row.key;
                const deleteControl = isConfirming ? (
                  <div className="flex flex-col gap-2 rounded-xl bg-loss/10 p-3 text-sm">
                    <p>{t('ops.deleteConfirm')}</p>
                    <div className="flex gap-2">
                      <Button variant="danger" className="flex-1" onClick={() => handleDelete(row)}>
                        {t('common.delete')}
                      </Button>
                      <Button variant="ghost" className="flex-1" onClick={() => setConfirmKey(null)}>
                        {t('common.cancel')}
                      </Button>
                    </div>
                  </div>
                ) : null;

                if (row.kind === 'transaction') {
                  const tx = row.item;
                  const category = categoryById.get(tx.categoryId);
                  const account = accountById.get(tx.accountId);
                  return (
                    <li key={row.key}>
                      <Card className="flex flex-col gap-2">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="truncate font-semibold">{tx.description || categoryName(category, t)}</div>
                            <div className="truncate text-xs text-ink-muted">
                              {categoryName(category, t)} · {account?.name ?? '—'} · <span className="num">{tx.date}</span>
                            </div>
                          </div>
                          <Money
                            minor={tx.type === 'income' ? tx.amountMinor : -tx.amountMinor}
                            currency={tx.currency}
                            tone={tx.type === 'income' ? 'gain' : 'loss'}
                            signed
                          />
                        </div>
                        {deleteControl ?? (
                          <div className="flex gap-2">
                            <Button
                              variant="ghost"
                              className="flex-1"
                              onClick={() => setForm({ kind: 'transaction', type: tx.type, editing: tx })}
                            >
                              {t('common.edit')}
                            </Button>
                            <Button variant="danger" className="flex-1" onClick={() => setConfirmKey(row.key)}>
                              {t('common.delete')}
                            </Button>
                          </div>
                        )}
                      </Card>
                    </li>
                  );
                }

                const tr = row.item;
                const fromName = accountById.get(tr.fromAccountId)?.name ?? '—';
                const toName = accountById.get(tr.toAccountId)?.name ?? '—';
                return (
                  <li key={row.key}>
                    <Card className="flex flex-col gap-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-semibold">{t('ops.transferLabel')}</div>
                          <div className="truncate text-xs text-ink-muted">
                            {fromName} · {toName} · <span className="num">{tr.date}</span>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-0.5">
                          <Money minor={tr.fromAmountMinor} currency={tr.fromCurrency} tone="muted" />
                          {tr.rate ? (
                            <Money minor={tr.toAmountMinor} currency={tr.toCurrency} tone="muted" />
                          ) : null}
                        </div>
                      </div>
                      {deleteControl ?? (
                        <Button variant="danger" onClick={() => setConfirmKey(row.key)}>
                          {t('common.delete')}
                        </Button>
                      )}
                    </Card>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
