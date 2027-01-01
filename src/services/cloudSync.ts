import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { CLOUD_SYNC_URL } from '../constants/appVersion';
import { UserDbDriver } from '../db/types';
import { setOnPositionNavigateListener, useAppStore } from '../store/useAppStore';
import {
  BackupPayload,
  EmphasisColorType,
} from '../types/bible';
import {
  computeUserDataFingerprint,
  emphasisVerseKey,
  noteContentNaturalKey,
  roundNaturalKey,
  verseNaturalKey,
} from '../utils/syncHelpers';

export { computeUserDataFingerprint, emphasisVerseKey, noteContentNaturalKey, roundNaturalKey, verseNaturalKey };

const SYNC_META_KEY = 'webible_sync_meta_v1';
const REQUEST_TIMEOUT_MS = 8000;

export interface DeletedTombstones {
  bookmarks: Record<string, number>;
  notes: Record<string, number>;
  emphases: Record<string, number>;
  rounds: Record<string, number>;
  records: Record<string, number>;
}

export interface SyncMeta {
  deleted: DeletedTombstones;
  emphasesUpdatedAt: Record<string, number>;
  lastSyncAt: number | null;
}

export interface CloudSyncPayload extends BackupPayload {
  updatedAt: number;
  position: {
    bookIndex: number;
    chapter: number;
    updatedAt: number;
    device: string;
  };
  emphasesUpdatedAt: Record<string, number>;
  deleted: DeletedTombstones;
}

export interface CloudSyncResult {
  ok: boolean;
  positionChanged?: boolean;
  bookIndex?: number;
  chapter?: number;
  dataChanged?: boolean;
  error?: string;
}

function emptyTombstones(): DeletedTombstones {
  return { bookmarks: {}, notes: {}, emphases: {}, rounds: {}, records: {} };
}

function emptyMeta(): SyncMeta {
  return { deleted: emptyTombstones(), emphasesUpdatedAt: {}, lastSyncAt: null };
}

async function readSyncMeta(): Promise<SyncMeta> {
  try {
    const raw = await AsyncStorage.getItem(SYNC_META_KEY);
    if (!raw) return emptyMeta();
    const parsed = JSON.parse(raw) as Partial<SyncMeta>;
    const d = parsed.deleted;
    return {
      deleted: {
        bookmarks: d?.bookmarks && typeof d.bookmarks === 'object' ? { ...d.bookmarks } : {},
        notes: d?.notes && typeof d.notes === 'object' ? { ...d.notes } : {},
        emphases: d?.emphases && typeof d.emphases === 'object' ? { ...d.emphases } : {},
        rounds: d?.rounds && typeof d.rounds === 'object' ? { ...d.rounds } : {},
        records: d?.records && typeof d.records === 'object' ? { ...d.records } : {},
      },
      emphasesUpdatedAt:
        parsed.emphasesUpdatedAt && typeof parsed.emphasesUpdatedAt === 'object'
          ? { ...parsed.emphasesUpdatedAt }
          : {},
      lastSyncAt: typeof parsed.lastSyncAt === 'number' ? parsed.lastSyncAt : null,
    };
  } catch {
    return emptyMeta();
  }
}

async function writeSyncMeta(meta: SyncMeta): Promise<void> {
  try {
    await AsyncStorage.setItem(SYNC_META_KEY, JSON.stringify(meta));
  } catch {
    // ignore
  }
}

async function recordTombstone(bucket: keyof DeletedTombstones, key: string, ts = Date.now()): Promise<void> {
  const meta = await readSyncMeta();
  meta.deleted[bucket][key] = Math.max(meta.deleted[bucket][key] || 0, ts);
  await writeSyncMeta(meta);
}

async function recordEmphasisUpdate(vk: string, cleared: boolean, ts = Date.now()): Promise<void> {
  const meta = await readSyncMeta();
  meta.emphasesUpdatedAt[vk] = Math.max(meta.emphasesUpdatedAt[vk] || 0, ts);
  if (cleared) {
    meta.deleted.emphases[vk] = Math.max(meta.deleted.emphases[vk] || 0, ts);
  }
  await writeSyncMeta(meta);
}

let rawDriverRef: UserDbDriver | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let syncInFlight: Promise<CloudSyncResult> | null = null;
let pendingResync = false;
let lastCompletedSyncMs = 0;
let onSyncedPositionToastListener: ((bookIndex: number, chapter: number) => void) | null = null;

export function setOnSyncedPositionListener(fn: ((bookIndex: number, chapter: number) => void) | null): void {
  onSyncedPositionToastListener = fn;
}

export function scheduleCloudSync(delayMs = 1000): void {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    runCloudSync({ reason: 'auto' }).catch(() => {});
  }, delayMs);
}

async function fetchJsonWithTimeout(url: string, body: unknown): Promise<{ ok: boolean; data?: CloudSyncPayload; error?: string }> {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS) : null;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl?.signal,
    });
    if (!res.ok) {
      return { ok: false, error: `同步服务异常 (HTTP ${res.status})` };
    }
    const json = (await res.json()) as { ok?: boolean; data?: CloudSyncPayload; error?: string };
    if (!json?.ok || !json.data) {
      return { ok: false, error: json?.error || '同步返回格式异常' };
    }
    return { ok: true, data: json.data };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : '网络不可用' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function runCloudSync(options?: {
  reason?: 'startup' | 'resume' | 'auto' | 'manual';
  minIntervalMs?: number;
  endpointOverride?: string;
}): Promise<CloudSyncResult> {
  if (!rawDriverRef) return { ok: false, error: '数据库尚未就绪' };

  const minInterval = options?.minIntervalMs ?? 0;
  if (minInterval > 0 && Date.now() - lastCompletedSyncMs < minInterval) {
    return { ok: true, positionChanged: false, dataChanged: false };
  }

  if (syncInFlight) {
    pendingResync = true;
    return syncInFlight;
  }

  const exec = async (): Promise<CloudSyncResult> => {
    const store = useAppStore.getState();
    store.setSyncState({ syncStatus: 'syncing', syncError: null });

    try {
      const [localBackup, meta] = await Promise.all([rawDriverRef!.exportBackup(), readSyncMeta()]);
      const stateNow = useAppStore.getState();
      const localFingerprint = computeUserDataFingerprint(localBackup);

      const outgoing: CloudSyncPayload = {
        ...localBackup,
        schemaVersion: 3,
        app: 'webible',
        updatedAt: Date.now(),
        position: {
          bookIndex: stateNow.bookIndex,
          chapter: stateNow.chapter,
          updatedAt: stateNow.posUpdatedAt,
          device: Platform.OS,
        },
        emphasesUpdatedAt: meta.emphasesUpdatedAt,
        deleted: meta.deleted,
      };

      const url = options?.endpointOverride || CLOUD_SYNC_URL;
      const resp = await fetchJsonWithTimeout(url, outgoing);
      if (!resp.ok || !resp.data) {
        useAppStore.getState().setSyncState({ syncStatus: 'error', syncError: resp.error || '同步失败' });
        return { ok: false, error: resp.error || '同步失败' };
      }

      const merged = resp.data;
      const nowMs = Date.now();
      lastCompletedSyncMs = nowMs;

      await writeSyncMeta({
        deleted: merged.deleted || emptyTombstones(),
        emphasesUpdatedAt: merged.emphasesUpdatedAt || {},
        lastSyncAt: nowMs,
      });

      // 1. Apply newer reading position from another device (unless actively speaking TTS)
      let positionChanged = false;
      const latestState = useAppStore.getState();
      if (
        merged.position &&
        merged.position.updatedAt > latestState.posUpdatedAt &&
        !latestState.isSpeaking
      ) {
        positionChanged = latestState.applySyncedPosition(
          merged.position.bookIndex,
          merged.position.chapter,
          merged.position.updatedAt
        );
        if (positionChanged && onSyncedPositionToastListener) {
          onSyncedPositionToastListener(merged.position.bookIndex, merged.position.chapter);
        }
      }

      // 2. Apply merged user data only if local SQLite actually differs
      let dataChanged = false;
      const mergedFingerprint = computeUserDataFingerprint(merged);
      if (mergedFingerprint !== localFingerprint) {
        const oldActiveId = useAppStore.getState().activeRoundId;
        const oldActiveRound = oldActiveId
          ? localBackup.readingPlanRounds.find((r) => r._id === oldActiveId)
          : undefined;
        const oldActiveKey = oldActiveRound ? roundNaturalKey(oldActiveRound) : null;

        await rawDriverRef!.replaceAllUserData(merged);

        if (oldActiveKey) {
          const freshRounds = await rawDriverRef!.getReadingPlanRounds();
          const matched = freshRounds.find((r) => roundNaturalKey(r) === oldActiveKey);
          useAppStore.getState().setActiveRoundId(matched ? matched._id : freshRounds[0]?._id ?? null);
        }

        useAppStore.getState().bumpUserDataRev();
        dataChanged = true;
      }

      useAppStore.getState().setSyncState({ lastSyncAt: nowMs, syncStatus: 'ok', syncError: null });
      return {
        ok: true,
        positionChanged,
        bookIndex: merged.position?.bookIndex,
        chapter: merged.position?.chapter,
        dataChanged,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      useAppStore.getState().setSyncState({ syncStatus: 'error', syncError: msg });
      return { ok: false, error: msg };
    }
  };

  syncInFlight = exec().finally(() => {
    syncInFlight = null;
    if (pendingResync) {
      pendingResync = false;
      scheduleCloudSync(600);
    }
  });

  return syncInFlight;
}

export function wrapUserDbWithSync(raw: UserDbDriver): UserDbDriver {
  rawDriverRef = raw;

  // Wire chapter navigation listener -> debounced cloud push
  setOnPositionNavigateListener(() => {
    scheduleCloudSync(1200);
  });

  // Hydrate lastSyncAt quietly
  readSyncMeta()
    .then((m) => {
      if (m.lastSyncAt) useAppStore.getState().setSyncState({ lastSyncAt: m.lastSyncAt });
    })
    .catch(() => {});

  return {
    init: () => raw.init(),

    getBookmarks: () => raw.getBookmarks(),
    isBookmarked: (b, c, s, f) => raw.isBookmarked(b, c, s, f),
    addBookmark: async (item) => {
      const res = await raw.addBookmark(item);
      scheduleCloudSync(900);
      return res;
    },
    removeBookmark: async (id) => {
      const all = await raw.getBookmarks();
      const target = all.find((x) => x._id === id);
      await raw.removeBookmark(id);
      if (target) {
        await recordTombstone('bookmarks', verseNaturalKey(target));
      }
      scheduleCloudSync(900);
    },
    removeBookmarkByRef: async (bookIndex, chapter, section, flag) => {
      await raw.removeBookmarkByRef(bookIndex, chapter, section, flag);
      await recordTombstone('bookmarks', verseNaturalKey({ book_index: bookIndex, chapter, section, flag }));
      scheduleCloudSync(900);
    },

    getHistory: (limit) => raw.getHistory(limit),
    addHistory: (item) => raw.addHistory(item),
    clearHistory: async () => {
      await raw.clearHistory();
      scheduleCloudSync(1200);
    },

    getChapterEmphases: (b, c, v) => raw.getChapterEmphases(b, c, v),
    getAllEmphases: () => raw.getAllEmphases(),
    replaceVerseEmphases: async (
      bookIndex: number,
      chapter: number,
      section: number,
      flag: number,
      version: string,
      ranges: { location: number; length: number; type: EmphasisColorType }[]
    ) => {
      await raw.replaceVerseEmphases(bookIndex, chapter, section, flag, version, ranges);
      await recordEmphasisUpdate(
        emphasisVerseKey({ book_index: bookIndex, chapter, section, flag, version }),
        ranges.length === 0
      );
      scheduleCloudSync(900);
    },

    getNotes: () => raw.getNotes(),
    getVerseNotes: (b, c, s, f) => raw.getVerseNotes(b, c, s, f),
    saveNote: async (item) => {
      if (item._id) {
        const all = await raw.getNotes();
        const prev = all.find((n) => n._id === item._id);
        if (prev) {
          await recordTombstone('notes', `${verseNaturalKey(prev)}|${prev.time}`);
          await recordTombstone('notes', noteContentNaturalKey(prev));
        }
      }
      const res = await raw.saveNote(item);
      scheduleCloudSync(900);
      return res;
    },
    deleteNote: async (id) => {
      const all = await raw.getNotes();
      const target = all.find((n) => n._id === id);
      await raw.deleteNote(id);
      if (target) {
        await recordTombstone('notes', `${verseNaturalKey(target)}|${target.time}`);
        await recordTombstone('notes', noteContentNaturalKey(target));
      }
      scheduleCloudSync(900);
    },

    getReadingPlanRounds: () => raw.getReadingPlanRounds(),
    createReadingPlanRound: async (type, ot, total) => {
      const res = await raw.createReadingPlanRound(type, ot, total);
      scheduleCloudSync(900);
      return res;
    },
    deleteReadingPlanRound: async (roundId) => {
      const rounds = await raw.getReadingPlanRounds();
      const target = rounds.find((r) => r._id === roundId);
      await raw.deleteReadingPlanRound(roundId);
      if (target) {
        await recordTombstone('rounds', roundNaturalKey(target));
      }
      scheduleCloudSync(900);
    },
    getRoundRecords: (roundId) => raw.getRoundRecords(roundId),
    togglePlanDayRecord: async (roundId, day) => {
      const rounds = await raw.getReadingPlanRounds();
      const target = rounds.find((r) => r._id === roundId);
      const res = await raw.togglePlanDayRecord(roundId, day);
      if (!res.checked && target) {
        await recordTombstone('records', `${roundNaturalKey(target)}|${day}`);
      }
      scheduleCloudSync(900);
      return res;
    },

    exportBackup: () => raw.exportBackup(),
    importBackup: async (payload) => {
      const res = await raw.importBackup(payload);
      scheduleCloudSync(900);
      return res;
    },
    replaceAllUserData: (payload) => raw.replaceAllUserData(payload),
  };
}
