import { db } from '../../database/db';
import { DomainError } from '../errors';
import {
  BACKUP_FORMAT,
  BACKUP_TABLES,
  BACKUP_VERSION,
  countRecords,
  createBackup,
  parseBackup,
  restoreBackup,
} from './backup';

const stamp = '2026-12-01T00:00:00.000Z';

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

async function addNote(id: string, body: string) {
  await db.notes.add({ id, title: '', body, createdAt: stamp, updatedAt: stamp });
}

/** A backup as it would come back from a file: serialised and parsed again. */
async function fileShaped(): Promise<unknown> {
  return JSON.parse(JSON.stringify(await createBackup(new Date('2026-12-31T10:00:00Z'))));
}

function codeOf(fn: () => unknown): string | null {
  try {
    fn();
    return null;
  } catch (error) {
    return error instanceof DomainError ? error.code : 'UNKNOWN';
  }
}

describe('createBackup and restoreBackup', () => {
  it('restores exactly what was exported, replacing newer data', async () => {
    await addNote('n1', 'first');
    await addNote('n2', 'second');
    const text = JSON.stringify(await createBackup());

    await db.notes.clear();
    await addNote('later', 'added after the backup');
    await restoreBackup(parseBackup(JSON.parse(text)));

    const ids = (await db.notes.toArray()).map((n) => n.id).sort();
    expect(ids).toEqual(['n1', 'n2']);
  });

  it('records the format, version and export time', async () => {
    const backup = await createBackup(new Date('2026-12-31T10:00:00Z'));
    expect(backup).toMatchObject({
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: '2026-12-31T10:00:00.000Z',
    });
    expect(Object.keys(backup.data).sort()).toEqual([...BACKUP_TABLES].sort());
  });

  it('keeps existing data when a restore fails part way', async () => {
    await addNote('keep', 'existing');
    const backup = parseBackup(await fileShaped());
    const broken = { ...backup, data: { ...backup.data, notes: [{ id: 'dup' }, { id: 'dup' }] } };

    await expect(restoreBackup(broken)).rejects.toThrow();
    expect((await db.notes.toArray()).map((n) => n.id)).toEqual(['keep']);
  });
});

describe('parseBackup', () => {
  it('accepts a backup produced by this app', async () => {
    const backup = parseBackup(await fileShaped());
    expect(countRecords(backup)).toBe(0);
  });

  it('rejects a file that is not a Masroofi backup', async () => {
    expect(codeOf(() => parseBackup({ hello: 'world' }))).toBe('BACKUP_INVALID');
    expect(codeOf(() => parseBackup(null))).toBe('BACKUP_INVALID');
  });

  it('rejects a backup made by a newer version of the app', async () => {
    const file = { ...(await fileShaped()) as object, version: BACKUP_VERSION + 1 };
    expect(codeOf(() => parseBackup(file))).toBe('BACKUP_VERSION_UNSUPPORTED');
  });

  it('rejects a backup with a missing table', async () => {
    const file = (await fileShaped()) as { data: Record<string, unknown> };
    delete file.data.notes;
    expect(codeOf(() => parseBackup(file))).toBe('BACKUP_INVALID');
  });

  it('rejects rows without an id or with a duplicate id', async () => {
    const file = (await fileShaped()) as { data: Record<string, unknown[]> };
    file.data.notes = [{ id: 'a' }, { id: 'a' }];
    expect(codeOf(() => parseBackup(file))).toBe('BACKUP_INVALID');

    const missing = (await fileShaped()) as { data: Record<string, unknown[]> };
    missing.data.notes = [{ body: 'no id' }];
    expect(codeOf(() => parseBackup(missing))).toBe('BACKUP_INVALID');
  });

  it('rejects amounts that are not whole numbers', async () => {
    const file = (await fileShaped()) as { data: Record<string, unknown[]> };
    file.data.transactions = [{ id: 't1', amountMinor: 12.5 }];
    expect(codeOf(() => parseBackup(file))).toBe('BACKUP_INVALID');
  });
});
