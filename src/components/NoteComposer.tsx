import {AlertCircle, Check, Pin} from 'lucide-react';
import type {FormEvent, KeyboardEvent, RefObject} from 'react';
import {NOTE_CATEGORIES, type Note, type NoteCategory} from '../types/note';

interface NoteComposerProps {
  title: string;
  content: string;
  category: NoteCategory;
  pinned: boolean;
  editingNote: Note | null;
  isSaving: boolean;
  statusMessage: {type: 'success' | 'error'; text: string} | null;
  titleInputRef: RefObject<HTMLInputElement | null>;
  onTitleChange: (value: string) => void;
  onContentChange: (value: string) => void;
  onCategoryChange: (value: NoteCategory) => void;
  onPinnedChange: (value: boolean) => void;
  onSubmit: () => void;
  onCancelEdit: () => void;
}

export function NoteComposer({
  title,
  content,
  category,
  pinned,
  editingNote,
  isSaving,
  statusMessage,
  titleInputRef,
  onTitleChange,
  onContentChange,
  onCategoryChange,
  onPinnedChange,
  onSubmit,
  onCancelEdit,
}: NoteComposerProps) {
  const trimmedWords = content.trim()
    ? content.trim().split(/\s+/).length
    : 0;
  const charCount = content.length;
  const canSubmit = !isSaving && (title.trim().length > 0 || content.trim().length > 0);

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (canSubmit) {
      onSubmit();
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && canSubmit) {
      e.preventDefault();
      onSubmit();
    }
  };

  return (
    <section
      id="composer"
      aria-labelledby="composer-heading"
      className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8"
    >
      <div className="flex items-start justify-between gap-4 pb-6 border-b border-slate-100">
        <div>
          <h1
            id="composer-heading"
            className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900"
          >
            {editingNote ? 'Edit Note' : 'Write a Quick Note'}
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            {editingNote
              ? `Updating entry #${editingNote.id} in the SQLite database.`
              : 'Notes are sent to the Python backend and persisted immediately.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onPinnedChange(!pinned)}
          aria-pressed={pinned}
          className={`inline-flex items-center gap-2 h-10 px-3.5 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 ${
            pinned
              ? 'bg-blue-50 border-blue-200 text-blue-700'
              : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300'
          }`}
        >
          <Pin className="w-4 h-4" aria-hidden="true" />
          <span>{pinned ? 'Pinned' : 'Pin Note'}</span>
        </button>
      </div>

      <form onSubmit={handleFormSubmit} className="mt-6 space-y-5">
        <div>
          <label
            htmlFor="note-title"
            className="block text-sm font-medium text-slate-700 mb-1.5"
          >
            Title
          </label>
          <input
            ref={titleInputRef}
            id="note-title"
            type="text"
            maxLength={160}
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder="Meeting takeaway, design idea, or reminder..."
            className="w-full h-11 px-3.5 text-base font-medium text-slate-900 placeholder:text-slate-400 bg-slate-50/60 border border-slate-200 rounded-lg transition-colors focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
          />
        </div>

        <div>
          <span className="block text-sm font-medium text-slate-700 mb-1.5">
            Category
          </span>
          <div
            role="group"
            aria-label="Note category"
            className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
          >
            {NOTE_CATEGORIES.map((item) => {
              const active = category === item;
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => onCategoryChange(item)}
                  aria-pressed={active}
                  className={`h-9 px-3.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="flex items-baseline justify-between mb-1.5">
            <label
              htmlFor="note-content"
              className="block text-sm font-medium text-slate-700"
            >
              Note
            </label>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {trimmedWords} {trimmedWords === 1 ? 'word' : 'words'} · {charCount.toLocaleString()} chars
            </span>
          </div>
          <textarea
            id="note-content"
            rows={8}
            maxLength={20000}
            value={content}
            onChange={(e) => onContentChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Write your note here. Press Ctrl+Enter (or Cmd+Enter) to save quickly."
            className="w-full p-3.5 text-[15px] leading-relaxed text-slate-900 placeholder:text-slate-400 bg-slate-50/60 border border-slate-200 rounded-lg resize-y min-h-[190px] transition-colors focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
          />
        </div>

        {statusMessage && (
          <div
            role="status"
            aria-live="polite"
            className={`flex items-center gap-2.5 px-3.5 py-2.5 text-sm rounded-lg border ${
              statusMessage.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {statusMessage.type === 'success' ? (
              <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>{statusMessage.text}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <span className="text-xs text-slate-500 font-mono">
            Ctrl / Cmd + Enter to save
          </span>
          <div className="flex items-center gap-3">
            {editingNote && (
              <button
                type="button"
                onClick={onCancelEdit}
                disabled={isSaving}
                className="h-10 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={!canSubmit}
              className="h-10 px-5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              {isSaving
                ? 'Saving...'
                : editingNote
                  ? 'Save Changes'
                  : 'Save Note'}
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
