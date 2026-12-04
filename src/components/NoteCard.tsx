import {Pencil, Pin, Trash2} from 'lucide-react';
import {useState} from 'react';
import type {Note} from '../types/note';

interface NoteCardProps {
  note: Note;
  isEditing: boolean;
  isBusy: boolean;
  onEdit: (note: Note) => void;
  onTogglePin: (note: Note) => void;
  onDelete: (id: number) => void;
}

function formatTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return 'Just now';
  }
  const now = new Date();
  const diffSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (diffSeconds < 45) {
    return 'Just now';
  }
  if (diffSeconds < 3600) {
    const mins = Math.floor(diffSeconds / 60);
    return `${mins}m ago`;
  }
  if (diffSeconds < 86400 && date.getDate() === now.getDate()) {
    return date.toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'});
  }
  return date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
}

export function NoteCard({
  note,
  isEditing,
  isBusy,
  onEdit,
  onTogglePin,
  onDelete,
}: NoteCardProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const wordCount = note.content.trim()
    ? note.content.trim().split(/\s+/).length
    : 0;

  return (
    <article
      className={`bg-white rounded-xl p-6 transition-colors border ${
        isEditing
          ? 'border-blue-600 ring-2 ring-blue-600/10'
          : 'border-slate-200 hover:border-slate-300'
      }`}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
            {note.pinned && (
              <>
                <span className="font-medium text-blue-700">Pinned</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span className="font-medium text-slate-700">{note.category}</span>
            <span aria-hidden="true">·</span>
            <time
              dateTime={note.updated_at}
              className="font-mono tabular-nums"
              title={new Date(note.updated_at).toLocaleString()}
            >
              {formatTimestamp(note.updated_at)}
            </time>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {wordCount} {wordCount === 1 ? 'word' : 'words'}
            </span>
          </div>

          <h3 className="mt-2 font-display text-xl font-semibold tracking-tight text-slate-900 break-words">
            {note.title}
          </h3>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onTogglePin(note)}
            disabled={isBusy}
            aria-label={note.pinned ? `Unpin ${note.title}` : `Pin ${note.title}`}
            title={note.pinned ? 'Unpin note' : 'Pin note'}
            className={`inline-flex items-center justify-center w-10 h-10 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              note.pinned
                ? 'text-blue-700 bg-blue-50 hover:bg-blue-100'
                : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Pin className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onEdit(note)}
            disabled={isBusy}
            aria-label={`Edit ${note.title}`}
            title="Edit note"
            className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <Pencil className="w-4 h-4" aria-hidden="true" />
          </button>

          {!confirmingDelete ? (
            <button
              type="button"
              onClick={() => setConfirmingDelete(true)}
              disabled={isBusy}
              aria-label={`Delete ${note.title}`}
              title="Delete note"
              className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
          ) : (
            <div className="flex items-center gap-1.5 pl-1">
              <button
                type="button"
                onClick={() => onDelete(note.id)}
                disabled={isBusy}
                className="h-9 px-3 text-xs font-semibold text-white bg-rose-700 rounded-md hover:bg-rose-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600"
              >
                Confirm Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                disabled={isBusy}
                className="h-9 px-2.5 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {note.content && (
        <p className="mt-3 text-[15px] leading-relaxed text-slate-700 whitespace-pre-wrap break-words max-w-[72ch]">
          {note.content}
        </p>
      )}
    </article>
  );
}
