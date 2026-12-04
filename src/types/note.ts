export type NoteCategory = 'General' | 'Work' | 'Ideas' | 'Tasks';

export const NOTE_CATEGORIES: NoteCategory[] = [
  'General',
  'Work',
  'Ideas',
  'Tasks',
];

export type NoteFilter = 'All' | 'Pinned' | NoteCategory;

export interface Note {
  id: number;
  title: string;
  content: string;
  category: NoteCategory;
  pinned: boolean;
  created_at: string;
  updated_at: string;
}

export interface NotePayload {
  title: string;
  content: string;
  category: NoteCategory;
  pinned?: boolean;
}
