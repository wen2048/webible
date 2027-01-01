import { BackupPayload, NoteRecord, ReadingPlanRound } from '../types/bible';

export function roundNaturalKey(r: Pick<ReadingPlanRound, 'type' | 'ot' | 'start_time'>): string {
  return `${Number(r.type) || 0}|${Number(r.ot) || 0}|${String(r.start_time || '')}`;
}

export function verseNaturalKey(x: {
  book_index: number;
  chapter: number;
  section: number;
  flag?: number;
}): string {
  return `${Number(x.book_index) || 1}|${Number(x.chapter) || 1}|${Number(x.section) || 1}|${Number(x.flag) || 0}`;
}

export function emphasisVerseKey(x: {
  book_index: number;
  chapter: number;
  section: number;
  flag?: number;
  version?: string;
}): string {
  return `${verseNaturalKey(x)}|${String(x.version || 'rcuv')}`;
}

export function noteContentNaturalKey(
  n: Pick<NoteRecord, 'book_index' | 'chapter' | 'section' | 'flag' | 'title' | 'note'>
): string {
  return `${verseNaturalKey(n)}|${String(n.title || '')}|${String(n.note || '')}`;
}

export function computeUserDataFingerprint(
  data: Pick<
    BackupPayload,
    'bookmarks' | 'notes' | 'emphases' | 'history' | 'readingPlanRounds' | 'readingPlanRecords'
  >
): string {
  const roundMap = new Map<number, string>();
  const rounds = (data.readingPlanRounds ?? [])
    .map((r) => {
      const rk = roundNaturalKey(r);
      roundMap.set(r._id, rk);
      return `${rk}|${r.current}|${r.total}|${r.end_time || ''}`;
    })
    .sort();

  const records = (data.readingPlanRecords ?? [])
    .map((rec) => `${roundMap.get(rec.round_id) || rec.round_id}|${rec.day}|${rec.time}`)
    .sort();

  const bookmarks = (data.bookmarks ?? [])
    .map((b) => `${verseNaturalKey(b)}|${b.time}`)
    .sort();

  const notes = (data.notes ?? [])
    .map((n) => `${noteContentNaturalKey(n)}|${n.time}`)
    .sort();

  const emphases = (data.emphases ?? [])
    .map((e) => `${emphasisVerseKey(e)}|${e.location}|${e.length}|${e.type}`)
    .sort();

  const history = (data.history ?? [])
    .map((h) => `${h.book_index}|${h.chapter}|${h.time}`)
    .sort();

  return JSON.stringify({ rounds, records, bookmarks, notes, emphases, history });
}
