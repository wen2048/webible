import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  FlatList,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppearanceSheet } from '../components/AppearanceSheet';
import { AudioPlayerBar } from '../components/AudioPlayerBar';
import { BookDrawerModal } from '../components/BookDrawerModal';
import { FootnoteBeadSheet, StudySheetContent } from '../components/FootnoteBeadSheet';
import { ToastBanner } from '../components/ToastBanner';
import { UpdateModal } from '../components/UpdateModal';
import { VerseActionSheet } from '../components/VerseActionSheet';
import { VerseRow } from '../components/VerseRow';
import { VersionCompareSheet } from '../components/VersionCompareSheet';
import { THEMES } from '../constants/themes';
import { VERSION_META_MAP } from '../constants/versions';
import { getChapterBundle, getLexiconEntry, userDbDriver } from '../db/bibleRepo';
import { RootStackParamList } from '../navigation/types';
import { runCloudSync, setOnSyncedPositionListener } from '../services/cloudSync';
import { checkForAppUpdate, dismissUpdateVersion, RemoteUpdateInfo } from '../services/updater';
import { useAppStore } from '../store/useAppStore';
import {
  BeadItem,
  BibleVersionId,
  ChapterBundle,
  EmphasisRecord,
  FootnoteItem,
  NoteRecord,
  OutlineItem,
  RecoveryVerse,
} from '../types/bible';

type Props = NativeStackScreenProps<RootStackParamList, 'Reader'>;

function verseKey(v: { section: number; flag: number }): string {
  return `${v.section}_${v.flag}`;
}

export function ReaderScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlatList<RecoveryVerse>>(null);
  const lastScrollY = useRef(0);

  const books = useAppStore((s) => s.books);
  const bookIndex = useAppStore((s) => s.bookIndex);
  const chapter = useAppStore((s) => s.chapter);
  const targetSection = useAppStore((s) => s.targetSection);
  const appearance = useAppStore((s) => s.appearance);
  const userDataRev = useAppStore((s) => s.userDataRev);
  const isSpeaking = useAppStore((s) => s.isSpeaking);
  const speakingSection = useAppStore((s) => s.speakingSection);
  const speechRate = useAppStore((s) => s.speechRate);
  const repeatMode = useAppStore((s) => s.repeatMode);

  const navigateTo = useAppStore((s) => s.navigateTo);
  const clearTargetSection = useAppStore((s) => s.clearTargetSection);
  const updateAppearance = useAppStore((s) => s.updateAppearance);
  const setTheme = useAppStore((s) => s.setTheme);
  const selectSingleVersion = useAppStore((s) => s.selectSingleVersion);
  const toggleVersion = useAppStore((s) => s.toggleVersion);
  const resetCompareMode = useAppStore((s) => s.resetCompareMode);
  const bumpUserDataRev = useAppStore((s) => s.bumpUserDataRev);
  const setSpeechState = useAppStore((s) => s.setSpeechState);

  const theme = THEMES[appearance.theme];

  const [bundle, setBundle] = useState<ChapterBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [emphases, setEmphases] = useState<EmphasisRecord[]>([]);
  const [bookmarkedKeys, setBookmarkedKeys] = useState<Set<string>>(new Set());
  const [noteCounts, setNoteCounts] = useState<Map<string, number>>(new Map());

  // WeRead-style full-screen chrome toggle (tap text to show/hide; scrolling hides automatically)
  const [chromeVisible, setChromeVisible] = useState(true);

  // Modals & sheets
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [playerOpen, setPlayerOpen] = useState(false);
  const [speakTrigger, setSpeakTrigger] = useState<{ section: number; nonce: number } | null>(null);
  const [studySheet, setStudySheet] = useState<StudySheetContent | null>(null);
  const [activeVerse, setActiveVerse] = useState<RecoveryVerse | null>(null);
  const [updateInfo, setUpdateInfo] = useState<RemoteUpdateInfo | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Silent startup update check on Android (prompts modal only when remote versionCode > local)
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const t = setTimeout(() => {
      checkForAppUpdate({ silent: true })
        .then((res) => {
          if (res.hasUpdate && res.remote) {
            setUpdateInfo(res.remote);
          }
        })
        .catch(() => {});
    }, 2500);
    return () => clearTimeout(t);
  }, []);

  // Automatic zero-config bidirectional cloud sync (startup + foreground resume)
  useEffect(() => {
    setOnSyncedPositionListener((bIdx, ch) => {
      const bk = useAppStore.getState().books.find((b) => b.id === bIdx);
      setToast(`已同步进度：${bk?.name_zh ?? ''} 第${ch}章`);
    });

    const startupTimer = setTimeout(() => {
      runCloudSync({ reason: 'startup' }).catch(() => {});
    }, 500);

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        runCloudSync({ reason: 'resume', minIntervalMs: 5000 }).catch(() => {});
      }
    });

    return () => {
      clearTimeout(startupTimer);
      appStateSub.remove();
      setOnSyncedPositionListener(null);
    };
  }, []);

  // Multi-select state
  const [multiSelect, setMultiSelect] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [highlightedSection, setHighlightedSection] = useState<number | null>(null);

  const versionsSig = appearance.enabledVersions.join(',');

  // Load chapter data
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setMultiSelect(false);
    setSelectedKeys(new Set());

    getChapterBundle(bookIndex, chapter, appearance.enabledVersions, appearance.showOriginalDictCompare)
      .then((data) => {
        if (cancelled) return;
        setBundle(data);
        setLoading(false);

        const firstVerse = data.verses[0];
        if (firstVerse) {
          userDbDriver
            .addHistory({
              book_index: bookIndex,
              chapter,
              section: 1,
              flag: 0,
              content: firstVerse.content.slice(0, 60),
              time: new Date().toISOString(),
              version: appearance.enabledVersions[0] ?? 'rcuv',
            })
            .catch(() => {});
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoading(false);
          setToast(`加载经文失败: ${String(err)}`);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [bookIndex, chapter, versionsSig, appearance.showOriginalDictCompare]);

  // Load user annotations (emphases, bookmarks, notes) for current chapter
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      userDbDriver.getChapterEmphases(bookIndex, chapter, 'rcuv'),
      userDbDriver.getBookmarks(),
      userDbDriver.getNotes(),
    ])
      .then(([emps, bms, notes]) => {
        if (cancelled) return;
        setEmphases(emps);

        const bmSet = new Set<string>();
        for (const b of bms) {
          if (b.book_index === bookIndex && b.chapter === chapter) {
            bmSet.add(verseKey(b));
          }
        }
        setBookmarkedKeys(bmSet);

        const nMap = new Map<string, number>();
        for (const n of notes as NoteRecord[]) {
          if (n.book_index === bookIndex && n.chapter === chapter) {
            const k = verseKey(n);
            nMap.set(k, (nMap.get(k) ?? 0) + 1);
          }
        }
        setNoteCounts(nMap);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [bookIndex, chapter, userDataRev]);

  // Scroll to target section when jumped from search / bookmark / cross-ref
  useEffect(() => {
    if (!loading && bundle && targetSection) {
      const idx = bundle.verses.findIndex((v) => v.section === targetSection);
      if (idx >= 0) {
        setHighlightedSection(targetSection);
        setTimeout(() => {
          listRef.current?.scrollToIndex({ index: idx, animated: true, viewPosition: 0.25 });
        }, 140);
        setTimeout(() => setHighlightedSection(null), 2600);
      }
      clearTargetSection();
    } else if (!loading && bundle && !targetSection) {
      listRef.current?.scrollToOffset({ offset: 0, animated: false });
    }
  }, [loading, bundle, targetSection, clearTargetSection]);

  // Auto-scroll smoothly to keep currently spoken TTS verse centered & visible!
  useEffect(() => {
    if (!isSpeaking || !speakingSection || !bundle) return;
    const idx = bundle.verses.findIndex((v) => v.section === speakingSection);
    if (idx >= 0) {
      listRef.current?.scrollToIndex({ index: idx, animated: true, viewPosition: 0.35 });
    }
  }, [isSpeaking, speakingSection, bundle]);

  // Pre-group footnotes, beads, outlines, emphases by verse key
  const grouped = useMemo(() => {
    const fnMap = new Map<string, FootnoteItem[]>();
    const beadMap = new Map<string, BeadItem[]>();
    const outMap = new Map<string, OutlineItem[]>();
    const empMap = new Map<string, EmphasisRecord[]>();

    if (bundle) {
      for (const f of bundle.footnotes) {
        const k = verseKey(f);
        const arr = fnMap.get(k) ?? [];
        arr.push(f);
        fnMap.set(k, arr);
      }
      for (const b of bundle.beads) {
        const k = verseKey(b);
        const arr = beadMap.get(k) ?? [];
        arr.push(b);
        beadMap.set(k, arr);
      }
      for (const o of bundle.outlines) {
        const k = verseKey(o);
        const arr = outMap.get(k) ?? [];
        arr.push(o);
        outMap.set(k, arr);
      }
    }
    for (const e of emphases) {
      const k = verseKey(e);
      const arr = empMap.get(k) ?? [];
      arr.push(e);
      empMap.set(k, arr);
    }
    return { fnMap, beadMap, outMap, empMap };
  }, [bundle, emphases]);

  const goPrevChapter = useCallback(() => {
    if (chapter > 1) {
      navigateTo(bookIndex, chapter - 1);
    } else if (bookIndex > 1) {
      const prevBook = books.find((b) => b.id === bookIndex - 1);
      if (prevBook) navigateTo(prevBook.id, prevBook.chapter_count);
    }
  }, [bookIndex, chapter, books, navigateTo]);

  const goNextChapter = useCallback(() => {
    const curBook = books.find((b) => b.id === bookIndex);
    if (curBook && chapter < curBook.chapter_count) {
      navigateTo(bookIndex, chapter + 1);
    } else if (bookIndex < 66) {
      navigateTo(bookIndex + 1, 1);
    }
  }, [bookIndex, chapter, books, navigateTo]);

  const formatSelectedText = (versesToFormat: RecoveryVerse[]): string => {
    if (!bundle || versesToFormat.length === 0) return '';
    const primaryVer = appearance.enabledVersions[0] ?? 'rcuv';
    const lines = versesToFormat.map((v) => {
      const txt =
        primaryVer === 'rcuv'
          ? v.content
          : bundle.extraTranslations[primaryVer]?.[v.section] ?? v.content;
      return `${bundle.book.abbr_zh}${v.chapter}:${v.section}${v.flag === 1 ? '上' : v.flag === 2 ? '下' : ''} ${txt}`;
    });
    return lines.join('\n');
  };

  const handleCopyVerses = async (versesToCopy: RecoveryVerse[]) => {
    const txt = formatSelectedText(versesToCopy);
    if (!txt) return;
    await Clipboard.setStringAsync(txt);
    setToast('复制成功');
  };

  const handleShareVerses = async (versesToShare: RecoveryVerse[]) => {
    const txt = formatSelectedText(versesToShare);
    if (!txt) {
      setToast('没有选择经文，无法分享');
      return;
    }
    if (Platform.OS === 'web') {
      await Clipboard.setStringAsync(txt);
      setToast('已复制分享经文到剪贴板');
      return;
    }
    try {
      await Share.share({ message: `${txt}\n—— 摘自《微圣经》` });
    } catch {
      // dismissed
    }
  };

  const handleToggleBookmark = async (v: RecoveryVerse) => {
    const k = verseKey(v);
    if (bookmarkedKeys.has(k)) {
      await userDbDriver.removeBookmarkByRef(v.book_index, v.chapter, v.section, v.flag);
      setToast('取消收藏成功');
    } else {
      await userDbDriver.addBookmark({
        book_index: v.book_index,
        chapter: v.chapter,
        section: v.section,
        flag: v.flag,
        content: v.content,
        time: new Date().toISOString(),
        version: 'rcuv',
      });
      setToast('收藏成功');
    }
    bumpUserDataRev();
  };

  const handleOpenStrongLookup = async (section: number, testament: 0 | 1, sn: string) => {
    try {
      const entry = await getLexiconEntry(testament, sn);
      setStudySheet({
        kind: 'strong',
        testament,
        sn,
        entry,
        bookIndex,
        chapter,
        section,
      });
    } catch (e) {
      setToast(`查询原文词典失败: ${String(e)}`);
    }
  };

  const handleTapVerseBody = (v: RecoveryVerse) => {
    if (multiSelect) {
      const k = verseKey(v);
      setSelectedKeys((prev) => {
        const next = new Set(prev);
        if (next.has(k)) next.delete(k);
        else next.add(k);
        return next;
      });
      return;
    }
    // WeRead-style immersive toggle: single tap reveals/hides top & bottom chrome
    setChromeVisible((prev) => !prev);
  };

  const handleOpenVerseActions = (v: RecoveryVerse) => {
    if (multiSelect) {
      handleTapVerseBody(v);
      return;
    }
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    setActiveVerse(v);
  };

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    const delta = y - lastScrollY.current;
    // Automatically hide top/bottom bars while scrolling down for full-screen elder reading
    if (chromeVisible && !multiSelect && y > 40 && delta > 16) {
      setChromeVisible(false);
    }
    lastScrollY.current = y;
  };

  const openAllFootnotesForVerse = (v: RecoveryVerse) => {
    if (!bundle) return;
    const fns = (grouped.fnMap.get(verseKey(v)) ?? []).filter((f) => f.note && f.note.trim().length > 0);
    if (fns.length === 0) return;
    const combined = fns.map((f) => `【注${f.seq}】\n${f.note}`).join('\n\n');
    setStudySheet({
      kind: 'footnote',
      refLabel: `${bundle.book.name_zh} ${v.chapter}:${v.section}`,
      seq: fns[0].seq,
      note: combined,
    });
  };

  const selectedVersesList = useMemo(() => {
    if (!bundle || selectedKeys.size === 0) return [];
    return bundle.verses.filter((v) => selectedKeys.has(verseKey(v)));
  }, [bundle, selectedKeys]);

  const currentBook = bundle?.book ?? books.find((b) => b.id === bookIndex);
  const isCompareActive = appearance.enabledVersions.length > 1 || appearance.showOriginalDictCompare;
  const primaryVersion = appearance.enabledVersions[0] ?? 'rcuv';
  const activeVerseFootnotes = activeVerse
    ? (grouped.fnMap.get(verseKey(activeVerse)) ?? []).filter((f) => Boolean(f.note))
    : [];

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      {/* Minimal WeRead-style quiet header caption when in full-screen immersive mode */}
      {!chromeVisible && !multiSelect && (
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => setChromeVisible(true)}
          style={[
            styles.immersiveCaptionBar,
            {
              paddingTop: Math.max(insets.top, 6),
              backgroundColor: theme.background,
            },
          ]}
        >
          <Text style={[styles.immersiveCaptionText, { color: theme.textMuted }]} numberOfLines={1}>
            {currentBook ? `${currentBook.name_zh} ${chapter}` : '微圣经'}
          </Text>
        </TouchableOpacity>
      )}

      {/* Main Scripture Reader (100% full-screen when chromeVisible=false!) */}
      {loading || !bundle ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={theme.accent} />
          <Text style={[styles.loadingText, { color: theme.textSecondary }]}>正在加载经文…</Text>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={bundle.verses}
          keyExtractor={(item) => `${item.id}_${item.section}_${item.flag}`}
          onScroll={handleScroll}
          scrollEventThrottle={80}
          contentContainerStyle={[
            styles.listContent,
            {
              // When chrome is overlaid, add clean top/bottom breathing room so verse 1 and last verse are never covered
              paddingTop: chromeVisible ? Math.max(insets.top, 8) + (isCompareActive ? 88 : 54) : 6,
              paddingBottom: Math.max(insets.bottom, 16) + (chromeVisible ? 76 : 36),
            },
          ]}
          showsVerticalScrollIndicator={false}
          onScrollToIndexFailed={(info) => {
            const offset = Math.max(0, info.averageItemLength * info.index);
            listRef.current?.scrollToOffset({ offset, animated: true });
            setTimeout(() => {
              listRef.current?.scrollToIndex({ index: info.index, animated: true, viewPosition: 0.35 });
            }, 180);
          }}
          ListHeaderComponent={
            (appearance.showTopic && bundle.chapter === 1 && bundle.book.topic) ||
            (appearance.showIntro && bundle.chapter === 1 && bundle.intros.length > 0) ? (
              <View style={[styles.optionalHeader, { borderBottomColor: theme.divider }]}>
                {appearance.showTopic && bundle.chapter === 1 && bundle.book.topic ? (
                  <Text style={[styles.topicInline, { color: theme.textSecondary }]}>
                    主题：{bundle.book.topic}
                  </Text>
                ) : null}
                {appearance.showIntro && bundle.chapter === 1 && bundle.intros.length > 0 && (
                  <View style={styles.introBlock}>
                    {bundle.intros.map((intro) => (
                      <Text key={intro.id} style={[styles.introLine, { color: theme.textSecondary }]}>
                        {intro.intro}
                      </Text>
                    ))}
                  </View>
                )}
              </View>
            ) : null
          }
          renderItem={({ item }) => {
            const k = verseKey(item);
            const extraForVerse: Partial<Record<BibleVersionId, string>> = {};
            for (const ver of appearance.enabledVersions) {
              if (ver !== 'rcuv' && bundle.extraTranslations[ver]?.[item.section]) {
                extraForVerse[ver] = bundle.extraTranslations[ver][item.section];
              }
            }
            return (
              <VerseRow
                verse={item}
                outlines={grouped.outMap.get(k) ?? []}
                footnotes={grouped.fnMap.get(k) ?? []}
                beads={grouped.beadMap.get(k) ?? []}
                emphases={grouped.empMap.get(k) ?? []}
                extraTranslations={extraForVerse}
                strongCuvText={bundle.strongCuv[item.section]}
                appearance={appearance}
                theme={theme}
                selected={selectedKeys.has(k) || activeVerse?.id === item.id}
                multiSelectMode={multiSelect}
                isBookmarked={bookmarkedKeys.has(k)}
                noteCount={noteCounts.get(k) ?? 0}
                isSpeaking={isSpeaking && speakingSection === item.section}
                isHighlightedTarget={highlightedSection === item.section}
                onTapBody={() => handleTapVerseBody(item)}
                onOpenVerseActions={() => handleOpenVerseActions(item)}
                onPressFootnote={(fn, resolvedNote) =>
                  setStudySheet({
                    kind: 'footnote',
                    refLabel: `${bundle.book.name_zh} ${item.chapter}:${item.section}`,
                    seq: fn.seq,
                    note: resolvedNote,
                  })
                }
                onPressBead={(b) =>
                  setStudySheet({
                    kind: 'bead',
                    refLabel: `${bundle.book.name_zh} ${item.chapter}:${item.section}`,
                    seq: b.seq,
                    bead: b.bead,
                  })
                }
                onPressStrong={(testament, sn) => handleOpenStrongLookup(item.section, testament, sn)}
                onPressNotesBadge={() =>
                  navigation.navigate('Notes', {
                    filterBookIndex: item.book_index,
                    filterChapter: item.chapter,
                    filterSection: item.section,
                  })
                }
              />
            );
          }}
          ListFooterComponent={
            <View style={styles.chapterFooter}>
              <TouchableOpacity
                onPress={goPrevChapter}
                disabled={bookIndex === 1 && chapter === 1}
                style={[
                  styles.navChapterBtn,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.cardBorder,
                    opacity: bookIndex === 1 && chapter === 1 ? 0.35 : 1,
                  },
                ]}
              >
                <Text style={[styles.navChapterText, { color: theme.text }]}>上一章</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={goNextChapter}
                disabled={bookIndex === 66 && chapter === (currentBook?.chapter_count ?? 22)}
                style={[
                  styles.navChapterBtn,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.cardBorder,
                    opacity: bookIndex === 66 && chapter === (currentBook?.chapter_count ?? 22) ? 0.35 : 1,
                  },
                ]}
              >
                <Text style={[styles.navChapterText, { color: theme.text }]}>下一章</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}

      {/* Overlay Top Navigation Bar (WeRead-style: hidden during full-screen reading!) */}
      {(chromeVisible || multiSelect) && (
        <View style={styles.topOverlay}>
          <View
            style={[
              styles.topBar,
              {
                paddingTop: Math.max(insets.top, 8),
                backgroundColor: theme.surface,
                borderBottomColor: theme.divider,
              },
            ]}
          >
            <TouchableOpacity
              onPress={() => setDrawerOpen(true)}
              style={styles.topTextBtn}
              accessibilityLabel="打开书卷目录"
            >
              <Text maxFontSizeMultiplier={1.18} numberOfLines={1} style={[styles.topActionText, { color: theme.text }]}>
                目录
              </Text>
            </TouchableOpacity>

            <View style={styles.topCenterNav}>
              <TouchableOpacity
                onPress={goPrevChapter}
                disabled={bookIndex === 1 && chapter === 1}
                style={[styles.stepArrowBtn, { opacity: bookIndex === 1 && chapter === 1 ? 0.25 : 1 }]}
                accessibilityLabel="上一章"
              >
                <Ionicons name="chevron-back" size={18} color={theme.textSecondary} />
              </TouchableOpacity>

              <TouchableOpacity onPress={() => setDrawerOpen(true)} style={styles.titlePill}>
                <Text
                  maxFontSizeMultiplier={1.18}
                  style={[styles.titleText, { color: theme.text }]}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {currentBook ? `${currentBook.name_zh} 第${chapter}章` : '微圣经'}
                </Text>
                <Ionicons name="chevron-down" size={15} color={theme.textSecondary} />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={goNextChapter}
                disabled={bookIndex === 66 && chapter === (currentBook?.chapter_count ?? 22)}
                style={[
                  styles.stepArrowBtn,
                  { opacity: bookIndex === 66 && chapter === (currentBook?.chapter_count ?? 22) ? 0.25 : 1 },
                ]}
                accessibilityLabel="下一章"
              >
                <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              onPress={() => navigation.navigate('Search')}
              style={styles.topTextBtn}
              accessibilityLabel="搜索经文和注解"
            >
              <Text maxFontSizeMultiplier={1.18} numberOfLines={1} style={[styles.topActionText, { color: theme.text }]}>
                搜索
              </Text>
            </TouchableOpacity>
          </View>

          {isCompareActive && (
            <View
              style={[
                styles.compareBanner,
                { backgroundColor: theme.surfaceElevated, borderBottomColor: theme.divider },
              ]}
            >
              <Text style={[styles.compareBannerText, { color: theme.textSecondary }]} numberOfLines={1}>
                对照：
                {[
                  ...appearance.enabledVersions.map((v) => VERSION_META_MAP[v].shortName),
                  ...(appearance.showOriginalDictCompare ? ['原文编号'] : []),
                ].join(' + ')}
              </Text>
              <TouchableOpacity
                onPress={resetCompareMode}
                style={[styles.resetCompareBtn, { backgroundColor: theme.accentSoft }]}
              >
                <Text style={[styles.resetCompareText, { color: theme.accent }]}>恢复单译本</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}

      {/* Single persistent AudioPlayerBar: stays mounted across full-screen <-> chrome transitions so TTS never stops */}
      {!multiSelect && (
        <AudioPlayerBar
          visible={playerOpen}
          chromeVisible={chromeVisible}
          book={currentBook}
          chapter={chapter}
          verses={bundle?.verses ?? []}
          primaryVersion={primaryVersion}
          extraTranslations={bundle?.extraTranslations ?? {}}
          isSpeaking={isSpeaking}
          speakingSection={speakingSection}
          speechRate={speechRate}
          repeatMode={repeatMode}
          speakTrigger={speakTrigger}
          theme={theme}
          onStateChange={setSpeechState}
          onRevealChrome={() => {
            setChromeVisible(true);
            setPlayerOpen(true);
          }}
          onPrevChapter={goPrevChapter}
          onNextChapter={goNextChapter}
          onClose={() => setPlayerOpen(false)}
          onNotify={setToast}
        />
      )}

      {(chromeVisible || multiSelect) && (
        <View style={styles.bottomOverlay}>
          {/* Douyin-style Text-Only Bottom Navigation Bar (NO icons, large crisp text!) */}
          {multiSelect ? (
            <View
              style={[
                styles.bottomBar,
                {
                  paddingBottom: Math.max(insets.bottom, 10),
                  backgroundColor: theme.surface,
                  borderTopColor: theme.divider,
                },
              ]}
            >
              <TouchableOpacity
                onPress={() => {
                  handleCopyVerses(selectedVersesList);
                  setMultiSelect(false);
                  setSelectedKeys(new Set());
                }}
                style={styles.textNavBtn}
              >
                <Text style={[styles.textNavLabel, { color: theme.accent, fontWeight: '700' }]}>
                  复制({selectedKeys.size})
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={async () => {
                  for (const v of selectedVersesList) {
                    await userDbDriver.addBookmark({
                      book_index: v.book_index,
                      chapter: v.chapter,
                      section: v.section,
                      flag: v.flag,
                      content: v.content,
                      time: new Date().toISOString(),
                      version: 'rcuv',
                    });
                  }
                  bumpUserDataRev();
                  setToast(`已收藏 ${selectedVersesList.length} 节经文`);
                  setMultiSelect(false);
                  setSelectedKeys(new Set());
                }}
                style={styles.textNavBtn}
              >
                <Text style={[styles.textNavLabel, { color: theme.accent, fontWeight: '700' }]}>收藏</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  handleShareVerses(selectedVersesList);
                  setMultiSelect(false);
                  setSelectedKeys(new Set());
                }}
                style={styles.textNavBtn}
              >
                <Text style={[styles.textNavLabel, { color: theme.accent, fontWeight: '700' }]}>分享</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  setMultiSelect(false);
                  setSelectedKeys(new Set());
                }}
                style={styles.textNavBtn}
              >
                <Text style={[styles.textNavLabel, { color: theme.textSecondary }]}>完成</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View
              style={[
                styles.bottomBar,
                {
                  paddingBottom: Math.max(insets.bottom, 10),
                  backgroundColor: theme.surface,
                  borderTopColor: theme.divider,
                },
              ]}
            >
              <TouchableOpacity onPress={() => navigation.navigate('ReadingPlan')} style={styles.textNavBtn}>
                <Text maxFontSizeMultiplier={1.18} numberOfLines={1} style={[styles.textNavLabel, { color: theme.text }]}>
                  计划
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  if (!playerOpen && !isSpeaking) {
                    setPlayerOpen(true);
                    setSpeakTrigger({ section: speakingSection ?? 1, nonce: Date.now() });
                  } else {
                    setPlayerOpen((v) => !v);
                  }
                }}
                style={styles.textNavBtn}
              >
                <Text
                  maxFontSizeMultiplier={1.18}
                  numberOfLines={1}
                  style={[
                    styles.textNavLabel,
                    {
                      color: playerOpen || isSpeaking ? theme.accent : theme.text,
                      fontWeight: playerOpen || isSpeaking ? '800' : '600',
                    },
                  ]}
                >
                  朗读
                </Text>
                {(playerOpen || isSpeaking) && <View style={[styles.activeUnderline, { backgroundColor: theme.accent }]} />}
              </TouchableOpacity>

              <TouchableOpacity onPress={() => setAppearanceOpen(true)} style={styles.textNavBtn}>
                <Text maxFontSizeMultiplier={1.18} numberOfLines={1} style={[styles.textNavLabel, { color: theme.text }]}>
                  排版
                </Text>
              </TouchableOpacity>

              <TouchableOpacity onPress={() => setCompareOpen(true)} style={styles.textNavBtn}>
                <Text
                  maxFontSizeMultiplier={1.18}
                  numberOfLines={1}
                  style={[
                    styles.textNavLabel,
                    {
                      color: isCompareActive ? theme.accent : theme.text,
                      fontWeight: isCompareActive ? '800' : '600',
                    },
                  ]}
                >
                  译本
                </Text>
                {isCompareActive && <View style={[styles.activeUnderline, { backgroundColor: theme.accent }]} />}
              </TouchableOpacity>

              <TouchableOpacity onPress={() => navigation.navigate('More')} style={styles.textNavBtn}>
                <Text maxFontSizeMultiplier={1.18} numberOfLines={1} style={[styles.textNavLabel, { color: theme.text }]}>
                  更多
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}

      {/* Drawers & Sheets */}
      <BookDrawerModal
        visible={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        books={books}
        currentBookIndex={bookIndex}
        currentChapter={chapter}
        userDataRev={userDataRev}
        theme={theme}
        onSelectChapter={(b, c, s) => navigateTo(b, c, s ?? null)}
        onDataChanged={bumpUserDataRev}
      />

      <AppearanceSheet
        visible={appearanceOpen}
        onClose={() => setAppearanceOpen(false)}
        appearance={appearance}
        theme={theme}
        onUpdate={updateAppearance}
        onSelectTheme={setTheme}
      />

      <VersionCompareSheet
        visible={compareOpen}
        onClose={() => setCompareOpen(false)}
        enabledVersions={appearance.enabledVersions}
        showOriginalDictCompare={appearance.showOriginalDictCompare}
        theme={theme}
        onSelectSingleVersion={selectSingleVersion}
        onToggleVersion={toggleVersion}
        onToggleOriginalDict={(v) => updateAppearance({ showOriginalDictCompare: v })}
        onNotify={setToast}
      />

      <VerseActionSheet
        verse={activeVerse}
        book={currentBook}
        footnoteCount={activeVerseFootnotes.length}
        isBookmarked={activeVerse ? bookmarkedKeys.has(verseKey(activeVerse)) : false}
        showOriginalDictCompare={appearance.showOriginalDictCompare}
        theme={theme}
        onClose={() => setActiveVerse(null)}
        onViewFootnotes={() => activeVerse && openAllFootnotesForVerse(activeVerse)}
        onSpeakFromHere={() => {
          if (!activeVerse) return;
          setPlayerOpen(true);
          setChromeVisible(false);
          setSpeakTrigger({ section: activeVerse.section, nonce: Date.now() });
        }}
        onStartMultiSelect={() => {
          if (activeVerse) {
            setMultiSelect(true);
            setSelectedKeys(new Set([verseKey(activeVerse)]));
          }
        }}
        onCopy={() => activeVerse && handleCopyVerses([activeVerse])}
        onEditEmphasis={() => {
          if (!activeVerse) return;
          navigation.navigate('EmphasisEditor', {
            bookIndex: activeVerse.book_index,
            chapter: activeVerse.chapter,
            section: activeVerse.section,
            flag: activeVerse.flag,
            content: activeVerse.content,
            version: 'rcuv',
          });
        }}
        onAddNote={() => {
          if (!activeVerse) return;
          navigation.navigate('Notes', {
            createFor: {
              bookIndex: activeVerse.book_index,
              chapter: activeVerse.chapter,
              section: activeVerse.section,
              flag: activeVerse.flag,
              verseText: activeVerse.content,
              version: 'rcuv',
            },
          });
        }}
        onToggleBookmark={() => activeVerse && handleToggleBookmark(activeVerse)}
        onToggleOriginalDict={() =>
          updateAppearance({ showOriginalDictCompare: !appearance.showOriginalDictCompare })
        }
        onOpenOriginalStudy={() => {
          if (!activeVerse) return;
          navigation.navigate('OriginalStudy', {
            bookIndex: activeVerse.book_index,
            chapter: activeVerse.chapter,
            section: activeVerse.section,
          });
        }}
        onShare={() => activeVerse && handleShareVerses([activeVerse])}
      />

      <FootnoteBeadSheet
        content={studySheet}
        books={books}
        theme={theme}
        onClose={() => setStudySheet(null)}
        onJumpToRef={(b, c, s) => navigateTo(b, c, s)}
        onOpenOriginalStudy={(b, c, s, sn) =>
          navigation.navigate('OriginalStudy', { bookIndex: b, chapter: c, section: s, initialStrong: sn })
        }
        onNotify={setToast}
      />

      <UpdateModal
        visible={!!updateInfo}
        update={updateInfo}
        theme={theme}
        onClose={() => setUpdateInfo(null)}
        onSkipVersion={() => {
          if (updateInfo) dismissUpdateVersion(updateInfo.versionCode);
        }}
        onNotify={setToast}
      />

      <ToastBanner message={toast} onDismiss={() => setToast(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  immersiveCaptionBar: {
    paddingHorizontal: 18,
    paddingBottom: 4,
    alignItems: 'center',
  },
  immersiveCaptionText: {
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: 0.5,
  },
  topOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 30,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  topTextBtn: {
    paddingHorizontal: 6,
    paddingVertical: 6,
    flexShrink: 0,
  },
  topActionText: {
    fontSize: 15,
    fontWeight: '600',
    includeFontPadding: false,
  },
  topCenterNav: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 4,
  },
  stepArrowBtn: {
    paddingHorizontal: 6,
    paddingVertical: 6,
    flexShrink: 0,
  },
  titlePill: {
    flexShrink: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 4,
    paddingVertical: 6,
  },
  titleText: {
    fontSize: 16,
    fontWeight: '700',
    flexShrink: 1,
    includeFontPadding: false,
  },
  compareBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  compareBannerText: {
    fontSize: 12,
    flex: 1,
    paddingRight: 10,
  },
  resetCompareBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  resetCompareText: {
    fontSize: 12,
    fontWeight: '700',
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
  },
  listContent: {
    ...Platform.select({
      web: {
        maxWidth: 660,
        width: '100%',
        alignSelf: 'center',
      },
      default: {},
    }),
  },
  optionalHeader: {
    paddingHorizontal: 22,
    paddingVertical: 12,
    marginBottom: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  topicInline: {
    fontSize: 14,
    lineHeight: 22,
  },
  introBlock: {
    marginTop: 8,
    gap: 6,
  },
  introLine: {
    fontSize: 14,
    lineHeight: 22,
  },
  chapterFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 24,
    paddingBottom: 14,
    gap: 14,
  },
  navChapterBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  navChapterText: {
    fontSize: 15,
    fontWeight: '600',
  },
  bottomOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 30,
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingTop: 11,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  textNavBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    position: 'relative',
  },
  textNavLabel: {
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: 0.5,
    includeFontPadding: false,
  },
  activeUnderline: {
    marginTop: 4,
    width: 18,
    height: 2.5,
    borderRadius: 2,
  },
});
