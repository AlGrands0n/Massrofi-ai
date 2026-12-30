import { db } from '../db';
import type { Note } from '../../types/finance';
import { DomainError } from '../../services/errors';
import { newId } from '../../utils/id';

export interface NoteInput {
  title: string;
  body: string;
}

function normalize(input: NoteInput): NoteInput {
  const title = input.title.trim();
  const body = input.body.trim();
  if (!title && !body) throw new DomainError('NOTE_EMPTY');
  return { title, body };
}

export async function createNote(input: NoteInput): Promise<Note> {
  const fields = normalize(input);
  const now = new Date().toISOString();
  const note: Note = { id: newId(), ...fields, createdAt: now, updatedAt: now };
  await db.notes.add(note);
  return note;
}

export async function updateNote(id: string, input: NoteInput): Promise<Note> {
  const fields = normalize(input);
  return db.transaction('rw', db.notes, async () => {
    const existing = await db.notes.get(id);
    if (!existing) throw new DomainError('NOTE_NOT_FOUND');
    const updated: Note = { ...existing, ...fields, updatedAt: new Date().toISOString() };
    await db.notes.put(updated);
    return updated;
  });
}

/** Most recently changed first. */
export async function listNotes(): Promise<Note[]> {
  const rows = await db.notes.toArray();
  return rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function deleteNote(id: string): Promise<void> {
  const existing = await db.notes.get(id);
  if (!existing) throw new DomainError('NOTE_NOT_FOUND');
  await db.notes.delete(id);
}
