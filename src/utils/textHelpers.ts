import {
  BeadItem,
  BookInfo,
  EmphasisColorType,
  EmphasisRecord,
  FootnoteItem,
  ReadingPlanRecord,
  ReadingPlanRound,
} from '../types/bible';

// ============================================================
// 1. Recovery Version inline verse segmenter
// Merges footnotes (1-based location), beads (1-based location),
// and character-level 6-color emphases cleanly.
// ============================================================
export type VerseSegment =
  | { kind: 'text'; text: string; startIndex: number; emphasis?: EmphasisColorType }
  | { kind: 'footnote'; footnote: FootnoteItem; resolvedNote: string }
  | { kind: 'bead'; bead: BeadItem };

export function buildVerseSegments(
  content: string,
  footnotes: FootnoteItem[],
  beads: BeadItem[],
  emphases: EmphasisRecord[],
  showFootnotes: boolean,
  showBeads: boolean
): VerseSegment[] {
  const len = content.length;
  // Map seq -> non-null note text within this verse (handles null cross-ref footnotes)
  const seqToNote = new Map<number, string>();
  for (const fn of footnotes) {
    if (fn.note) seqToNote.set(fn.seq, fn.note);
  }

  // Per-character emphasis color array
  const charColor: (EmphasisColorType | undefined)[] = new Array(len).fill(undefined);
  for (const emp of emphases) {
    const start = Math.max(0, emp.location);
    const end = Math.min(len, emp.location + emp.length);
    for (let i = start; i < end; i++) {
      charColor[i] = emp.type;
    }
  }

  // Markers anchored BEFORE 0-based index (location in CG.db is 1-based char index)
  const markersBefore = new Map<number, VerseSegment[]>();
  const addMarker = (idx: number, seg: VerseSegment) => {
    const clamped = Math.max(0, Math.min(len, idx));
    const arr = markersBefore.get(clamped) ?? [];
    arr.push(seg);
    markersBefore.set(clamped, arr);
  };

  if (showFootnotes) {
    for (const fn of footnotes) {
      addMarker(fn.location - 1, {
        kind: 'footnote',
        footnote: fn,
        resolvedNote: fn.note ?? seqToNote.get(fn.seq) ?? '',
      });
    }
  }
  if (showBeads) {
    for (const b of beads) {
      addMarker(b.location - 1, { kind: 'bead', bead: b });
    }
  }

  const segments: VerseSegment[] = [];
  let buf = '';
  let bufStart = 0;
  let bufColor: EmphasisColorType | undefined = undefined;

  const flush = () => {
    if (buf.length > 0) {
      segments.push({ kind: 'text', text: buf, startIndex: bufStart, emphasis: bufColor });
      buf = '';
    }
  };

  for (let i = 0; i < len; i++) {
    const markers = markersBefore.get(i);
    if (markers && markers.length > 0) {
      flush();
      segments.push(...markers);
    }
    const c = charColor[i];
    if (buf.length === 0) {
      buf = content[i];
      bufStart = i;
      bufColor = c;
    } else if (c === bufColor) {
      buf += content[i];
    } else {
      flush();
      buf = content[i];
      bufStart = i;
      bufColor = c;
    }
  }
  flush();

  const trailing = markersBefore.get(len);
  if (trailing && trailing.length > 0) {
    segments.push(...trailing);
  }
  return segments;
}

// ============================================================
// 2. Strong's Number parser for FHL UNV (`<WH0430>`, `<WG2424>`)
// ============================================================
export interface StrongToken {
  text: string;
  strongs: { raw: string; sn: string; testament: 0 | 1; isTense: boolean }[];
}

export function parseStrongVerse(rawTxt: string): StrongToken[] {
  const tokens: StrongToken[] = [];
  // Remove curly brace markers around untranslated grammatical particles
  const cleaned = rawTxt.replace(/[{}]/g, '');
  const regex = /([^<]+)|<([A-Z]+)(\d+)>/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(cleaned)) !== null) {
    if (match[1]) {
      tokens.push({ text: match[1], strongs: [] });
    } else if (match[2] && match[3]) {
      const prefix = match[2];
      const num = match[3].replace(/^0+/, '') || '0';
      const testament: 0 | 1 = prefix.includes('G') ? 1 : 0;
      const isTense = prefix.startsWith('WT');
      // Attach Strong's tag to preceding text token
      if (tokens.length > 0) {
        tokens[tokens.length - 1].strongs.push({
          raw: `${testament === 0 ? 'H' : 'G'}${num}`,
          sn: num,
          testament,
          isTense,
        });
      }
    }
  }
  return tokens;
}

// ============================================================
// 3. Inline FHL Hebrew/Greek font run parser (`12...21`)
// ============================================================
export interface InlineFontRun {
  text: string;
  font: 'default' | 'hebrew' | 'greek';
}

export function parseFhlInlineText(raw: string | null | undefined, testament: 0 | 1): InlineFontRun[] {
  if (!raw) return [];
  // Clean legacy <img ...> tags from FHL Greek remarks
  const cleaned = raw
    .replace(/<!<img[^>]*>&nbsp;\s*!>/g, '')
    .replace(/<img[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ');

  const runs: InlineFontRun[] = [];
  const regex = /12(.*?)21/g;
  let lastIdx = 0;
  let m: RegExpExecArray | null;

  while ((m = regex.exec(cleaned)) !== null) {
    if (m.index > lastIdx) {
      runs.push({ text: cleaned.slice(lastIdx, m.index), font: 'default' });
    }
    runs.push({ text: m[1], font: testament === 0 ? 'hebrew' : 'greek' });
    lastIdx = regex.lastIndex;
  }
  if (lastIdx < cleaned.length) {
    runs.push({ text: cleaned.slice(lastIdx), font: 'default' });
  }
  return runs;
}

// ============================================================
// 4. Pinyin annotator (uses extracted assets/data/pinyin.json)
// ============================================================
export interface PinyinCharPair {
  char: string;
  pinyin: string;
}

export interface PinyinDict {
  chars: Record<string, string>;
  phrases: Record<string, string>;
}

export function annotatePinyin(text: string, dict: PinyinDict): PinyinCharPair[] {
  const result: PinyinCharPair[] = [];
  let i = 0;
  while (i < text.length) {
    let matched = false;
    // Try longest phrase match up to 4 chars
    for (let len = 4; len >= 2; len--) {
      if (i + len <= text.length) {
        const sub = text.slice(i, i + len);
        const pyStr = dict.phrases[sub];
        if (pyStr) {
          const parts = pyStr.split(/\s+/);
          if (parts.length === len) {
            for (let k = 0; k < len; k++) {
              result.push({ char: sub[k], pinyin: parts[k] });
            }
            i += len;
            matched = true;
            break;
          }
        }
      }
    }
    if (!matched) {
      const ch = text[i];
      result.push({ char: ch, pinyin: dict.chars[ch] ?? '' });
      i += 1;
    }
  }
  return result;
}

// ============================================================
// 5. Reading plan check-in colors & scoring (exact WeBible rules)
// Green: 04:00 - 07:59 (early morning manna)
// Yellow: 08:00 - 17:59 (daytime)
// Red: 18:00 - 03:59 (evening / late night)
// ============================================================
export type CheckInColor = 'green' | 'yellow' | 'red';

export function getCheckInColor(isoTime: string): CheckInColor {
  const d = new Date(isoTime);
  const hour = d.getHours();
  if (hour >= 4 && hour < 8) return 'green';
  if (hour >= 8 && hour < 18) return 'yellow';
  return 'red';
}

export const CHECK_IN_HEX: Record<CheckInColor, string> = {
  green: '#4CAF50',
  yellow: '#F5A623',
  red: '#E05246',
};

export interface ReadingPlanScoreSummary {
  totalElapsedDays: number;
  expectedPerDay: number;
  onTimeDays: number;
  offPaceDays: number;
  missedDays: number;
  greenCount: number;
  yellowCount: number;
  redCount: number;
  score: number;
}

export function computeReadingPlanScore(
  round: ReadingPlanRound,
  records: ReadingPlanRecord[],
  now = new Date()
): ReadingPlanScoreSummary {
  const start = new Date(round.start_time);
  const end = round.end_time ? new Date(round.end_time) : now;
  const msPerDay = 24 * 60 * 60 * 1000;
  const startDay = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime();
  const endDay = new Date(end.getFullYear(), end.getMonth(), end.getDate()).getTime();
  const totalElapsedDays = Math.max(1, Math.floor((endDay - startDay) / msPerDay) + 1);

  // Group records by calendar date
  const byDate = new Map<string, ReadingPlanRecord[]>();
  let greenCount = 0;
  let yellowCount = 0;
  let redCount = 0;
  for (const r of records) {
    const dt = new Date(r.time);
    const key = `${dt.getFullYear()}-${dt.getMonth() + 1}-${dt.getDate()}`;
    const arr = byDate.get(key) ?? [];
    arr.push(r);
    byDate.set(key, arr);
    const c = getCheckInColor(r.time);
    if (c === 'green') greenCount++;
    else if (c === 'yellow') yellowCount++;
    else redCount++;
  }

  let onTimeDays = 0;
  let offPaceDays = 0;
  for (const arr of byDate.values()) {
    if (arr.length === 1) onTimeDays++;
    else offPaceDays++;
  }
  const activeCalendarDays = byDate.size;
  const missedDays = Math.max(0, totalElapsedDays - activeCalendarDays);

  // Score out of 100: rewards steady daily reading and early morning habits
  const completionRatio = Math.min(1, records.length / Math.max(1, Math.min(totalElapsedDays, round.total)));
  const morningRatio = records.length > 0 ? (greenCount * 1.0 + yellowCount * 0.75 + redCount * 0.5) / records.length : 0;
  const consistencyRatio = totalElapsedDays > 0 ? onTimeDays / totalElapsedDays : 0;
  const rawScore = completionRatio * 55 + morningRatio * 25 + consistencyRatio * 20;
  const score = Math.round(Math.min(100, Math.max(0, rawScore)) * 10) / 10;

  return {
    totalElapsedDays,
    expectedPerDay: 1,
    onTimeDays,
    offPaceDays,
    missedDays,
    greenCount,
    yellowCount,
    redCount,
    score,
  };
}

// ============================================================
// 6. Chinese Bible Reference Parser (for footnote/bead jumps)
// Parses references like "约一1，2", "启二二1", "赛四二5", "创1:1"
// ============================================================
const ZH_NUM_MAP: Record<string, number> = {
  零: 0, 〇: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 百: 100,
};

export function parseChineseNumeral(str: string): number | null {
  if (/^\d+$/.test(str)) return parseInt(str, 10);
  if (!str) return null;
  // Recovery version writes chapter 22 as "二二", 119 as "一一九", 10 as "十", 12 as "十二"
  if (!str.includes('十') && !str.includes('百')) {
    let digits = '';
    for (const ch of str) {
      if (ZH_NUM_MAP[ch] === undefined) return null;
      digits += String(ZH_NUM_MAP[ch]);
    }
    return parseInt(digits, 10);
  }
  let total = 0;
  let cur = 0;
  for (const ch of str) {
    const v = ZH_NUM_MAP[ch];
    if (v === undefined) return null;
    if (v === 100) {
      total += (cur === 0 ? 1 : cur) * 100;
      cur = 0;
    } else if (v === 10) {
      total += (cur === 0 ? 1 : cur) * 10;
      cur = 0;
    } else {
      cur = v;
    }
  }
  return total + cur;
}

export interface ParsedScriptureRef {
  label: string;
  bookIndex: number;
  chapter: number;
  section: number;
}

export function extractScriptureRefs(text: string, books: BookInfo[]): ParsedScriptureRef[] {
  if (!text || books.length === 0) return [];
  // Sort abbreviations longest-first so "撒上"/"约壹"/"林前" match before "约"/"撒"
  const sorted = [...books].sort((a, b) => b.abbr_zh.length - a.abbr_zh.length);
  const abbrPattern = sorted.map((b) => b.abbr_zh.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const abbrMap = new Map(books.map((b) => [b.abbr_zh, b]));

  const regex = new RegExp(`(${abbrPattern})\\s*([一二三四五六七八九十百零〇]+|\\d+)[:：]?(\\d+)`, 'g');
  const refs: ParsedScriptureRef[] = [];
  const seen = new Set<string>();
  let m: RegExpExecArray | null;

  while ((m = regex.exec(text)) !== null) {
    const book = abbrMap.get(m[1]);
    const chap = parseChineseNumeral(m[2]);
    const sec = parseInt(m[3], 10);
    if (book && chap && chap >= 1 && chap <= book.chapter_count && sec >= 1) {
      const key = `${book.id}:${chap}:${sec}`;
      if (!seen.has(key)) {
        seen.add(key);
        refs.push({
          label: `${book.abbr_zh} ${chap}:${sec}`,
          bookIndex: book.id,
          chapter: chap,
          section: sec,
        });
      }
    }
  }
  return refs;
}

export function formatFootnoteText(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw.replace(/\u02cd+/g, '\n\n').trim();
}

const SUP_DIGITS: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
  '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
};

const SUP_LETTERS: Record<string, string> = {
  a: 'ᵃ', b: 'ᵇ', c: 'ᶜ', d: 'ᵈ', e: 'ᵉ', f: 'ᶠ', g: 'ᵍ', h: 'ʰ', i: 'ⁱ',
  j: 'ʲ', k: 'ᵏ', l: 'ˡ', m: 'ᵐ', n: 'ⁿ', o: 'ᵒ', p: 'ᵖ', q: 'ᵠ', r: 'ʳ',
  s: 'ˢ', t: 'ᵗ', u: 'ᵘ', v: 'ᵛ', w: 'ʷ', x: 'ˣ', y: 'ʸ', z: 'ᶻ',
};

export function toSuperscriptNumber(num: number): string {
  return String(num)
    .split('')
    .map((ch) => SUP_DIGITS[ch] ?? ch)
    .join('');
}

export function toSuperscriptLetters(str: string): string {
  return str
    .toLowerCase()
    .split('')
    .map((ch) => SUP_LETTERS[ch] ?? ch)
    .join('');
}

export function formatRelativeTime(isoTime: string): string {
  const dt = new Date(isoTime);
  const diffSec = Math.floor((Date.now() - dt.getTime()) / 1000);
  if (Number.isNaN(diffSec) || diffSec < 0) return isoTime.slice(0, 10);
  if (diffSec < 60) return '刚刚';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}分钟前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}小时前`;
  if (diffSec < 86400 * 30) return `${Math.floor(diffSec / 86400)}天前`;
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function collapseEmphasisColorsToRanges(
  colors: (EmphasisColorType | null)[]
): { location: number; length: number; type: EmphasisColorType }[] {
  const ranges: { location: number; length: number; type: EmphasisColorType }[] = [];
  let start = -1;
  let cur: EmphasisColorType | null = null;
  for (let i = 0; i <= colors.length; i++) {
    const c = i < colors.length ? colors[i] : null;
    if (c !== cur) {
      if (cur !== null && start >= 0) {
        ranges.push({ location: start, length: i - start, type: cur });
      }
      if (c !== null) {
        start = i;
        cur = c;
      } else {
        start = -1;
        cur = null;
      }
    }
  }
  return ranges;
}
