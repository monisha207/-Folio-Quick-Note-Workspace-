import type {Note, NoteCategory, NotePayload} from '../types/note';

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const message =
      data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
        ? data.error
        : `Request failed with status ${res.status}`;
    throw new Error(message);
  }
  return data as T;
}

export async function fetchNotes(options?: {
  query?: string;
  category?: NoteCategory | 'All';
  pinnedOnly?: boolean;
}): Promise<Note[]> {
  const params = new URLSearchParams();
  if (options?.query && options.query.trim()) {
    params.set('q', options.query.trim());
  }
  if (options?.category && options.category !== 'All') {
    params.set('category', options.category);
  }
  if (options?.pinnedOnly) {
    params.set('pinned', 'true');
  }
  const qs = params.toString();
  const url = qs ? `/api/notes?${qs}` : '/api/notes';
  const res = await fetch(url, {
    method: 'GET',
    headers: {Accept: 'application/json'},
    cache: 'no-store',
  });
  const data = await parseJsonResponse<{notes: Note[]}>(res);
  return data.notes;
}

export async function createNote(payload: NotePayload): Promise<Note> {
  const res = await fetch('/api/notes', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      title: payload.title,
      content: payload.content,
      category: payload.category,
      pinned: Boolean(payload.pinned),
    }),
  });
  const data = await parseJsonResponse<{note: Note}>(res);
  return data.note;
}

export async function updateNote(
  id: number,
  payload: Partial<NotePayload>,
): Promise<Note> {
  const res = await fetch(`/api/notes/${id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonResponse<{note: Note}>(res);
  return data.note;
}

export async function deleteNote(id: number): Promise<void> {
  const res = await fetch(`/api/notes/${id}`, {
    method: 'DELETE',
    headers: {Accept: 'application/json'},
  });
  await parseJsonResponse<{deleted: boolean; id: number}>(res);
}
