import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { AppearanceSettings, BibleVersionId, BookInfo, ThemeId } from '../types/bible';

const SETTINGS_STORAGE_KEY = 'webible_settings_v4';
const POSITION_STORAGE_KEY = 'webible_position_v4';

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  theme: 'yellow',
  fontSize: 22,
  boldText: false,
  showTopic: false,
  showIntro: false,
  showPinyin: false,
  showOutline: true,
  showFootnote: false,
  showBead: false,
  showDivider: false,
  enabledVersions: ['rcuv'],
  showOriginalDictCompare: false,
};

interface AppState {
  ready: boolean;
  books: BookInfo[];
  bookIndex: number;
  chapter: number;
  targetSection: number | null;
  appearance: AppearanceSettings;
  userDataRev: number;
  activeRoundId: number | null;

  // Audio / TTS state
  isSpeaking: boolean;
  speakingSection: number | null;
  speechRate: number;
  repeatMode: 'sequence' | 'single';

  // Actions
  setReady: (ready: boolean) => void;
  setBooks: (books: BookInfo[]) => void;
  navigateTo: (bookIndex: number, chapter: number, section?: number | null) => void;
  clearTargetSection: () => void;
  updateAppearance: (patch: Partial<AppearanceSettings>) => void;
  setTheme: (theme: ThemeId) => void;
  selectSingleVersion: (version: BibleVersionId) => void;
  toggleVersion: (version: BibleVersionId) => boolean; // returns false if trying to disable the last version
  resetCompareMode: () => void;
  bumpUserDataRev: () => void;
  setActiveRoundId: (roundId: number | null) => void;
  setSpeechState: (patch: {
    isSpeaking?: boolean;
    speakingSection?: number | null;
    speechRate?: number;
    repeatMode?: 'sequence' | 'single';
  }) => void;
  hydratePreferences: () => Promise<void>;
}

export const useAppStore = create<AppState>((set, get) => ({
  ready: false,
  books: [],
  bookIndex: 1,
  chapter: 1,
  targetSection: null,
  appearance: DEFAULT_APPEARANCE,
  userDataRev: 0,
  activeRoundId: null,

  isSpeaking: false,
  speakingSection: null,
  speechRate: 1.0,
  repeatMode: 'sequence',

  setReady: (ready) => set({ ready }),
  setBooks: (books) => set({ books }),

  navigateTo: (bookIndex, chapter, section = null) => {
    const books = get().books;
    const book = books.find((b) => b.id === bookIndex);
    const clampedChapter = book ? Math.max(1, Math.min(book.chapter_count, chapter)) : Math.max(1, chapter);
    set({ bookIndex, chapter: clampedChapter, targetSection: section });
    AsyncStorage.setItem(POSITION_STORAGE_KEY, JSON.stringify({ bookIndex, chapter: clampedChapter })).catch(() => {});
  },

  clearTargetSection: () => set({ targetSection: null }),

  updateAppearance: (patch) => {
    const next = { ...get().appearance, ...patch };
    set({ appearance: next });
    AsyncStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
  },

  setTheme: (theme) => {
    get().updateAppearance({ theme });
  },

  selectSingleVersion: (version) => {
    get().updateAppearance({ enabledVersions: [version], showOriginalDictCompare: false });
  },

  toggleVersion: (version) => {
    const current = get().appearance.enabledVersions;
    const exists = current.includes(version);
    if (exists) {
      if (current.length <= 1) return false;
      get().updateAppearance({ enabledVersions: current.filter((v) => v !== version) });
      return true;
    }
    // Preserve canonical order: rcuv, cuv, kjv, darby, hwuv
    const order: BibleVersionId[] = ['rcuv', 'cuv', 'kjv', 'darby', 'hwuv'];
    const next = order.filter((v) => v === version || current.includes(v));
    get().updateAppearance({ enabledVersions: next });
    return true;
  },

  resetCompareMode: () => {
    const first = get().appearance.enabledVersions[0] ?? 'rcuv';
    get().updateAppearance({ enabledVersions: [first], showOriginalDictCompare: false });
  },

  bumpUserDataRev: () => set((s) => ({ userDataRev: s.userDataRev + 1 })),
  setActiveRoundId: (activeRoundId) => set({ activeRoundId }),

  setSpeechState: (patch) => set((s) => ({ ...s, ...patch })),

  hydratePreferences: async () => {
    try {
      const [rawSettings, rawPos] = await Promise.all([
        AsyncStorage.getItem(SETTINGS_STORAGE_KEY),
        AsyncStorage.getItem(POSITION_STORAGE_KEY),
      ]);
      if (rawSettings) {
        const parsed = JSON.parse(rawSettings) as Partial<AppearanceSettings>;
        set({ appearance: { ...DEFAULT_APPEARANCE, ...parsed } });
      }
      if (rawPos) {
        const pos = JSON.parse(rawPos) as { bookIndex?: number; chapter?: number };
        if (pos.bookIndex && pos.chapter) {
          set({ bookIndex: pos.bookIndex, chapter: pos.chapter });
        }
      }
    } catch {
      // keep defaults
    }
  },
}));
