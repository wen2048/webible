import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  annotatePinyin,
  buildVerseSegments,
  collapseEmphasisColorsToRanges,
  computeReadingPlanScore,
  extractScriptureRefs,
  formatFootnoteText,
  getCheckInColor,
  parseChineseNumeral,
  parseFhlInlineText,
  parseStrongVerse,
  PinyinDict,
  toSuperscriptLetters,
  toSuperscriptNumber,
} from '../src/utils/textHelpers';
import { BookInfo, EmphasisRecord, FootnoteItem, ReadingPlanRecord, ReadingPlanRound } from '../src/types/bible';
import { compareSemver, isUpdateAvailable } from '../src/utils/versionUtils';
import { computeUserDataFingerprint, roundNaturalKey, verseNaturalKey } from '../src/utils/syncHelpers';

test('buildVerseSegments merges footnotes (including null cross-ref), beads, and 6-color emphases without losing chars', () => {
  const content = '起初神创造诸天与地，';
  const footnotes: FootnoteItem[] = [
    { id: 1, book_index: 1, chapter: 1, section: 1, flag: 0, location: 1, seq: 1, note: '主注1' },
    { id: 2, book_index: 1, chapter: 1, section: 1, flag: 0, location: 3, seq: 2, note: '神注2' },
    { id: 3, book_index: 1, chapter: 1, section: 1, flag: 0, location: 8, seq: 2, note: null },
  ];
  const beads = [
    { id: 1, book_index: 1, chapter: 1, section: 1, flag: 0, location: 1, seq: 'a', bead: '参约一1' },
  ];
  const emphases: EmphasisRecord[] = [
    { _id: 1, book_index: 1, chapter: 1, section: 1, flag: 0, location: 2, length: 3, type: 1, version: 'rcuv' },
  ];

  const segs = buildVerseSegments(content, footnotes, beads, emphases, true, true);
  const reconstructed = segs
    .filter((s) => s.kind === 'text')
    .map((s) => (s.kind === 'text' ? s.text : ''))
    .join('');
  assert.equal(reconstructed, content);

  const fnSegs = segs.filter((s) => s.kind === 'footnote');
  assert.equal(fnSegs.length, 3);
  // Third footnote had note=null and should resolve to seq=2's note
  if (fnSegs[2].kind === 'footnote') {
    assert.equal(fnSegs[2].resolvedNote, '神注2');
  }

  const emphasizedText = segs
    .filter((s) => s.kind === 'text' && s.emphasis === 1)
    .map((s) => (s.kind === 'text' ? s.text : ''))
    .join('');
  assert.equal(emphasizedText, '神创造');
});

test('parseStrongVerse extracts Hebrew and Greek Strong numbers cleanly', () => {
  const ot = '起初<WAH09002><WH07225>，神<WH0430>创造<WH01254><WTH8804>{<WH0853>}天<WH08064>';
  const otTokens = parseStrongVerse(ot);
  assert.equal(otTokens[0].text, '起初');
  assert.deepEqual(
    otTokens[0].strongs.map((s) => s.raw),
    ['H9002', 'H7225']
  );
  const createTok = otTokens.find((t) => t.text === '创造');
  assert.ok(createTok);
  assert.equal(createTok.strongs[0].sn, '1254');
  assert.equal(createTok.strongs[1].isTense, true);

  const nt = '耶稣<WG2424>基督<WG5547>';
  const ntTokens = parseStrongVerse(nt);
  assert.equal(ntTokens[0].strongs[0].testament, 1);
  assert.equal(ntTokens[0].strongs[0].raw, 'G2424');
});

test('parseFhlInlineText parses 12...21 Hebrew runs and strips legacy img tags', () => {
  const runs = parseFhlInlineText('介系词 12.B21 + 名词', 0);
  assert.equal(runs.length, 3);
  assert.deepEqual(runs[1], { text: '.B', font: 'hebrew' });

  const cleaned = parseFhlInlineText('此字由<img src="gfont/x.png" />组成', 1);
  assert.equal(cleaned.map((r) => r.text).join(''), '此字由组成');
});

test('annotatePinyin uses extracted pinyin.json accurately on Genesis 1:1', () => {
  const pinyinPath = path.join(__dirname, '..', 'assets', 'data', 'pinyin.json');
  const dict = JSON.parse(fs.readFileSync(pinyinPath, 'utf-8')) as PinyinDict;
  const pairs = annotatePinyin('起初神创造诸天与地', dict);
  assert.equal(pairs.length, 9);
  assert.equal(pairs[0].char, '起');
  assert.ok(pairs[0].pinyin.length > 0);
  assert.equal(pairs[2].char, '神');
  assert.equal(pairs[2].pinyin, 'shén');
});

test('extractScriptureRefs parses Recovery Version Chinese numerals and jumps', () => {
  assert.equal(parseChineseNumeral('一'), 1);
  assert.equal(parseChineseNumeral('十二'), 12);
  assert.equal(parseChineseNumeral('二二'), 22);
  assert.equal(parseChineseNumeral('一一九'), 119);

  const books: BookInfo[] = [
    { id: 23, engs: 'Isa', engf: 'Isaiah', name_zh: '以赛亚书', abbr_zh: '赛', testament: 0, chapter_count: 66, topic: '' },
    { id: 43, engs: 'John', engf: 'John', name_zh: '约翰福音', abbr_zh: '约', testament: 1, chapter_count: 21, topic: '' },
    { id: 62, engs: '1 John', engf: '1 John', name_zh: '约翰一书', abbr_zh: '约壹', testament: 1, chapter_count: 5, topic: '' },
    { id: 66, engs: 'Rev', engf: 'Revelation', name_zh: '启示录', abbr_zh: '启', testament: 1, chapter_count: 22, topic: '' },
  ];

  const refs = extractScriptureRefs('参约一1，赛四二5，约壹二15，启二二1。', books);
  assert.deepEqual(
    refs.map((r) => `${r.bookIndex}:${r.chapter}:${r.section}`),
    ['43:1:1', '23:42:5', '62:2:15', '66:22:1']
  );
});

test('Reading plan check-in colors and score calculation follow WeBible manna rules', () => {
  assert.equal(getCheckInColor('2026-06-01T06:30:00'), 'green');
  assert.equal(getCheckInColor('2026-06-01T12:00:00'), 'yellow');
  assert.equal(getCheckInColor('2026-06-01T21:15:00'), 'red');
  assert.equal(getCheckInColor('2026-06-01T02:10:00'), 'red');

  const round: ReadingPlanRound = {
    _id: 1,
    type: 1,
    ot: 0,
    current: 3,
    total: 365,
    start_time: '2026-06-01T06:00:00',
    end_time: null,
    use_time: 0,
  };
  const recs: ReadingPlanRecord[] = [
    { _id: 1, day: 1, time: '2026-06-01T06:15:00', round_id: 1 },
    { _id: 2, day: 2, time: '2026-06-02T07:00:00', round_id: 1 },
    { _id: 3, day: 3, time: '2026-06-03T05:45:00', round_id: 1 },
  ];
  const score = computeReadingPlanScore(round, recs, new Date('2026-06-03T10:00:00'));
  assert.equal(score.greenCount, 3);
  assert.equal(score.onTimeDays, 3);
  assert.equal(score.missedDays, 0);
  assert.equal(score.score, 100);
});

test('collapseEmphasisColorsToRanges compresses contiguous highlights cleanly', () => {
  const ranges = collapseEmphasisColorsToRanges([null, 1, 1, 1, 4, 4, null, 3]);
  assert.deepEqual(ranges, [
    { location: 1, length: 3, type: 1 },
    { location: 4, length: 2, type: 4 },
    { location: 7, length: 1, type: 3 },
  ]);
});

test('formatFootnoteText converts U+02CD paragraph markers into clean paragraphs', () => {
  assert.equal(formatFootnoteText('第一段。ˍ第二段。ˍ第三段。'), '第一段。\n\n第二段。\n\n第三段。');
});

test('Unicode superscript helpers format footnote numbers and bead letters without brackets', () => {
  assert.equal(toSuperscriptNumber(1), '¹');
  assert.equal(toSuperscriptNumber(12), '¹²');
  assert.equal(toSuperscriptLetters('a'), 'ᵃ');
  assert.equal(toSuperscriptLetters('bc'), 'ᵇᶜ');
});

test('App update version comparison handles versionCode and semver reliably', () => {
  assert.equal(compareSemver('2.0.3', '2.0.2') > 0, true);
  assert.equal(compareSemver('2.0.3', '2.0.3'), 0);
  assert.equal(compareSemver('2.0.1', '2.0.3') < 0, true);
  assert.equal(isUpdateAvailable({ version: '2.0.4', versionCode: 5 }, '2.0.3', 4), true);
  assert.equal(isUpdateAvailable({ version: '2.0.3', versionCode: 4 }, '2.0.3', 4), false);
  assert.equal(isUpdateAvailable({ version: '2.0.3', versionCode: 5 }, '2.0.3', 4), true);
  assert.equal(isUpdateAvailable({ version: '2.1.0' }, '2.0.3', 4), true);
});

test('Cloud sync fingerprinting is invariant to local auto-increment _id differences', () => {
  const a = {
    bookmarks: [
      { _id: 1, book_index: 45, chapter: 8, section: 28, flag: 0, content: '万有', time: '2027-01-01T08:00:00Z', version: 'rcuv' },
    ],
    notes: [],
    emphases: [],
    history: [],
    readingPlanRounds: [
      { _id: 9, type: 0 as const, ot: 0, current: 1, total: 364, start_time: '2027-01-01T07:00:00Z', end_time: null, use_time: 0 },
    ],
    readingPlanRecords: [{ _id: 99, day: 1, time: '2027-01-01T07:10:00Z', round_id: 9 }],
  };
  const b = {
    bookmarks: [
      { _id: 42, book_index: 45, chapter: 8, section: 28, flag: 0, content: '万有', time: '2027-01-01T08:00:00Z', version: 'rcuv' },
    ],
    notes: [],
    emphases: [],
    history: [],
    readingPlanRounds: [
      { _id: 1, type: 0 as const, ot: 0, current: 1, total: 364, start_time: '2027-01-01T07:00:00Z', end_time: null, use_time: 0 },
    ],
    readingPlanRecords: [{ _id: 1, day: 1, time: '2027-01-01T07:10:00Z', round_id: 1 }],
  };
  assert.equal(roundNaturalKey(a.readingPlanRounds[0]), roundNaturalKey(b.readingPlanRounds[0]));
  assert.equal(verseNaturalKey(a.bookmarks[0]), verseNaturalKey(b.bookmarks[0]));
  assert.equal(computeUserDataFingerprint(a), computeUserDataFingerprint(b));
});
