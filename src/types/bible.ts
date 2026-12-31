export type BibleVersionId = 'rcuv' | 'cuv' | 'kjv' | 'darby' | 'hwuv';

export type ThemeId = 'gray' | 'yellow' | 'parchment' | 'deepGray' | 'night';

export type EmphasisColorType = 1 | 2 | 3 | 4 | 5 | 6; // 1=red, 2=orange, 3=green, 4=blue, 5=pink, 6=purple

export interface BookInfo {
  id: number; // 1..66
  engs: string;
  engf: string;
  name_zh: string;
  abbr_zh: string;
  testament: 0 | 1; // 0 = OT, 1 = NT
  chapter_count: number;
  topic: string;
}

export interface BookIntroItem {
  id: number;
  book_index: number;
  type: number;
  intro: string;
}

export interface RecoveryVerse {
  id: number;
  book_index: number;
  chapter: number;
  section: number;
  flag: number; // 0 = whole verse, 1 = first half (上), 2 = second half (下)
  content: string;
}

export interface FootnoteItem {
  id: number;
  book_index: number;
  chapter: number;
  section: number;
  flag: number;
  location: number; // 1-based character index in content
  seq: number;
  note: string | null; // null means cross-reference to an earlier footnote with same seq in verse
}

export interface BeadItem {
  id: number;
  book_index: number;
  chapter: number;
  section: number;
  flag: number;
  location: number; // 1-based character index
  seq: string; // 'a', 'b', 'c'...
  bead: string;
}

export interface OutlineItem {
  id: number;
  book_index: number;
  chapter: number;
  section: number;
  flag: number;
  level: number;
  outline: string;
}

export interface TranslationVerse {
  version: Exclude<BibleVersionId, 'rcuv'>;
  book_index: number;
  chapter: number;
  section: number;
  txt: string;
}

export interface ChapterBundle {
  book: BookInfo;
  chapter: number;
  intros: BookIntroItem[];
  verses: RecoveryVerse[];
  footnotes: FootnoteItem[];
  beads: BeadItem[];
  outlines: OutlineItem[];
  extraTranslations: Record<string, Record<number, string>>; // version -> section -> text
  strongCuv: Record<number, string>; // section -> text with <WH...>/<WG...>
}

export interface OriginalWordParsing {
  testament: 0 | 1;
  book_index: number;
  chapter: number;
  section: number;
  wid: number; // 0 = full verse header, >=1 = word items
  word: string;
  sn: string | null;
  pro: string | null;
  wform: string | null;
  orig: string | null;
  exp: string | null;
  remark: string | null;
}

export interface LexiconEntry {
  testament: 0 | 1;
  sn: string;
  txt: string | null;
  orig: string | null;
}

export interface RelatedVerseResult {
  book_index: number;
  chapter: number;
  section: number;
  word: string;
  txt: string;
}

export interface SearchResultItem {
  source: 'scripture' | 'footnote';
  version: BibleVersionId;
  book_index: number;
  chapter: number;
  section: number;
  flag: number;
  snippet: string;
}

export interface BookmarkRecord {
  _id: number;
  book_index: number;
  chapter: number;
  section: number;
  flag: number;
  content: string;
  time: string;
  version: string;
}

export interface HistoryRecord {
  _id: number;
  book_index: number;
  chapter: number;
  section: number;
  flag: number;
  content: string;
  time: string;
  version: string;
}

export interface EmphasisRecord {
  _id: number;
  book_index: number;
  chapter: number;
  section: number;
  flag: number;
  location: number; // 0-based start char index
  length: number;
  type: EmphasisColorType;
  version: string;
}

export interface NoteRecord {
  _id: number;
  version: string;
  book_index: number;
  chapter: number;
  section: number;
  flag: number;
  title: string;
  note: string;
  time: string;
}

export type ReadingPlanType = 0 | 1; // 0 = A 精读, 1 = B 泛读
export type TestamentType = 0 | 1; // 0 = OT 旧约, 1 = NT 新约

export interface PlanDayEntry {
  d: number;
  book: number;
  book_to: number;
  chapter: number;
  chapter_to: number;
  section: number;
  section_to: number;
}

export interface ReadingPlanRound {
  _id: number;
  type: ReadingPlanType;
  ot: number; // 1 = OT, 0 = NT (matches EO.db convention!)
  current: number;
  total: number;
  start_time: string;
  end_time: string | null;
  use_time: number;
}

export interface ReadingPlanRecord {
  _id: number;
  day: number;
  time: string; // ISO timestamp; hour determines morning color (4-8 green, 8-18 yellow, else red)
  round_id: number;
}

export interface AppearanceSettings {
  theme: ThemeId;
  fontSize: number; // 14..28
  boldText: boolean;
  showTopic: boolean;
  showIntro: boolean;
  showPinyin: boolean;
  showOutline: boolean;
  showFootnote: boolean;
  showBead: boolean;
  showDivider: boolean;
  enabledVersions: BibleVersionId[];
  showOriginalDictCompare: boolean;
}

export interface BackupPayload {
  schemaVersion: number;
  app: 'webible';
  exportedAt: string;
  bookmarks: BookmarkRecord[];
  history: HistoryRecord[];
  emphases: EmphasisRecord[];
  notes: NoteRecord[];
  readingPlanRounds: ReadingPlanRound[];
  readingPlanRecords: ReadingPlanRecord[];
}
