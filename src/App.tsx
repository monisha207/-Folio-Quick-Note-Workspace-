import {AlertCircle, RotateCcw, Search, X} from 'lucide-react';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {NoteCard} from './components/NoteCard';
import {NoteComposer} from './components/NoteComposer';
import {createNote, deleteNote, fetchNotes, updateNote} from './lib/api';
import {
  NOTE_CATEGORIES,
  type Note,
  type NoteCategory,
  type NoteFilter,
} from './types/note';

const FILTER_OPTIONS: NoteFilter[] = ['All', 'Pinned', ...NOTE_CATEGORIES];

export default function App() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Composer state
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<NoteCategory>('General');
  const [pinned, setPinned] = useState(false);
  const [editingNote, setEditingNote] = useState<Note | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [busyNoteId, setBusyNoteId] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Filter & search state
  const [activeFilter, setActiveFilter] = useState<NoteFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const loadNotesFromServer = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const fetched = await fetchNotes();
      setNotes(fetched);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load saved notes.',
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotesFromServer();
  }, [loadNotesFromServer]);

  useEffect(() => {
    if (!statusMessage || statusMessage.type !== 'success') {
      return;
    }
    const timer = window.setTimeout(() => {
      setStatusMessage(null);
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [statusMessage]);

  const resetComposer = useCallback(() => {
    setEditingNote(null);
    setTitle('');
    setContent('');
    setCategory('General');
    setPinned(false);
  }, []);

  const handleStartNewNote = () => {
    resetComposer();
    setStatusMessage(null);
    titleInputRef.current?.focus();
    document.getElementById('composer')?.scrollIntoView({behavior: 'smooth', block: 'nearest'});
  };

  const handleFocusSearch = () => {
    searchInputRef.current?.focus();
    document.getElementById('saved-notes')?.scrollIntoView({behavior: 'smooth', block: 'nearest'});
  };

  const handleSaveNote = async () => {
    setIsSaving(true);
    setStatusMessage(null);
    try {
      if (editingNote) {
        const updated = await updateNote(editingNote.id, {
          title,
          content,
          category,
          pinned,
        });
        setNotes((prev) =>
          sortNotes(prev.map((item) => (item.id === updated.id ? updated : item))),
        );
        resetComposer();
        setStatusMessage({
          type: 'success',
          text: `Updated "${updated.title}" in database.`,
        });
      } else {
        const created = await createNote({
          title,
          content,
          category,
          pinned,
        });
        setNotes((prev) => sortNotes([created, ...prev]));
        resetComposer();
        setStatusMessage({
          type: 'success',
          text: `Saved "${created.title}" to database.`,
        });
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save note.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleEditNote = (note: Note) => {
    setEditingNote(note);
    setTitle(note.title);
    setContent(note.content);
    setCategory(note.category);
    setPinned(note.pinned);
    setStatusMessage(null);
    titleInputRef.current?.focus();
    document.getElementById('composer')?.scrollIntoView({behavior: 'smooth', block: 'nearest'});
  };

  const handleTogglePin = async (note: Note) => {
    setBusyNoteId(note.id);
    try {
      const updated = await updateNote(note.id, {pinned: !note.pinned});
      setNotes((prev) =>
        sortNotes(prev.map((item) => (item.id === updated.id ? updated : item))),
      );
      if (editingNote?.id === updated.id) {
        setEditingNote(updated);
        setPinned(updated.pinned);
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not update pin state.',
      });
    } finally {
      setBusyNoteId(null);
    }
  };

  const handleDeleteNote = async (id: number) => {
    setBusyNoteId(id);
    try {
      await deleteNote(id);
      setNotes((prev) => prev.filter((item) => item.id !== id));
      if (editingNote?.id === id) {
        resetComposer();
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not delete note.',
      });
    } finally {
      setBusyNoteId(null);
    }
  };

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes.filter((note) => {
      if (activeFilter === 'Pinned' && !note.pinned) {
        return false;
      }
      if (
        activeFilter !== 'All' &&
        activeFilter !== 'Pinned' &&
        note.category !== activeFilter
      ) {
        return false;
      }
      if (q) {
        return (
          note.title.toLowerCase().includes(q) ||
          note.content.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [notes, activeFilter, searchQuery]);

  const pinnedCount = useMemo(
    () => notes.filter((note) => note.pinned).length,
    [notes],
  );

  return (
    <div id="top" className="min-h-screen flex flex-col bg-[#F8F9FA] text-slate-900">
      <header className="sticky top-0 z-20 bg-[#F8F9FA]/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-[1320px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
          >
            Folio
          </a>

          <nav
            aria-label="Workspace navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            <button
              type="button"
              onClick={() => setActiveFilter('All')}
              className={`py-1 hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 ${
                activeFilter === 'All' ? 'text-slate-900 underline' : ''
              }`}
            >
              All Notes
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter('Pinned')}
              className={`py-1 hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 ${
                activeFilter === 'Pinned' ? 'text-slate-900 underline' : ''
              }`}
            >
              Pinned
            </button>
            <button
              type="button"
              onClick={handleStartNewNote}
              className="py-1 hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Write Note
            </button>
            <button
              type="button"
              onClick={handleFocusSearch}
              className="py-1 hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Search Notes
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleStartNewNote}
              className="h-10 px-4 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              New Note
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1320px] mx-auto px-6 py-8 lg:py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 lg:sticky lg:top-24 min-w-0">
            <NoteComposer
              title={title}
              content={content}
              category={category}
              pinned={pinned}
              editingNote={editingNote}
              isSaving={isSaving}
              statusMessage={statusMessage}
              titleInputRef={titleInputRef}
              onTitleChange={setTitle}
              onContentChange={setContent}
              onCategoryChange={setCategory}
              onPinnedChange={setPinned}
              onSubmit={() => void handleSaveNote()}
              onCancelEdit={() => {
                resetComposer();
                setStatusMessage(null);
              }}
            />
          </div>

          <section
            id="saved-notes"
            aria-labelledby="saved-notes-heading"
            className="lg:col-span-7 min-w-0"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-4 pb-5 border-b border-slate-200">
              <div>
                <h2
                  id="saved-notes-heading"
                  className="font-display text-2xl font-semibold tracking-tight text-slate-900"
                >
                  Saved Notes
                </h2>
                <p className="mt-1 text-sm text-slate-500 font-mono tabular-nums">
                  {notes.length} {notes.length === 1 ? 'note' : 'notes'} stored
                  {pinnedCount > 0 ? ` · ${pinnedCount} pinned` : ''}
                </p>
              </div>

              <div className="relative w-full sm:w-72">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search saved notes..."
                  aria-label="Search saved notes"
                  className="w-full h-10 pl-10 pr-9 text-sm text-slate-900 placeholder:text-slate-400 bg-white border border-slate-200 rounded-lg transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 rounded"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Filter notes"
                className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg"
              >
                {FILTER_OPTIONS.map((filter) => {
                  const active = activeFilter === filter;
                  return (
                    <button
                      key={filter}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveFilter(filter)}
                      className={`h-9 px-3.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                        active
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {filter}
                    </button>
                  );
                })}
              </div>

              {(activeFilter !== 'All' || searchQuery.trim() !== '') && (
                <span className="text-xs text-slate-500 font-mono tabular-nums">
                  Showing {filteredNotes.length} of {notes.length}
                </span>
              )}
            </div>

            <div className="mt-6 space-y-4">
              {isLoading ? (
                <div className="space-y-4" aria-label="Loading notes">
                  {[1, 2, 3].map((slot) => (
                    <div
                      key={slot}
                      className="bg-white border border-slate-200 rounded-xl p-6 animate-pulse"
                    >
                      <div className="h-3.5 w-44 bg-slate-200 rounded" />
                      <div className="mt-3 h-6 w-2/3 bg-slate-200 rounded" />
                      <div className="mt-3 h-4 w-full bg-slate-100 rounded" />
                      <div className="mt-2 h-4 w-4/5 bg-slate-100 rounded" />
                    </div>
                  ))}
                </div>
              ) : loadError ? (
                <div className="bg-white border border-rose-200 rounded-xl p-6">
                  <div className="flex items-start gap-3 text-rose-800">
                    <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <h3 className="text-base font-semibold">
                        Could not load notes
                      </h3>
                      <p className="mt-1 text-sm text-rose-700">{loadError}</p>
                      <button
                        type="button"
                        onClick={() => void loadNotesFromServer()}
                        className="mt-4 inline-flex items-center gap-2 h-10 px-4 text-sm font-medium text-slate-900 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                      >
                        <RotateCcw className="w-4 h-4" aria-hidden="true" />
                        <span>Retry</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : filteredNotes.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
                  <h3 className="font-display text-xl font-semibold text-slate-900">
                    {notes.length === 0
                      ? 'No notes saved yet'
                      : 'No matching notes'}
                  </h3>
                  <p className="mt-2 text-sm text-slate-500 max-w-md mx-auto">
                    {notes.length === 0
                      ? 'Write your first note in the editor on the left and click Save Note to store it in the SQLite database.'
                      : 'Try clearing your search term or switching back to the All filter.'}
                  </p>
                  {notes.length === 0 ? (
                    <button
                      type="button"
                      onClick={handleStartNewNote}
                      className="mt-5 h-10 px-4 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors"
                    >
                      Write First Note
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveFilter('All');
                        setSearchQuery('');
                      }}
                      className="mt-5 h-10 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                    >
                      Reset Filters
                    </button>
                  )}
                </div>
              ) : (
                filteredNotes.map((note) => (
                  <NoteCard
                    key={note.id}
                    note={note}
                    isEditing={editingNote?.id === note.id}
                    isBusy={busyNoteId === note.id}
                    onEdit={handleEditNote}
                    onTogglePin={(item) => void handleTogglePin(item)}
                    onDelete={(id) => void handleDeleteNote(id)}
                  />
                ))
              )}
            </div>
          </section>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-[1320px] mx-auto px-6 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>Folio Quick Note Workspace</span>
          <span>Persisted in SQLite via Python backend</span>
        </div>
      </footer>
    </div>
  );
}

function sortNotes(list: Note[]): Note[] {
  return [...list].sort((a, b) => {
    if (a.pinned !== b.pinned) {
      return a.pinned ? -1 : 1;
    }
    const timeDiff =
      new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    if (timeDiff !== 0) {
      return timeDiff;
    }
    return b.id - a.id;
  });
}
