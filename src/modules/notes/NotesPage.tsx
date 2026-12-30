import { useLiveQuery } from 'dexie-react-hooks';
import { useState, type FormEvent } from 'react';
import { usePreferences } from '../../app/preferences';
import { createNote, deleteNote, listNotes, updateNote } from '../../database/repositories/notes';
import { errorMessage, useT } from '../../i18n/translate';
import type { Note } from '../../types/finance';
import { Button, Card, EmptyState, Field, PageHeader, inputClass } from '../../components/common/ui';

export function NotesPage() {
  const t = useT();
  const lang = usePreferences((s) => s.language);
  const notes = useLiveQuery(() => listNotes(), []);
  const [editing, setEditing] = useState<string | 'new' | null>(null);

  if (!notes) return <p className="text-sm text-ink-muted">{t('common.loading')}</p>;

  const editingNote = editing !== null && editing !== 'new' ? notes.find((n) => n.id === editing) : undefined;
  const dateFormat = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('notes.title')}
        action={editing === null ? <Button onClick={() => setEditing('new')}>{t('notes.new')}</Button> : null}
      />

      {editing !== null ? (
        <NoteEditor key={editing} note={editingNote} onDone={() => setEditing(null)} />
      ) : null}

      {notes.length === 0 && editing === null ? <EmptyState message={t('notes.empty')} /> : null}

      <ul className="flex flex-col gap-3">
        {notes.map((note) => (
          <li key={note.id}>
            <button
              type="button"
              onClick={() => setEditing(note.id)}
              className="flex w-full flex-col gap-1 rounded-2xl border border-surface-border bg-surface-card p-4 text-start hover:bg-surface-raised"
            >
              <span className="truncate font-semibold">{note.title || firstLine(note.body)}</span>
              {note.title && note.body ? (
                <span className="line-clamp-2 whitespace-pre-line text-sm text-ink-muted">{note.body}</span>
              ) : null}
              <span className="num text-xs text-ink-muted">{dateFormat.format(new Date(note.updatedAt))}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function firstLine(body: string): string {
  return body.split('\n')[0] ?? '';
}

function NoteEditor({ note, onDone }: { note: Note | undefined; onDone: () => void }) {
  const t = useT();
  const lang = usePreferences((s) => s.language);
  const [title, setTitle] = useState(note?.title ?? '');
  const [body, setBody] = useState(note?.body ?? '');
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    try {
      if (note) await updateNote(note.id, { title, body });
      else await createNote({ title, body });
      onDone();
    } catch (err) {
      setError(errorMessage(lang, err));
    }
  }

  async function remove() {
    if (!note) return;
    setError(null);
    try {
      await deleteNote(note.id);
      onDone();
    } catch (err) {
      setError(errorMessage(lang, err));
    }
  }

  return (
    <Card>
      <form className="flex flex-col gap-3" onSubmit={(e) => void save(e)}>
        <Field label={t('notes.titleLabel')}>
          <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label={t('notes.bodyLabel')}>
          <textarea
            className={`${inputClass} min-h-40 py-2`}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </Field>
        {error ? (
          <p role="alert" className="text-sm text-loss">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button type="submit">{t('common.save')}</Button>
          <Button variant="ghost" onClick={onDone}>
            {t('common.cancel')}
          </Button>
          {note ? (
            confirming ? (
              <>
                <Button variant="danger" onClick={() => void remove()}>
                  {t('common.confirm')}
                </Button>
                <Button variant="ghost" onClick={() => setConfirming(false)}>
                  {t('common.cancel')}
                </Button>
              </>
            ) : (
              <Button variant="ghost" onClick={() => setConfirming(true)}>
                {t('common.delete')}
              </Button>
            )
          ) : null}
        </div>
      </form>
    </Card>
  );
}
