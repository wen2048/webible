import {
  BeadItem,
  BibleVersionId,
  BookInfo,
  BookIntroItem,
  ChapterBundle,
  FootnoteItem,
  LexiconEntry,
  OriginalWordParsing,
  OutlineItem,
  RecoveryVerse,
  RelatedVerseResult,
  SearchResultItem,
} from '../types/bible';
// Platform-resolved by Metro: driver.native.ts on iOS/Android, driver.web.ts on Web
import { bibleDbDriver, userDbDriver as rawUserDbDriver } from './driver';
import { wrapUserDbWithSync } from '../services/cloudSync';

const userDbDriver = wrapUserDbWithSync(rawUserDbDriver);

let booksCache: BookInfo[] | null = null;
let booksMapCache: Map<number, BookInfo> | null = null;

export { userDbDriver };

export async function initDatabases(): Promise<void> {
  await Promise.all([bibleDbDriver.initCore(), userDbDriver.init()]);
}

export async function getBooks(): Promise<BookInfo[]> {
  if (booksCache) return booksCache;
  const rows = await bibleDbDriver.query<BookInfo>('core', 'SELECT * FROM books ORDER BY id ASC');
  booksCache = rows;
  booksMapCache = new Map(rows.map((b) => [b.id, b]));
  return rows;
}

export async function getBookMap(): Promise<Map<number, BookInfo>> {
  if (!booksMapCache) await getBooks();
  return booksMapCache!;
}

export async function getBookById(bookIndex: number): Promise<BookInfo | undefined> {
  const m = await getBookMap();
  return m.get(bookIndex);
}

export async function getBookIntros(bookIndex: number): Promise<BookIntroItem[]> {
  return bibleDbDriver.query<BookIntroItem>(
    'core',
    'SELECT * FROM book_intro WHERE book_index = ? ORDER BY type ASC',
    [bookIndex]
  );
}

export async function getBookOutlineOverview(bookIndex: number): Promise<OutlineItem[]> {
  return bibleDbDriver.query<OutlineItem>(
    'core',
    'SELECT * FROM outline_overview WHERE book_index = ? ORDER BY id ASC',
    [bookIndex]
  );
}

export async function getChapterBundle(
  bookIndex: number,
  chapter: number,
  enabledVersions: BibleVersionId[],
  includeStrongCuv = false
): Promise<ChapterBundle> {
  const book = await getBookById(bookIndex);
  if (!book) throw new Error(`Book not found: ${bookIndex}`);

  const nonRcuvVersions = enabledVersions.filter((v) => v !== 'rcuv');

  const [intros, verses, footnotes, beads, outlines] = await Promise.all([
    chapter === 1 ? getBookIntros(bookIndex) : Promise.resolve([]),
    bibleDbDriver.query<RecoveryVerse>(
      'core',
      'SELECT * FROM recovery_verse WHERE book_index = ? AND chapter = ? ORDER BY section ASC, flag ASC',
      [bookIndex, chapter]
    ),
    bibleDbDriver.query<FootnoteItem>(
      'core',
      'SELECT * FROM footnote WHERE book_index = ? AND chapter = ? ORDER BY section ASC, flag ASC, location ASC, seq ASC',
      [bookIndex, chapter]
    ),
    bibleDbDriver.query<BeadItem>(
      'core',
      'SELECT * FROM bead WHERE book_index = ? AND chapter = ? ORDER BY section ASC, flag ASC, location ASC',
      [bookIndex, chapter]
    ),
    bibleDbDriver.query<OutlineItem>(
      'core',
      'SELECT * FROM outline WHERE book_index = ? AND chapter = ? ORDER BY id ASC',
      [bookIndex, chapter]
    ),
  ]);

  const extraTranslations: Record<string, Record<number, string>> = {};
  if (nonRcuvVersions.length > 0) {
    const placeholders = nonRcuvVersions.map(() => '?').join(',');
    const rows = await bibleDbDriver.query<{ version: string; section: number; txt: string }>(
      'core',
      `SELECT version, section, txt FROM translations WHERE book_index = ? AND chapter = ? AND version IN (${placeholders}) ORDER BY section ASC`,
      [bookIndex, chapter, ...nonRcuvVersions]
    );
    for (const r of rows) {
      if (!extraTranslations[r.version]) extraTranslations[r.version] = {};
      extraTranslations[r.version][r.section] = r.txt;
    }
  }

  const strongCuv: Record<number, string> = {};
  if (includeStrongCuv) {
    const rows = await bibleDbDriver.query<{ section: number; txt: string }>(
      'original',
      'SELECT section, txt FROM unv_strong WHERE book_index = ? AND chapter = ? ORDER BY section ASC',
      [bookIndex, chapter]
    );
    for (const r of rows) {
      strongCuv[r.section] = r.txt;
    }
  }

  return {
    book,
    chapter,
    intros,
    verses,
    footnotes,
    beads,
    outlines,
    extraTranslations,
    strongCuv,
  };
}

export async function getPassageVerses(
  bookStart: number,
  chapStart: number,
  secStart: number,
  bookEnd: number,
  chapEnd: number,
  secEnd: number
): Promise<RecoveryVerse[]> {
  // Composite ordering key: book*1000000 + chap*1000 + section
  const startKey = bookStart * 1_000_000 + chapStart * 1_000 + secStart;
  const endKey = bookEnd * 1_000_000 + chapEnd * 1_000 + secEnd;
  return bibleDbDriver.query<RecoveryVerse>(
    'core',
    `SELECT * FROM recovery_verse
     WHERE (book_index * 1000000 + chapter * 1000 + section) BETWEEN ? AND ?
     ORDER BY book_index ASC, chapter ASC, section ASC, flag ASC`,
    [startKey, endKey]
  );
}

export async function searchBible(
  keyword: string,
  scope: 'all' | 'scripture' | 'footnote',
  version: BibleVersionId,
  bookIndex?: number | null,
  limit = 120
): Promise<SearchResultItem[]> {
  const q = keyword.trim();
  if (!q) return [];
  const like = `%${q}%`;
  const results: SearchResultItem[] = [];

  if (scope === 'all' || scope === 'scripture') {
    if (version === 'rcuv') {
      const sql = bookIndex
        ? 'SELECT book_index, chapter, section, flag, content FROM recovery_verse WHERE book_index = ? AND content LIKE ? ORDER BY book_index, chapter, section, flag LIMIT ?'
        : 'SELECT book_index, chapter, section, flag, content FROM recovery_verse WHERE content LIKE ? ORDER BY book_index, chapter, section, flag LIMIT ?';
      const params = bookIndex ? [bookIndex, like, limit] : [like, limit];
      const rows = await bibleDbDriver.query<RecoveryVerse>('core', sql, params);
      for (const r of rows) {
        results.push({
          source: 'scripture',
          version: 'rcuv',
          book_index: r.book_index,
          chapter: r.chapter,
          section: r.section,
          flag: r.flag,
          snippet: r.content,
        });
      }
    } else {
      const sql = bookIndex
        ? 'SELECT book_index, chapter, section, txt FROM translations WHERE version = ? AND book_index = ? AND txt LIKE ? ORDER BY book_index, chapter, section LIMIT ?'
        : 'SELECT book_index, chapter, section, txt FROM translations WHERE version = ? AND txt LIKE ? ORDER BY book_index, chapter, section LIMIT ?';
      const params = bookIndex ? [version, bookIndex, like, limit] : [version, like, limit];
      const rows = await bibleDbDriver.query<{ book_index: number; chapter: number; section: number; txt: string }>(
        'core',
        sql,
        params
      );
      for (const r of rows) {
        results.push({
          source: 'scripture',
          version,
          book_index: r.book_index,
          chapter: r.chapter,
          section: r.section,
          flag: 0,
          snippet: r.txt,
        });
      }
    }
  }

  if ((scope === 'all' || scope === 'footnote') && version === 'rcuv') {
    const remaining = Math.max(40, limit - results.length);
    const sql = bookIndex
      ? 'SELECT book_index, chapter, section, flag, note FROM footnote WHERE book_index = ? AND note IS NOT NULL AND note LIKE ? ORDER BY book_index, chapter, section, seq LIMIT ?'
      : 'SELECT book_index, chapter, section, flag, note FROM footnote WHERE note IS NOT NULL AND note LIKE ? ORDER BY book_index, chapter, section, seq LIMIT ?';
    const params = bookIndex ? [bookIndex, like, remaining] : [like, remaining];
    const rows = await bibleDbDriver.query<{
      book_index: number;
      chapter: number;
      section: number;
      flag: number;
      note: string;
    }>('core', sql, params);
    for (const r of rows) {
      results.push({
        source: 'footnote',
        version: 'rcuv',
        book_index: r.book_index,
        chapter: r.chapter,
        section: r.section,
        flag: r.flag,
        snippet: r.note,
      });
    }
  }

  return results;
}

// Original Hebrew / Greek Study queries (lazily opens bible_original.db on native)
export async function getOriginalParsing(
  bookIndex: number,
  chapter: number,
  section: number
): Promise<{ strongCuv: string; words: OriginalWordParsing[] }> {
  await bibleDbDriver.initOriginal();
  const [unvRows, words] = await Promise.all([
    bibleDbDriver.query<{ txt: string }>(
      'original',
      'SELECT txt FROM unv_strong WHERE book_index = ? AND chapter = ? AND section = ?',
      [bookIndex, chapter, section]
    ),
    bibleDbDriver.query<OriginalWordParsing>(
      'original',
      'SELECT * FROM parsing WHERE book_index = ? AND chapter = ? AND section = ? ORDER BY wid ASC',
      [bookIndex, chapter, section]
    ),
  ]);
  return {
    strongCuv: unvRows[0]?.txt ?? '',
    words,
  };
}

export async function getLexiconEntry(testament: 0 | 1, sn: string): Promise<LexiconEntry | null> {
  await bibleDbDriver.initOriginal();
  const cleaned = sn.trim().replace(/^0+/, '') || '0';
  const rows = await bibleDbDriver.query<LexiconEntry>(
    'original',
    'SELECT * FROM lexicon WHERE testament = ? AND sn = ?',
    [testament, cleaned]
  );
  return rows[0] ?? null;
}

export async function getRelatedVersesByStrong(
  testament: 0 | 1,
  sn: string,
  limit = 100
): Promise<RelatedVerseResult[]> {
  await bibleDbDriver.initOriginal();
  const cleaned = sn.trim().replace(/^0+/, '') || '0';
  const rows = await bibleDbDriver.query<{
    book_index: number;
    chapter: number;
    section: number;
    word: string;
  }>(
    'original',
    'SELECT DISTINCT book_index, chapter, section, word FROM parsing WHERE testament = ? AND sn = ? ORDER BY book_index, chapter, section LIMIT ?',
    [testament, cleaned, limit]
  );
  if (rows.length === 0) return [];

  // Hydrate Chinese verse snippets from core DB in one batch
  const out: RelatedVerseResult[] = [];
  for (const r of rows) {
    const vRows = await bibleDbDriver.query<{ content: string }>(
      'core',
      'SELECT content FROM recovery_verse WHERE book_index = ? AND chapter = ? AND section = ? ORDER BY flag ASC',
      [r.book_index, r.chapter, r.section]
    );
    out.push({
      book_index: r.book_index,
      chapter: r.chapter,
      section: r.section,
      word: r.word,
      txt: vRows.map((v) => v.content).join(''),
    });
  }
  return out;
}

export async function searchOriginalLexicon(
  keyword: string,
  testament?: 0 | 1,
  limit = 80
): Promise<LexiconEntry[]> {
  await bibleDbDriver.initOriginal();
  const q = keyword.trim();
  if (!q) return [];

  // Direct Strong's number lookup e.g. H430, G26, 430
  const snMatch = q.match(/^([HhGg])?0*(\d+)$/);
  if (snMatch) {
    const prefix = snMatch[1]?.toUpperCase();
    const num = snMatch[2];
    if (prefix === 'H') {
      return bibleDbDriver.query<LexiconEntry>('original', 'SELECT * FROM lexicon WHERE testament = 0 AND sn = ?', [num]);
    }
    if (prefix === 'G') {
      return bibleDbDriver.query<LexiconEntry>('original', 'SELECT * FROM lexicon WHERE testament = 1 AND sn = ?', [num]);
    }
    if (testament !== undefined) {
      return bibleDbDriver.query<LexiconEntry>('original', 'SELECT * FROM lexicon WHERE testament = ? AND sn = ?', [
        testament,
        num,
      ]);
    }
    return bibleDbDriver.query<LexiconEntry>('original', 'SELECT * FROM lexicon WHERE sn = ? ORDER BY testament ASC', [num]);
  }

  const like = `%${q}%`;
  if (testament !== undefined) {
    return bibleDbDriver.query<LexiconEntry>(
      'original',
      'SELECT * FROM lexicon WHERE testament = ? AND (txt LIKE ? OR orig LIKE ?) LIMIT ?',
      [testament, like, like, limit]
    );
  }
  return bibleDbDriver.query<LexiconEntry>(
    'original',
    'SELECT * FROM lexicon WHERE txt LIKE ? OR orig LIKE ? ORDER BY testament ASC, CAST(sn AS INTEGER) ASC LIMIT ?',
    [like, like, limit]
  );
}
