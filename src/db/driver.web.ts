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

const BRIDGE_URL = 'http://127.0.0.1:18765/query';
const STORAGE_KEY = 'webible_user_data_v2';

interface WebUserStore {
  nextId: number;
  bookmarks: BookmarkRecord[];
  history: HistoryRecord[];
  emphases: EmphasisRecord[];
  notes: NoteRecord[];
  rounds: ReadingPlanRound[];
  records: ReadingPlanRecord[];
}

function emptyStore(): WebUserStore {
  return {
    nextId: 1,
    bookmarks: [],
    history: [],
    emphases: [],
    notes: [],
    rounds: [],
    records: [],
  };
}

function readStore(): WebUserStore {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    if (!raw) return emptyStore();
    return { ...emptyStore(), ...JSON.parse(raw) };
  } catch {
    return emptyStore();
  }
}

function writeStore(store: WebUserStore): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    }
  } catch {
    // ignore storage quota errors
  }
}

class WebBibleDbDriver implements BibleDbDriver {
  async initCore(): Promise<void> {}
  async initOriginal(): Promise<void> {}

  async query<T = Record<string, unknown>>(
    db: BibleDbName,
    sql: string,
    params: (string | number | null)[] = []
  ): Promise<T[]> {
    const res = await fetch(BRIDGE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ db, sql, params }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`SQLite web bridge error (${res.status}): ${errText}`);
    }
    const data = (await res.json()) as { rows: T[] };
    return data.rows;
  }
}

class WebUserDbDriver implements UserDbDriver {
  async init(): Promise<void> {}

  async getBookmarks(): Promise<BookmarkRecord[]> {
    return [...readStore().bookmarks].sort((a, b) => b._id - a._id);
  }

  async isBookmarked(bookIndex: number, chapter: number, section: number, flag: number): Promise<boolean> {
    return readStore().bookmarks.some(
      (b) => b.book_index === bookIndex && b.chapter === chapter && b.section === section && b.flag === flag
    );
  }

  async addBookmark(item: Omit<BookmarkRecord, '_id'>): Promise<BookmarkRecord> {
    const s = readStore();
    s.bookmarks = s.bookmarks.filter(
      (b) => !(b.book_index === item.book_index && b.chapter === item.chapter && b.section === item.section && b.flag === item.flag)
    );
    const created: BookmarkRecord = { ...item, _id: s.nextId++ };
    s.bookmarks.unshift(created);
    writeStore(s);
    return created;
  }

  async removeBookmark(id: number): Promise<void> {
    const s = readStore();
    s.bookmarks = s.bookmarks.filter((b) => b._id !== id);
    writeStore(s);
  }

  async removeBookmarkByRef(bookIndex: number, chapter: number, section: number, flag: number): Promise<void> {
    const s = readStore();
    s.bookmarks = s.bookmarks.filter(
      (b) => !(b.book_index === bookIndex && b.chapter === chapter && b.section === section && b.flag === flag)
    );
    writeStore(s);
  }

  async getHistory(limit = 100): Promise<HistoryRecord[]> {
    return [...readStore().history].sort((a, b) => b._id - a._id).slice(0, limit);
  }

  async addHistory(item: Omit<HistoryRecord, '_id'>): Promise<void> {
    const s = readStore();
    s.history = s.history.filter((h) => !(h.book_index === item.book_index && h.chapter === item.chapter));
    s.history.unshift({ ...item, _id: s.nextId++ });
    if (s.history.length > 200) s.history = s.history.slice(0, 200);
    writeStore(s);
  }

  async clearHistory(): Promise<void> {
    const s = readStore();
    s.history = [];
    writeStore(s);
  }

  async getChapterEmphases(bookIndex: number, chapter: number, version = 'rcuv'): Promise<EmphasisRecord[]> {
    return readStore()
      .emphases.filter((e) => e.book_index === bookIndex && e.chapter === chapter && e.version === version)
      .sort((a, b) => a.section - b.section || a.flag - b.flag || a.location - b.location);
  }

  async getAllEmphases(): Promise<EmphasisRecord[]> {
    return [...readStore().emphases].sort((a, b) => b._id - a._id);
  }

  async replaceVerseEmphases(
    bookIndex: number,
    chapter: number,
    section: number,
    flag: number,
    version: string,
    ranges: { location: number; length: number; type: EmphasisColorType }[]
  ): Promise<void> {
    const s = readStore();
    s.emphases = s.emphases.filter(
      (e) =>
        !(e.book_index === bookIndex && e.chapter === chapter && e.section === section && e.flag === flag && e.version === version)
    );
    for (const r of ranges) {
      s.emphases.push({
        _id: s.nextId++,
        book_index: bookIndex,
        chapter,
        section,
        flag,
        location: r.location,
        length: r.length,
        type: r.type,
        version,
      });
    }
    writeStore(s);
  }

  async getNotes(): Promise<NoteRecord[]> {
    return [...readStore().notes].sort((a, b) => b._id - a._id);
  }

  async getVerseNotes(bookIndex: number, chapter: number, section: number, flag = 0): Promise<NoteRecord[]> {
    return readStore()
      .notes.filter((n) => n.book_index === bookIndex && n.chapter === chapter && n.section === section && n.flag === flag)
      .sort((a, b) => b._id - a._id);
  }

  async saveNote(item: Omit<NoteRecord, '_id'> & { _id?: number }): Promise<NoteRecord> {
    const s = readStore();
    if (item._id) {
      const idx = s.notes.findIndex((n) => n._id === item._id);
      if (idx >= 0) {
        s.notes[idx] = { ...s.notes[idx], title: item.title, note: item.note, time: item.time };
        writeStore(s);
        return s.notes[idx];
      }
    }
    const created: NoteRecord = { ...item, _id: s.nextId++ };
    s.notes.unshift(created);
    writeStore(s);
    return created;
  }

  async deleteNote(id: number): Promise<void> {
    const s = readStore();
    s.notes = s.notes.filter((n) => n._id !== id);
    writeStore(s);
  }

  async getReadingPlanRounds(): Promise<ReadingPlanRound[]> {
    return [...readStore().rounds].sort((a, b) => b._id - a._id);
  }

  async createReadingPlanRound(type: ReadingPlanType, ot: number, total: number): Promise<ReadingPlanRound> {
    const s = readStore();
    const created: ReadingPlanRound = {
      _id: s.nextId++,
      type,
      ot,
      current: 0,
      total,
      start_time: new Date().toISOString(),
      end_time: null,
      use_time: 0,
    };
    s.rounds.unshift(created);
    writeStore(s);
    return created;
  }

  async deleteReadingPlanRound(roundId: number): Promise<void> {
    const s = readStore();
    s.rounds = s.rounds.filter((r) => r._id !== roundId);
    s.records = s.records.filter((rec) => rec.round_id !== roundId);
    writeStore(s);
  }

  async getRoundRecords(roundId: number): Promise<ReadingPlanRecord[]> {
    return readStore()
      .records.filter((r) => r.round_id === roundId)
      .sort((a, b) => a.day - b.day);
  }

  async togglePlanDayRecord(roundId: number, day: number): Promise<{ checked: boolean; record?: ReadingPlanRecord }> {
    const s = readStore();
    const existingIdx = s.records.findIndex((r) => r.round_id === roundId && r.day === day);
    let checked = false;
    let record: ReadingPlanRecord | undefined;
    if (existingIdx >= 0) {
      s.records.splice(existingIdx, 1);
      checked = false;
    } else {
      record = { _id: s.nextId++, day, time: new Date().toISOString(), round_id: roundId };
      s.records.push(record);
      checked = true;
    }
    const count = s.records.filter((r) => r.round_id === roundId).length;
    const round = s.rounds.find((r) => r._id === roundId);
    if (round) {
      round.current = count;
      round.end_time = count >= round.total ? new Date().toISOString() : null;
    }
    writeStore(s);
    return { checked, record };
  }

  async exportBackup(): Promise<BackupPayload> {
    const s = readStore();
    return {
      schemaVersion: 2,
      app: 'webible',
      exportedAt: new Date().toISOString(),
      bookmarks: s.bookmarks,
      history: s.history,
      emphases: s.emphases,
      notes: s.notes,
      readingPlanRounds: s.rounds,
      readingPlanRecords: s.records,
    };
  }

  async importBackup(payload: BackupPayload) {
    const s = readStore();
    const roundIdMap = new Map<number, number>();
    for (const b of payload.bookmarks ?? []) s.bookmarks.push({ ...b, _id: s.nextId++ });
    for (const n of payload.notes ?? []) s.notes.push({ ...n, _id: s.nextId++ });
    for (const e of payload.emphases ?? []) s.emphases.push({ ...e, _id: s.nextId++ });
    for (const h of payload.history ?? []) s.history.push({ ...h, _id: s.nextId++ });
    for (const r of payload.readingPlanRounds ?? []) {
      const nid = s.nextId++;
      roundIdMap.set(r._id, nid);
      s.rounds.push({ ...r, _id: nid });
    }
    let recCount = 0;
    for (const rec of payload.readingPlanRecords ?? []) {
      const mapped = roundIdMap.get(rec.round_id);
      if (mapped) {
        s.records.push({ ...rec, _id: s.nextId++, round_id: mapped });
        recCount++;
      }
    }
    writeStore(s);
    return {
      bookmarks: payload.bookmarks?.length ?? 0,
      notes: payload.notes?.length ?? 0,
      emphases: payload.emphases?.length ?? 0,
      history: payload.history?.length ?? 0,
      rounds: payload.readingPlanRounds?.length ?? 0,
      records: recCount,
    };
  }

  async replaceAllUserData(payload: BackupPayload): Promise<void> {
    const s = emptyStore();
    for (const b of [...(payload.bookmarks ?? [])].reverse()) s.bookmarks.unshift({ ...b, _id: s.nextId++ });
    for (const n of [...(payload.notes ?? [])].reverse()) s.notes.unshift({ ...n, _id: s.nextId++ });
    for (const e of payload.emphases ?? []) s.emphases.push({ ...e, _id: s.nextId++ });
    for (const h of [...(payload.history ?? [])].reverse()) s.history.unshift({ ...h, _id: s.nextId++ });
    const roundIdMap = new Map<number, number>();
    for (const r of payload.readingPlanRounds ?? []) {
      const nid = s.nextId++;
      roundIdMap.set(r._id, nid);
      s.rounds.push({ ...r, _id: nid });
    }
    for (const rec of payload.readingPlanRecords ?? []) {
      const mapped = roundIdMap.get(rec.round_id);
      if (mapped) {
        s.records.push({ ...rec, _id: s.nextId++, round_id: mapped });
      }
    }
    writeStore(s);
  }
}

export const bibleDbDriver: BibleDbDriver = new WebBibleDbDriver();
export const userDbDriver: UserDbDriver = new WebUserDbDriver();
