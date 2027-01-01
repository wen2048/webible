import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system';
import * as SQLite from 'expo-sqlite';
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
import { BibleDbDriver, BibleDbName, UserDbDriver } from './types';

const SQLITE_DIR = `${FileSystem.documentDirectory}SQLite`;

async function ensureBundledDb(filename: string, assetModule: number): Promise<SQLite.SQLiteDatabase> {
  const dirInfo = await FileSystem.getInfoAsync(SQLITE_DIR);
  if (!dirInfo.exists) {
    await FileSystem.makeDirectoryAsync(SQLITE_DIR, { intermediates: true });
  }
  const targetPath = `${SQLITE_DIR}/${filename}`;
  const fileInfo = await FileSystem.getInfoAsync(targetPath);

  if (!fileInfo.exists || (fileInfo.size ?? 0) < 1024) {
    const asset = Asset.fromModule(assetModule);
    await asset.downloadAsync();
    if (!asset.localUri) {
      throw new Error(`Failed to resolve bundled database asset: ${filename}`);
    }
    await FileSystem.copyAsync({ from: asset.localUri, to: targetPath });
    // Free temporary cache copy once persisted inside SQLite directory
    if (asset.localUri.startsWith('file://') && asset.localUri !== targetPath) {
      FileSystem.deleteAsync(asset.localUri, { idempotent: true }).catch(() => {});
    }
  }

  return SQLite.openDatabaseAsync(filename);
}

class NativeBibleDbDriver implements BibleDbDriver {
  private coreDb: SQLite.SQLiteDatabase | null = null;
  private origDb: SQLite.SQLiteDatabase | null = null;
  private corePromise: Promise<void> | null = null;
  private origPromise: Promise<void> | null = null;

  async initCore(): Promise<void> {
    if (this.coreDb) return;
    if (!this.corePromise) {
      this.corePromise = (async () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const mod = require('../../assets/db/bible_core.db');
        this.coreDb = await ensureBundledDb('bible_core.db', mod);
      })();
    }
    return this.corePromise;
  }

  async initOriginal(): Promise<void> {
    if (this.origDb) return;
    if (!this.origPromise) {
      this.origPromise = (async () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const mod = require('../../assets/db/bible_original.db');
        this.origDb = await ensureBundledDb('bible_original.db', mod);
      })();
    }
    return this.origPromise;
  }

  async query<T = Record<string, unknown>>(
    db: BibleDbName,
    sql: string,
    params: (string | number | null)[] = []
  ): Promise<T[]> {
    if (db === 'core') {
      await this.initCore();
      return this.coreDb!.getAllAsync<T>(sql, params);
    }
    await this.initOriginal();
    return this.origDb!.getAllAsync<T>(sql, params);
  }
}

class NativeUserDbDriver implements UserDbDriver {
  private db: SQLite.SQLiteDatabase | null = null;
  private initPromise: Promise<void> | null = null;

  async init(): Promise<void> {
    if (this.db) return;
    if (!this.initPromise) {
      this.initPromise = (async () => {
        const db = await SQLite.openDatabaseAsync('user_data.db');
        await db.execAsync(`
          CREATE TABLE IF NOT EXISTS book_mark (
            _id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
            book_index INTEGER NOT NULL,
            chapter INTEGER NOT NULL,
            section INTEGER NOT NULL,
            flag INTEGER NOT NULL DEFAULT 0,
            content TEXT NOT NULL,
            time TEXT NOT NULL,
            version TEXT NOT NULL DEFAULT 'rcuv'
          );
          CREATE TABLE IF NOT EXISTS history (
            _id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
            book_index INTEGER NOT NULL,
            chapter INTEGER NOT NULL,
            section INTEGER NOT NULL,
            flag INTEGER NOT NULL DEFAULT 0,
            content TEXT NOT NULL,
            time TEXT NOT NULL,
            version TEXT NOT NULL DEFAULT 'rcuv'
          );
          CREATE TABLE IF NOT EXISTS emphasis (
            _id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
            book_index INTEGER NOT NULL,
            chapter INTEGER NOT NULL,
            section INTEGER NOT NULL,
            flag INTEGER NOT NULL DEFAULT 0,
            location INTEGER NOT NULL,
            length INTEGER NOT NULL,
            type INTEGER NOT NULL,
            version TEXT NOT NULL DEFAULT 'rcuv'
          );
          CREATE INDEX IF NOT EXISTS idx_emphasis_bc ON emphasis(book_index, chapter, version);
          CREATE TABLE IF NOT EXISTS note (
            _id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
            version TEXT NOT NULL DEFAULT 'rcuv',
            book_index INTEGER NOT NULL,
            chapter INTEGER NOT NULL,
            section INTEGER NOT NULL,
            flag INTEGER NOT NULL DEFAULT 0,
            title TEXT DEFAULT '',
            note TEXT NOT NULL,
            time TEXT NOT NULL
          );
          CREATE TABLE IF NOT EXISTS reading_plan_round (
            _id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
            type INTEGER NOT NULL,
            ot INTEGER NOT NULL DEFAULT 1,
            current INTEGER NOT NULL DEFAULT 0,
            total INTEGER NOT NULL DEFAULT 365,
            start_time TEXT NOT NULL,
            end_time TEXT,
            use_time INTEGER NOT NULL DEFAULT 0
          );
          CREATE TABLE IF NOT EXISTS reading_plan_record (
            _id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
            day INTEGER NOT NULL,
            time TEXT NOT NULL,
            round_id INTEGER NOT NULL
          );
          CREATE INDEX IF NOT EXISTS idx_rpr_round ON reading_plan_record(round_id, day);
        `);
        this.db = db;
      })();
    }
    return this.initPromise;
  }

  private async getDb(): Promise<SQLite.SQLiteDatabase> {
    await this.init();
    return this.db!;
  }

  async getBookmarks(): Promise<BookmarkRecord[]> {
    const db = await this.getDb();
    return db.getAllAsync<BookmarkRecord>('SELECT * FROM book_mark ORDER BY _id DESC');
  }

  async isBookmarked(bookIndex: number, chapter: number, section: number, flag: number): Promise<boolean> {
    const db = await this.getDb();
    const row = await db.getFirstAsync<{ c: number }>(
      'SELECT COUNT(*) as c FROM book_mark WHERE book_index=? AND chapter=? AND section=? AND flag=?',
      [bookIndex, chapter, section, flag]
    );
    return (row?.c ?? 0) > 0;
  }

  async addBookmark(item: Omit<BookmarkRecord, '_id'>): Promise<BookmarkRecord> {
    const db = await this.getDb();
    await db.runAsync(
      'DELETE FROM book_mark WHERE book_index=? AND chapter=? AND section=? AND flag=?',
      [item.book_index, item.chapter, item.section, item.flag]
    );
    const res = await db.runAsync(
      'INSERT INTO book_mark(book_index, chapter, section, flag, content, time, version) VALUES (?,?,?,?,?,?,?)',
      [item.book_index, item.chapter, item.section, item.flag, item.content, item.time, item.version]
    );
    return { ...item, _id: res.lastInsertRowId };
  }

  async removeBookmark(id: number): Promise<void> {
    const db = await this.getDb();
    await db.runAsync('DELETE FROM book_mark WHERE _id=?', [id]);
  }

  async removeBookmarkByRef(bookIndex: number, chapter: number, section: number, flag: number): Promise<void> {
    const db = await this.getDb();
    await db.runAsync(
      'DELETE FROM book_mark WHERE book_index=? AND chapter=? AND section=? AND flag=?',
      [bookIndex, chapter, section, flag]
    );
  }

  async getHistory(limit = 100): Promise<HistoryRecord[]> {
    const db = await this.getDb();
    return db.getAllAsync<HistoryRecord>('SELECT * FROM history ORDER BY _id DESC LIMIT ?', [limit]);
  }

  async addHistory(item: Omit<HistoryRecord, '_id'>): Promise<void> {
    const db = await this.getDb();
    // Deduplicate recent same chapter entry so history stays tidy
    await db.runAsync(
      'DELETE FROM history WHERE book_index=? AND chapter=?',
      [item.book_index, item.chapter]
    );
    await db.runAsync(
      'INSERT INTO history(book_index, chapter, section, flag, content, time, version) VALUES (?,?,?,?,?,?,?)',
      [item.book_index, item.chapter, item.section, item.flag, item.content, item.time, item.version]
    );
  }

  async clearHistory(): Promise<void> {
    const db = await this.getDb();
    await db.runAsync('DELETE FROM history');
  }

  async getChapterEmphases(bookIndex: number, chapter: number, version = 'rcuv'): Promise<EmphasisRecord[]> {
    const db = await this.getDb();
    return db.getAllAsync<EmphasisRecord>(
      'SELECT * FROM emphasis WHERE book_index=? AND chapter=? AND version=? ORDER BY section, flag, location',
      [bookIndex, chapter, version]
    );
  }

  async getAllEmphases(): Promise<EmphasisRecord[]> {
    const db = await this.getDb();
    return db.getAllAsync<EmphasisRecord>('SELECT * FROM emphasis ORDER BY _id DESC');
  }

  async replaceVerseEmphases(
    bookIndex: number,
    chapter: number,
    section: number,
    flag: number,
    version: string,
    ranges: { location: number; length: number; type: EmphasisColorType }[]
  ): Promise<void> {
    const db = await this.getDb();
    await db.withTransactionAsync(async () => {
      await db.runAsync(
        'DELETE FROM emphasis WHERE book_index=? AND chapter=? AND section=? AND flag=? AND version=?',
        [bookIndex, chapter, section, flag, version]
      );
      for (const r of ranges) {
        await db.runAsync(
          'INSERT INTO emphasis(book_index, chapter, section, flag, location, length, type, version) VALUES (?,?,?,?,?,?,?,?)',
          [bookIndex, chapter, section, flag, r.location, r.length, r.type, version]
        );
      }
    });
  }

  async getNotes(): Promise<NoteRecord[]> {
    const db = await this.getDb();
    return db.getAllAsync<NoteRecord>('SELECT * FROM note ORDER BY _id DESC');
  }

  async getVerseNotes(bookIndex: number, chapter: number, section: number, flag = 0): Promise<NoteRecord[]> {
    const db = await this.getDb();
    return db.getAllAsync<NoteRecord>(
      'SELECT * FROM note WHERE book_index=? AND chapter=? AND section=? AND flag=? ORDER BY _id DESC',
      [bookIndex, chapter, section, flag]
    );
  }

  async saveNote(item: Omit<NoteRecord, '_id'> & { _id?: number }): Promise<NoteRecord> {
    const db = await this.getDb();
    if (item._id) {
      await db.runAsync(
        'UPDATE note SET title=?, note=?, time=? WHERE _id=?',
        [item.title, item.note, item.time, item._id]
      );
      return { ...item, _id: item._id };
    }
    const res = await db.runAsync(
      'INSERT INTO note(version, book_index, chapter, section, flag, title, note, time) VALUES (?,?,?,?,?,?,?,?)',
      [item.version, item.book_index, item.chapter, item.section, item.flag, item.title, item.note, item.time]
    );
    return { ...item, _id: res.lastInsertRowId };
  }

  async deleteNote(id: number): Promise<void> {
    const db = await this.getDb();
    await db.runAsync('DELETE FROM note WHERE _id=?', [id]);
  }

  async getReadingPlanRounds(): Promise<ReadingPlanRound[]> {
    const db = await this.getDb();
    return db.getAllAsync<ReadingPlanRound>('SELECT * FROM reading_plan_round ORDER BY _id DESC');
  }

  async createReadingPlanRound(type: ReadingPlanType, ot: number, total: number): Promise<ReadingPlanRound> {
    const db = await this.getDb();
    const now = new Date().toISOString();
    const res = await db.runAsync(
      'INSERT INTO reading_plan_round(type, ot, current, total, start_time, end_time, use_time) VALUES (?,?,?,?,?,?,?)',
      [type, ot, 0, total, now, null, 0]
    );
    return {
      _id: res.lastInsertRowId,
      type,
      ot,
      current: 0,
      total,
      start_time: now,
      end_time: null,
      use_time: 0,
    };
  }

  async deleteReadingPlanRound(roundId: number): Promise<void> {
    const db = await this.getDb();
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM reading_plan_record WHERE round_id=?', [roundId]);
      await db.runAsync('DELETE FROM reading_plan_round WHERE _id=?', [roundId]);
    });
  }

  async getRoundRecords(roundId: number): Promise<ReadingPlanRecord[]> {
    const db = await this.getDb();
    return db.getAllAsync<ReadingPlanRecord>(
      'SELECT * FROM reading_plan_record WHERE round_id=? ORDER BY day ASC',
      [roundId]
    );
  }

  async togglePlanDayRecord(roundId: number, day: number): Promise<{ checked: boolean; record?: ReadingPlanRecord }> {
    const db = await this.getDb();
    const existing = await db.getFirstAsync<ReadingPlanRecord>(
      'SELECT * FROM reading_plan_record WHERE round_id=? AND day=?',
      [roundId, day]
    );
    let checked = false;
    let record: ReadingPlanRecord | undefined;
    if (existing) {
      await db.runAsync('DELETE FROM reading_plan_record WHERE _id=?', [existing._id]);
      checked = false;
    } else {
      const now = new Date().toISOString();
      const res = await db.runAsync(
        'INSERT INTO reading_plan_record(day, time, round_id) VALUES (?,?,?)',
        [day, now, roundId]
      );
      record = { _id: res.lastInsertRowId, day, time: now, round_id: roundId };
      checked = true;
    }
    const cntRow = await db.getFirstAsync<{ c: number }>(
      'SELECT COUNT(*) as c FROM reading_plan_record WHERE round_id=?',
      [roundId]
    );
    const count = cntRow?.c ?? 0;
    const round = await db.getFirstAsync<ReadingPlanRound>('SELECT * FROM reading_plan_round WHERE _id=?', [roundId]);
    const endTime = round && count >= round.total ? new Date().toISOString() : null;
    await db.runAsync('UPDATE reading_plan_round SET current=?, end_time=? WHERE _id=?', [count, endTime, roundId]);
    return { checked, record };
  }

  async exportBackup(): Promise<BackupPayload> {
    const db = await this.getDb();
    const [bookmarks, history, emphases, notes, readingPlanRounds, readingPlanRecords] = await Promise.all([
      db.getAllAsync<BookmarkRecord>('SELECT * FROM book_mark'),
      db.getAllAsync<HistoryRecord>('SELECT * FROM history'),
      db.getAllAsync<EmphasisRecord>('SELECT * FROM emphasis'),
      db.getAllAsync<NoteRecord>('SELECT * FROM note'),
      db.getAllAsync<ReadingPlanRound>('SELECT * FROM reading_plan_round'),
      db.getAllAsync<ReadingPlanRecord>('SELECT * FROM reading_plan_record'),
    ]);
    return {
      schemaVersion: 2,
      app: 'webible',
      exportedAt: new Date().toISOString(),
      bookmarks,
      history,
      emphases,
      notes,
      readingPlanRounds,
      readingPlanRecords,
    };
  }

  async importBackup(payload: BackupPayload) {
    const db = await this.getDb();
    let bCount = 0, nCount = 0, eCount = 0, hCount = 0, rCount = 0, recCount = 0;
    await db.withTransactionAsync(async () => {
      for (const b of payload.bookmarks ?? []) {
        await db.runAsync(
          'INSERT INTO book_mark(book_index, chapter, section, flag, content, time, version) VALUES (?,?,?,?,?,?,?)',
          [b.book_index, b.chapter, b.section, b.flag ?? 0, b.content, b.time, b.version ?? 'rcuv']
        );
        bCount++;
      }
      for (const n of payload.notes ?? []) {
        await db.runAsync(
          'INSERT INTO note(version, book_index, chapter, section, flag, title, note, time) VALUES (?,?,?,?,?,?,?,?)',
          [n.version ?? 'rcuv', n.book_index, n.chapter, n.section, n.flag ?? 0, n.title ?? '', n.note, n.time]
        );
        nCount++;
      }
      for (const e of payload.emphases ?? []) {
        await db.runAsync(
          'INSERT INTO emphasis(book_index, chapter, section, flag, location, length, type, version) VALUES (?,?,?,?,?,?,?,?)',
          [e.book_index, e.chapter, e.section, e.flag ?? 0, e.location, e.length, e.type, e.version ?? 'rcuv']
        );
        eCount++;
      }
      for (const h of payload.history ?? []) {
        await db.runAsync(
          'INSERT INTO history(book_index, chapter, section, flag, content, time, version) VALUES (?,?,?,?,?,?,?)',
          [h.book_index, h.chapter, h.section, h.flag ?? 0, h.content, h.time, h.version ?? 'rcuv']
        );
        hCount++;
      }
      const roundIdMap = new Map<number, number>();
      for (const r of payload.readingPlanRounds ?? []) {
        const res = await db.runAsync(
          'INSERT INTO reading_plan_round(type, ot, current, total, start_time, end_time, use_time) VALUES (?,?,?,?,?,?,?)',
          [r.type, r.ot, r.current, r.total, r.start_time, r.end_time ?? null, r.use_time ?? 0]
        );
        roundIdMap.set(r._id, res.lastInsertRowId);
        rCount++;
      }
      for (const rec of payload.readingPlanRecords ?? []) {
        const mappedId = roundIdMap.get(rec.round_id);
        if (mappedId) {
          await db.runAsync(
            'INSERT INTO reading_plan_record(day, time, round_id) VALUES (?,?,?)',
            [rec.day, rec.time, mappedId]
          );
          recCount++;
        }
      }
    });
    return { bookmarks: bCount, notes: nCount, emphases: eCount, history: hCount, rounds: rCount, records: recCount };
  }

  async replaceAllUserData(payload: BackupPayload): Promise<void> {
    const db = await this.getDb();
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM book_mark');
      await db.runAsync('DELETE FROM note');
      await db.runAsync('DELETE FROM emphasis');
      await db.runAsync('DELETE FROM history');
      await db.runAsync('DELETE FROM reading_plan_record');
      await db.runAsync('DELETE FROM reading_plan_round');

      // Insert oldest-first so ORDER BY _id DESC displays newest items first
      for (const b of [...(payload.bookmarks ?? [])].reverse()) {
        await db.runAsync(
          'INSERT INTO book_mark(book_index, chapter, section, flag, content, time, version) VALUES (?,?,?,?,?,?,?)',
          [b.book_index, b.chapter, b.section, b.flag ?? 0, b.content, b.time, b.version ?? 'rcuv']
        );
      }
      for (const n of [...(payload.notes ?? [])].reverse()) {
        await db.runAsync(
          'INSERT INTO note(version, book_index, chapter, section, flag, title, note, time) VALUES (?,?,?,?,?,?,?,?)',
          [n.version ?? 'rcuv', n.book_index, n.chapter, n.section, n.flag ?? 0, n.title ?? '', n.note, n.time]
        );
      }
      for (const e of payload.emphases ?? []) {
        await db.runAsync(
          'INSERT INTO emphasis(book_index, chapter, section, flag, location, length, type, version) VALUES (?,?,?,?,?,?,?,?)',
          [e.book_index, e.chapter, e.section, e.flag ?? 0, e.location, e.length, e.type, e.version ?? 'rcuv']
        );
      }
      for (const h of [...(payload.history ?? [])].reverse()) {
        await db.runAsync(
          'INSERT INTO history(book_index, chapter, section, flag, content, time, version) VALUES (?,?,?,?,?,?,?)',
          [h.book_index, h.chapter, h.section, h.flag ?? 0, h.content, h.time, h.version ?? 'rcuv']
        );
      }
      const roundIdMap = new Map<number, number>();
      for (const r of payload.readingPlanRounds ?? []) {
        const res = await db.runAsync(
          'INSERT INTO reading_plan_round(type, ot, current, total, start_time, end_time, use_time) VALUES (?,?,?,?,?,?,?)',
          [r.type, r.ot, r.current, r.total, r.start_time, r.end_time ?? null, r.use_time ?? 0]
        );
        roundIdMap.set(r._id, res.lastInsertRowId);
      }
      for (const rec of payload.readingPlanRecords ?? []) {
        const mappedId = roundIdMap.get(rec.round_id);
        if (mappedId) {
          await db.runAsync(
            'INSERT INTO reading_plan_record(day, time, round_id) VALUES (?,?,?)',
            [rec.day, rec.time, mappedId]
          );
        }
      }
    });
  }
}

export const bibleDbDriver: BibleDbDriver = new NativeBibleDbDriver();
export const userDbDriver: UserDbDriver = new NativeUserDbDriver();
