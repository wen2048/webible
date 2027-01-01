import {
  BackupPayload,
  BookmarkRecord,
  EmphasisColorType,
  EmphasisRecord,
  HistoryRecord,
  NoteRecord,
  ReadingPlanRecord,
  ReadingPlanRound,
  ReadingPlanType,
} from '../types/bible';

export type BibleDbName = 'core' | 'original';

export interface BibleDbDriver {
  initCore(): Promise<void>;
  initOriginal(): Promise<void>;
  query<T = Record<string, unknown>>(db: BibleDbName, sql: string, params?: (string | number | null)[]): Promise<T[]>;
}

export interface UserDbDriver {
  init(): Promise<void>;

  // Bookmarks
  getBookmarks(): Promise<BookmarkRecord[]>;
  isBookmarked(bookIndex: number, chapter: number, section: number, flag: number): Promise<boolean>;
  addBookmark(item: Omit<BookmarkRecord, '_id'>): Promise<BookmarkRecord>;
  removeBookmark(id: number): Promise<void>;
  removeBookmarkByRef(bookIndex: number, chapter: number, section: number, flag: number): Promise<void>;

  // History
  getHistory(limit?: number): Promise<HistoryRecord[]>;
  addHistory(item: Omit<HistoryRecord, '_id'>): Promise<void>;
  clearHistory(): Promise<void>;

  // Emphases (6-color char-level highlights)
  getChapterEmphases(bookIndex: number, chapter: number, version?: string): Promise<EmphasisRecord[]>;
  getAllEmphases(): Promise<EmphasisRecord[]>;
  replaceVerseEmphases(
    bookIndex: number,
    chapter: number,
    section: number,
    flag: number,
    version: string,
    ranges: { location: number; length: number; type: EmphasisColorType }[]
  ): Promise<void>;

  // Notes
  getNotes(): Promise<NoteRecord[]>;
  getVerseNotes(bookIndex: number, chapter: number, section: number, flag?: number): Promise<NoteRecord[]>;
  saveNote(note: Omit<NoteRecord, '_id'> & { _id?: number }): Promise<NoteRecord>;
  deleteNote(id: number): Promise<void>;

  // Reading Plan
  getReadingPlanRounds(): Promise<ReadingPlanRound[]>;
  createReadingPlanRound(type: ReadingPlanType, ot: number, total: number): Promise<ReadingPlanRound>;
  deleteReadingPlanRound(roundId: number): Promise<void>;
  getRoundRecords(roundId: number): Promise<ReadingPlanRecord[]>;
  togglePlanDayRecord(roundId: number, day: number): Promise<{ checked: boolean; record?: ReadingPlanRecord }>;

  // Backup / Restore & Cloud Sync
  exportBackup(): Promise<BackupPayload>;
  importBackup(payload: BackupPayload): Promise<{
    bookmarks: number;
    notes: number;
    emphases: number;
    history: number;
    rounds: number;
    records: number;
  }>;
  replaceAllUserData(payload: BackupPayload): Promise<void>;
}
