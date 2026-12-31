import { db } from '../../database/db';
import { todayIso } from '../../utils/date';
import { DomainError } from '../errors';

export const BACKUP_FORMAT = 'masroofi-backup';
export const BACKUP_VERSION = 1;

/** Every table that holds financial data. UI preferences and the PIN are kept outside the database. */
export const BACKUP_TABLES = [
  'accounts',
  'categories',
  'transactions',
  'transfers',
  'savingsGoals',
  'savingsContributions',
  'debts',
  'debtPayments',
  'budgets',
  'bills',
  'billPayments',
  'purchases',
  'challenges',
  'challengeChecks',
  'notes',
] as const;

export type BackupTable = (typeof BACKUP_TABLES)[number];
export type BackupRow = Record<string, unknown>;

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  data: Record<BackupTable, BackupRow[]>;
}

/** Reads every financial table into one object. */
export async function createBackup(now: Date = new Date()): Promise<BackupFile> {
  const tables = await Promise.all(BACKUP_TABLES.map((name) => db.table(name).toArray()));
  const data = Object.fromEntries(BACKUP_TABLES.map((name, i) => [name, tables[i]])) as BackupFile['data'];
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: now.toISOString(), data };
}

export function backupFileName(now: Date = new Date()): string {
  return `masroofi-backup-${todayIso(now)}.json`;
}

export function countRecords(backup: BackupFile): number {
  return BACKUP_TABLES.reduce((sum, name) => sum + backup.data[name].length, 0);
}

function isPlainObject(value: unknown): value is BackupRow {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Checks the structure of a backup read from a file before anything is written. It checks the format,
 * the version, that every table is present, that every row has a unique text id, and that every amount
 * (a field whose name ends in "Minor") is a whole number. It does not check every field.
 */
export function parseBackup(input: unknown): BackupFile {
  if (!isPlainObject(input) || input.format !== BACKUP_FORMAT) throw new DomainError('BACKUP_INVALID');
  if (input.version !== BACKUP_VERSION) {
    const version = typeof input.version === 'number' ? input.version : 0;
    throw new DomainError(version > BACKUP_VERSION ? 'BACKUP_VERSION_UNSUPPORTED' : 'BACKUP_INVALID');
  }
  const exportedAt = input.exportedAt;
  const tablesIn = input.data;
  if (typeof exportedAt !== 'string' || !isPlainObject(tablesIn)) throw new DomainError('BACKUP_INVALID');

  const data = {} as BackupFile['data'];
  for (const name of BACKUP_TABLES) {
    const rows = tablesIn[name];
    if (!Array.isArray(rows)) throw new DomainError('BACKUP_INVALID');

    const ids = new Set<string>();
    for (const row of rows) {
      if (!isPlainObject(row) || typeof row.id !== 'string' || row.id === '') throw new DomainError('BACKUP_INVALID');
      if (ids.has(row.id)) throw new DomainError('BACKUP_INVALID');
      ids.add(row.id);
      for (const [key, value] of Object.entries(row)) {
        if (key.endsWith('Minor') && (typeof value !== 'number' || !Number.isSafeInteger(value))) {
          throw new DomainError('BACKUP_INVALID');
        }
      }
    }
    data[name] = rows as BackupRow[];
  }

  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt, data };
}

/**
 * Replaces all financial data with the backup, in one transaction: if any row cannot be written, the
 * existing data stays exactly as it was.
 */
export async function restoreBackup(backup: BackupFile): Promise<void> {
  const tables = BACKUP_TABLES.map((name) => db.table(name));
  await db.transaction('rw', tables, async () => {
    for (const table of tables) await table.clear();
    for (const [index, name] of BACKUP_TABLES.entries()) {
      const rows = backup.data[name];
      if (rows.length > 0) await tables[index].bulkAdd(rows);
    }
  });
}
