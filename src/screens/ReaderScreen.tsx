import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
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
import { VerseActionSheet } from '../components/VerseActionSheet';
import { VerseRow } from '../components/VerseRow';
import { VersionCompareSheet } from '../components/VersionCompareSheet';
import { THEMES } from '../constants/themes';
import { VERSION_META_MAP } from '../constants/versions';
import { getChapterBundle, getLexiconEntry, userDbDriver } from '../db/bibleRepo';
import { RootStackParamList } from '../navigation/types';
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

  // Modals & sheets
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [playerOpen, setPlayerOpen] = useState(false);
  const [studySheet, setStudySheet] = useState<StudySheetContent | null>(null);
  const [activeVerse, setActiveVerse] = useState<RecoveryVerse | null>(null);
  const [toast, setToast] = useState<string | null>(null);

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

        // Save history entry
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
              version: 'rcuv',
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
        }, 120);
        setTimeout(() => setHighlightedSection(null), 2600);
      }
      clearTargetSection();
    } else if (!loading && bundle && !targetSection) {
      listRef.current?.scrollToOffset({ offset: 0, animated: false });
    }
  }, [loading, bundle, targetSection, clearTargetSection]);

  // Pre-group footnotes, beads, outlines, emphases by verse key for O(1) lookup per row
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
    const lines = versesToFormat.map(
      (v) =>
        `${bundle.book.abbr_zh}${v.chapter}:${v.section}${v.flag === 1 ? '上' : v.flag === 2 ? '下' : ''} ${v.content}`
    );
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

  const handlePressVerse = (v: RecoveryVerse) => {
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
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    setActiveVerse(v);
  };

  const selectedVersesList = useMemo(() => {
    if (!bundle || selectedKeys.size === 0) return [];
    return bundle.verses.filter((v) => selectedKeys.has(verseKey(v)));
  }, [bundle, selectedKeys]);

  const currentBook = bundle?.book ?? books.find((b) => b.id === bookIndex);
  const isCompareActive = appearance.enabledVersions.length > 1 || appearance.showOriginalDictCompare;

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      {/* Top Navigation Bar */}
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
          style={styles.topIconBtn}
          accessibilityLabel="打开书卷目录"
        >
          <Ionicons name="menu" size={22} color={theme.text} />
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
            <Text style={[styles.titleText, { color: theme.text }]} numberOfLines={1}>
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
          style={styles.topIconBtn}
          accessibilityLabel="搜索经文和注解"
        >
          <Ionicons name="search" size={20} color={theme.text} />
        </TouchableOpacity>
      </View>

      {/* Active Compare Mode Indicator Banner (one-tap return to clean single-version view) */}
      {isCompareActive && (
        <View style={[styles.compareBanner, { backgroundColor: theme.surfaceElevated, borderBottomColor: theme.divider }]}>
          <Text style={[styles.compareBannerText, { color: theme.textSecondary }]} numberOfLines={1}>
            对照模式：
            {[
              ...appearance.enabledVersions.map((v) => VERSION_META_MAP[v].shortName),
              ...(appearance.showOriginalDictCompare ? ['原文编号'] : []),
            ].join(' + ')}
          </Text>
          <TouchableOpacity onPress={resetCompareMode} style={[styles.resetCompareBtn, { backgroundColor: theme.accentSoft }]}>
            <Text style={[styles.resetCompareText, { color: theme.accent }]}>恢复单译本</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Main Scripture Reader Content */}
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
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          onScrollToIndexFailed={(info) => {
            const offset = Math.max(0, info.averageItemLength * info.index);
            listRef.current?.scrollToOffset({ offset, animated: true });
            setTimeout(() => {
              listRef.current?.scrollToIndex({ index: info.index, animated: true, viewPosition: 0.2 });
            }, 180);
          }}
          ListHeaderComponent={
            <View style={[styles.chapterHeader, { borderBottomColor: theme.divider }]}>
              <View style={styles.chapterTitleRow}>
                <Text style={[styles.chapterBigTitle, { color: theme.text }]}>
                  {bundle.book.name_zh} · 第{bundle.chapter}章
                </Text>
                <View style={styles.chapterMetaActions}>
                  <TouchableOpacity
                    onPress={() => navigation.navigate('BookInfo', { bookIndex: bundle.book.id, initialTab: 'intro' })}
                    style={styles.metaLink}
                  >
                    <Text style={[styles.metaChipText, { color: theme.textSecondary }]}>书介</Text>
                  </TouchableOpacity>
                  <Text style={{ color: theme.divider }}>|</Text>
                  <TouchableOpacity
                    onPress={() => navigation.navigate('BookInfo', { bookIndex: bundle.book.id, initialTab: 'outline' })}
                    style={styles.metaLink}
                  >
                    <Text style={[styles.metaChipText, { color: theme.textSecondary }]}>纲目</Text>
                  </TouchableOpacity>
                </View>
              </View>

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
                onPressVerse={() => handlePressVerse(item)}
                onLongPressVerse={() => {
                  setMultiSelect(true);
                  setSelectedKeys(new Set([k]));
                }}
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
                    opacity: bookIndex === 1 && chapter === 1 ? 0.4 : 1,
                  },
                ]}
              >
                <Ionicons name="chevron-back" size={18} color={theme.text} />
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
                    opacity: bookIndex === 66 && chapter === (currentBook?.chapter_count ?? 22) ? 0.4 : 1,
                  },
                ]}
              >
                <Text style={[styles.navChapterText, { color: theme.text }]}>下一章</Text>
                <Ionicons name="chevron-forward" size={18} color={theme.text} />
              </TouchableOpacity>
            </View>
          }
        />
      )}

      {/* Audio TTS Player Bar */}
      <AudioPlayerBar
        visible={playerOpen}
        book={currentBook}
        chapter={chapter}
        verses={bundle?.verses ?? []}
        isSpeaking={isSpeaking}
        speakingSection={speakingSection}
        speechRate={speechRate}
        repeatMode={repeatMode}
        theme={theme}
        onStateChange={setSpeechState}
        onPrevChapter={goPrevChapter}
        onNextChapter={goNextChapter}
        onClose={() => setPlayerOpen(false)}
        onNotify={setToast}
      />

      {/* Multi-select action bar OR Normal Bottom Toolbar */}
      {multiSelect ? (
        <View
          style={[
            styles.bottomBar,
            {
              paddingBottom: Math.max(insets.bottom, 8),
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
            style={styles.toolBtn}
          >
            <Ionicons name="copy-outline" size={20} color={theme.accent} />
            <Text style={[styles.toolLabel, { color: theme.accent }]}>复制 ({selectedKeys.size})</Text>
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
            style={styles.toolBtn}
          >
            <Ionicons name="bookmark-outline" size={20} color={theme.accent} />
            <Text style={[styles.toolLabel, { color: theme.accent }]}>收藏</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              handleShareVerses(selectedVersesList);
              setMultiSelect(false);
              setSelectedKeys(new Set());
            }}
            style={styles.toolBtn}
          >
            <Ionicons name="share-social-outline" size={20} color={theme.accent} />
            <Text style={[styles.toolLabel, { color: theme.accent }]}>分享</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              setMultiSelect(false);
              setSelectedKeys(new Set());
            }}
            style={styles.toolBtn}
          >
            <Ionicons name="close-circle-outline" size={20} color={theme.textSecondary} />
            <Text style={[styles.toolLabel, { color: theme.textSecondary }]}>完成</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View
          style={[
            styles.bottomBar,
            {
              paddingBottom: Math.max(insets.bottom, 8),
              backgroundColor: theme.surface,
              borderTopColor: theme.divider,
            },
          ]}
        >
          <TouchableOpacity onPress={() => navigation.navigate('ReadingPlan')} style={styles.toolBtn}>
            <Ionicons name="calendar-outline" size={21} color={theme.textSecondary} />
            <Text style={[styles.toolLabel, { color: theme.textSecondary }]}>读经计划</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => setPlayerOpen((v) => !v)} style={styles.toolBtn}>
            <Ionicons
              name={playerOpen || isSpeaking ? 'volume-high' : 'volume-medium-outline'}
              size={21}
              color={playerOpen || isSpeaking ? theme.accent : theme.textSecondary}
            />
            <Text style={[styles.toolLabel, { color: playerOpen || isSpeaking ? theme.accent : theme.textSecondary }]}>
              朗读
            </Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => setAppearanceOpen(true)} style={styles.toolBtn}>
            <Ionicons name="text-outline" size={21} color={theme.textSecondary} />
            <Text style={[styles.toolLabel, { color: theme.textSecondary }]}>排版</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => setCompareOpen(true)} style={styles.toolBtn}>
            <Ionicons
              name="albums-outline"
              size={21}
              color={appearance.enabledVersions.length > 1 || appearance.showOriginalDictCompare ? theme.accent : theme.textSecondary}
            />
            <Text
              style={[
                styles.toolLabel,
                {
                  color:
                    appearance.enabledVersions.length > 1 || appearance.showOriginalDictCompare
                      ? theme.accent
                      : theme.textSecondary,
                },
              ]}
            >
              译本
            </Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => navigation.navigate('More')} style={styles.toolBtn}>
            <Ionicons name="ellipsis-horizontal-circle-outline" size={21} color={theme.textSecondary} />
            <Text style={[styles.toolLabel, { color: theme.textSecondary }]}>更多</Text>
          </TouchableOpacity>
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
        isBookmarked={activeVerse ? bookmarkedKeys.has(verseKey(activeVerse)) : false}
        showOriginalDictCompare={appearance.showOriginalDictCompare}
        theme={theme}
        onClose={() => setActiveVerse(null)}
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

      <ToastBanner message={toast} onDismiss={() => setToast(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  topIconBtn: {
    width: 38,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  topCenterNav: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  stepArrowBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  titlePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
  },
  titleText: {
    fontSize: 16,
    fontWeight: '700',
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
    paddingBottom: 36,
    ...Platform.select({
      web: {
        maxWidth: 660,
        width: '100%',
        alignSelf: 'center',
      },
      default: {},
    }),
  },
  chapterHeader: {
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 14,
    marginBottom: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  chapterTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  chapterBigTitle: {
    fontSize: 21,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  chapterMetaActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  metaLink: {
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  metaChipText: {
    fontSize: 13,
    fontWeight: '500',
  },
  topicInline: {
    fontSize: 13,
    lineHeight: 21,
    marginTop: 10,
  },
  introBlock: {
    marginTop: 10,
    gap: 6,
  },
  introLine: {
    fontSize: 13,
    lineHeight: 21,
  },
  chapterFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 24,
    paddingBottom: 12,
    gap: 14,
  },
  navChapterBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  navChapterText: {
    fontSize: 14,
    fontWeight: '600',
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  toolBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingVertical: 2,
    gap: 3,
  },
  toolLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
});
