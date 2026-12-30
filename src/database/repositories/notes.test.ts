import { db } from '../db';
import { createNote, deleteNote, listNotes, updateNote } from './notes';

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('notes', () => {
  it('creates a note with trimmed fields, and allows an empty title', async () => {
    const note = await createNote({ title: '  ', body: '  Buy milk  ' });
    expect(note).toMatchObject({ title: '', body: 'Buy milk' });
    expect(await listNotes()).toHaveLength(1);
  });

  it('refuses a note with neither title nor body', async () => {
    await expect(createNote({ title: ' ', body: '' })).rejects.toMatchObject({ code: 'NOTE_EMPTY' });
    expect(await listNotes()).toHaveLength(0);
  });

  it('updates a note and keeps its creation time', async () => {
    const note = await createNote({ title: 'Plan', body: 'Draft' });
    const updated = await updateNote(note.id, { title: 'Plan', body: 'Final' });
    expect(updated.body).toBe('Final');
    expect(updated.createdAt).toBe(note.createdAt);
    await expect(updateNote('missing', { title: 'x', body: '' })).rejects.toMatchObject({ code: 'NOTE_NOT_FOUND' });
  });

  it('deletes a note, and reports unknown ids', async () => {
    const note = await createNote({ title: 'Temp', body: '' });
    await deleteNote(note.id);
    expect(await listNotes()).toHaveLength(0);
    await expect(deleteNote(note.id)).rejects.toMatchObject({ code: 'NOTE_NOT_FOUND' });
  });
});
