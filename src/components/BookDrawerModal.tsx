import React, { useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ThemePalette } from '../constants/themes';
import { userDbDriver } from '../db/bibleRepo';
import { BookInfo, BookmarkRecord, HistoryRecord } from '../types/bible';
import { formatRelativeTime } from '../utils/textHelpers';
import { BottomSheetModal } from './BottomSheetModal';

interface BookDrawerModalProps {
  visible: boolean;
  onClose: () => void;
  books: BookInfo[];
  currentBookIndex: number;
  currentChapter: number;
  userDataRev: number;
  theme: ThemePalette;
  onSelectChapter: (bookIndex: number, chapter: number, section?: number) => void;
  onDataChanged: () => void;
}

type DrawerTab = 'books' | 'bookmarks' | 'history';

export function BookDrawerModal({
  visible,
  onClose,
  books,
  currentBookIndex,
  currentChapter,
  userDataRev,
  theme,
  onSelectChapter,
  onDataChanged,
}: BookDrawerModalProps) {
  const [tab, setTab] = useState<DrawerTab>('books');
  const [testament, setTestament] = useState<0 | 1>(currentBookIndex <= 39 ? 0 : 1);
  const [selectedBookId, setSelectedBookId] = useState<number>(currentBookIndex);
  const [bookmarks, setBookmarks] = useState<BookmarkRecord[]>([]);
  const [history, setHistory] = useState<HistoryRecord[]>([]);

  useEffect(() => {
    if (visible) {
      setSelectedBookId(currentBookIndex);
      setTestament(currentBookIndex <= 39 ? 0 : 1);
      userDbDriver.getBookmarks().then(setBookmarks).catch(() => {});
      userDbDriver.getHistory(80).then(setHistory).catch(() => {});
    }
  }, [visible, currentBookIndex, userDataRev]);

  const filteredBooks = books.filter((b) => b.testament === testament);
  const selectedBook = books.find((b) => b.id === selectedBookId) ?? filteredBooks[0];
  const bookMap = new Map(books.map((b) => [b.id, b]));

  const handleDeleteBookmark = async (id: number) => {
    await userDbDriver.removeBookmark(id);
    setBookmarks((prev) => prev.filter((b) => b._id !== id));
    onDataChanged();
  };

  const handleClearHistory = () => {
    const doClear = async () => {
      await userDbDriver.clearHistory();
      setHistory([]);
      onDataChanged();
    };
    if (Platform.OS === 'web') {
      doClear();
      return;
    }
    Alert.alert('清空历史', '是否要清空所有历史?', [
      { text: '取消', style: 'cancel' },
      { text: '清空', style: 'destructive', onPress: doClear },
    ]);
  };

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      theme={theme}
      maxHeightRatio={0.86}
      scrollable={false}
      title="经卷目录"
      headerRight={
        tab === 'history' && history.length > 0 ? (
          <TouchableOpacity onPress={handleClearHistory} style={[styles.clearBtn, { backgroundColor: theme.accentSoft }]}>
            <Text maxFontSizeMultiplier={1.2} style={[styles.clearBtnText, { color: theme.accent }]}>
              清空
            </Text>
          </TouchableOpacity>
        ) : undefined
      }
    >
      {/* Top 3-way Segment: 书卷 | 收藏 | 历史 */}
      <View style={[styles.segmentWrap, { backgroundColor: theme.segmentBg }]}>
        {(
          [
            { id: 'books', label: '书卷' },
            { id: 'bookmarks', label: `收藏(${bookmarks.length})` },
            { id: 'history', label: '历史' },
          ] as { id: DrawerTab; label: string }[]
        ).map((item) => {
          const active = tab === item.id;
          return (
            <TouchableOpacity
              key={item.id}
              onPress={() => setTab(item.id)}
              style={[styles.segmentBtn, active && { backgroundColor: theme.segmentActiveBg }]}
            >
              <Text
                maxFontSizeMultiplier={1.15}
                numberOfLines={1}
                style={[styles.segmentText, { color: active ? theme.accent : theme.textSecondary }]}
              >
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {tab === 'books' && (
        <View style={styles.booksBody}>
          {/* OT / NT Switch */}
          <View style={styles.testamentRow}>
            {(
              [
                { val: 0, label: '旧约 (39卷)' },
                { val: 1, label: '新约 (27卷)' },
              ] as const
            ).map((t) => {
              const active = testament === t.val;
              return (
                <TouchableOpacity
                  key={t.val}
                  onPress={() => {
                    setTestament(t.val);
                    const first = books.find((b) => b.testament === t.val);
                    if (first) setSelectedBookId(first.id);
                  }}
                  style={[
                    styles.testamentChip,
                    {
                      backgroundColor: active ? theme.accent : theme.surfaceElevated,
                      borderColor: active ? theme.accent : theme.cardBorder,
                    },
                  ]}
                >
                  <Text
                    maxFontSizeMultiplier={1.15}
                    numberOfLines={1}
                    style={[styles.testamentText, { color: active ? theme.accentText : theme.text }]}
                  >
                    {t.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Strict 46% / 54% split columns wrapped in explicit flex Views so FlatList never steals width */}
          <View style={[styles.splitPane, { borderTopColor: theme.divider }]}>
            <View style={[styles.bookColWrap, { borderRightColor: theme.divider }]}>
              <FlatList
                data={filteredBooks}
                keyExtractor={(item) => String(item.id)}
                showsVerticalScrollIndicator={false}
                renderItem={({ item }) => {
                  const active = item.id === selectedBook?.id;
                  return (
                    <TouchableOpacity
                      onPress={() => setSelectedBookId(item.id)}
                      style={[
                        styles.bookItem,
                        active && { backgroundColor: theme.accentSoft },
                      ]}
                    >
                      <Text
                        maxFontSizeMultiplier={1.2}
                        style={[
                          styles.bookItemName,
                          { color: active ? theme.accent : theme.text, fontWeight: active ? '700' : '500' },
                        ]}
                        numberOfLines={1}
                        ellipsizeMode="tail"
                      >
                        {item.name_zh}
                      </Text>
                      <Text
                        maxFontSizeMultiplier={1.1}
                        numberOfLines={1}
                        style={[styles.bookItemMeta, { color: theme.textMuted }]}
                      >
                        {item.chapter_count}
                      </Text>
                    </TouchableOpacity>
                  );
                }}
              />
            </View>

            <View style={styles.chapColWrap}>
              <ScrollView contentContainerStyle={styles.chapGrid} showsVerticalScrollIndicator={false}>
                {selectedBook && (
                  <Text
                    maxFontSizeMultiplier={1.2}
                    numberOfLines={1}
                    style={[styles.selectedBookBanner, { color: theme.textSecondary }]}
                  >
                    {selectedBook.name_zh}（共{selectedBook.chapter_count}章）
                  </Text>
                )}
                <View style={styles.chapButtonsWrap}>
                  {selectedBook &&
                    Array.from({ length: selectedBook.chapter_count }, (_, idx) => idx + 1).map((chap) => {
                      const isCurrent = selectedBook.id === currentBookIndex && chap === currentChapter;
                      return (
                        <TouchableOpacity
                          key={chap}
                          onPress={() => {
                            onClose();
                            onSelectChapter(selectedBook.id, chap);
                          }}
                          style={[
                            styles.chapBtn,
                            {
                              backgroundColor: isCurrent ? theme.accent : theme.surfaceElevated,
                              borderColor: isCurrent ? theme.accent : theme.cardBorder,
                            },
                          ]}
                        >
                          <Text
                            maxFontSizeMultiplier={1.2}
                            numberOfLines={1}
                            style={[
                              styles.chapBtnText,
                              { color: isCurrent ? theme.accentText : theme.text },
                            ]}
                          >
                            {chap}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                </View>
              </ScrollView>
            </View>
          </View>
        </View>
      )}

      {tab === 'bookmarks' && (
        <FlatList
          data={bookmarks}
          keyExtractor={(item) => String(item._id)}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="bookmark-outline" size={38} color={theme.textMuted} />
              <Text maxFontSizeMultiplier={1.2} style={[styles.emptyText, { color: theme.textMuted }]}>
                无收藏
              </Text>
              <Text maxFontSizeMultiplier={1.2} style={[styles.emptySub, { color: theme.textMuted }]}>
                点击节号或长按经文即可添加至收藏夹
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const b = bookMap.get(item.book_index);
            return (
              <TouchableOpacity
                onPress={() => {
                  onClose();
                  onSelectChapter(item.book_index, item.chapter, item.section);
                }}
                style={[styles.recordRow, { backgroundColor: theme.surfaceElevated, borderColor: theme.cardBorder }]}
              >
                <View style={{ flex: 1 }}>
                  <View style={styles.recordHeader}>
                    <Text maxFontSizeMultiplier={1.2} style={[styles.recordRef, { color: theme.accent }]}>
                      {b?.name_zh ?? `书卷${item.book_index}`} {item.chapter}:{item.section}
                    </Text>
                    <Text maxFontSizeMultiplier={1.15} style={[styles.recordTime, { color: theme.textMuted }]}>
                      {formatRelativeTime(item.time)}
                    </Text>
                  </View>
                  <Text maxFontSizeMultiplier={1.2} style={[styles.recordExcerpt, { color: theme.text }]} numberOfLines={2}>
                    {item.content}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => handleDeleteBookmark(item._id)} style={styles.delIconBtn} hitSlop={8}>
                  <Ionicons name="trash-outline" size={18} color={theme.textMuted} />
                </TouchableOpacity>
              </TouchableOpacity>
            );
          }}
        />
      )}

      {tab === 'history' && (
        <FlatList
          data={history}
          keyExtractor={(item) => String(item._id)}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="time-outline" size={38} color={theme.textMuted} />
              <Text maxFontSizeMultiplier={1.2} style={[styles.emptyText, { color: theme.textMuted }]}>
                无阅读历史
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const b = bookMap.get(item.book_index);
            return (
              <TouchableOpacity
                onPress={() => {
                  onClose();
                  onSelectChapter(item.book_index, item.chapter, item.section);
                }}
                style={[styles.recordRow, { backgroundColor: theme.surfaceElevated, borderColor: theme.cardBorder }]}
              >
                <View style={{ flex: 1 }}>
                  <View style={styles.recordHeader}>
                    <Text maxFontSizeMultiplier={1.2} style={[styles.recordRef, { color: theme.text }]}>
                      {b?.name_zh ?? `书卷${item.book_index}`} 第{item.chapter}章
                    </Text>
                    <Text maxFontSizeMultiplier={1.15} style={[styles.recordTime, { color: theme.textMuted }]}>
                      {formatRelativeTime(item.time)}
                    </Text>
                  </View>
                  {item.content ? (
                    <Text maxFontSizeMultiplier={1.2} style={[styles.recordExcerpt, { color: theme.textSecondary }]} numberOfLines={1}>
                      {item.content}
                    </Text>
                  ) : null}
                </View>
                <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
              </TouchableOpacity>
            );
          }}
        />
      )}
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  clearBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  clearBtnText: {
    fontSize: 13,
    fontWeight: '600',
    includeFontPadding: false,
  },
  segmentWrap: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 10,
    marginBottom: 10,
    padding: 3,
    borderRadius: 10,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 4,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentText: {
    fontSize: 14,
    fontWeight: '600',
    includeFontPadding: false,
  },
  booksBody: {
    flex: 1,
  },
  testamentRow: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  testamentChip: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  testamentText: {
    fontSize: 14,
    fontWeight: '600',
    includeFontPadding: false,
  },
  splitPane: {
    flex: 1,
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  bookColWrap: {
    flex: 1,
    minWidth: 0,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  bookItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 6,
  },
  bookItemName: {
    fontSize: 15,
    flex: 1,
    includeFontPadding: false,
  },
  bookItemMeta: {
    fontSize: 12,
    includeFontPadding: false,
  },
  chapColWrap: {
    flex: 1.15,
    minWidth: 0,
  },
  chapGrid: {
    padding: 12,
    paddingBottom: 24,
  },
  selectedBookBanner: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 10,
    includeFontPadding: false,
  },
  chapButtonsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chapBtn: {
    width: '30%',
    minHeight: 46,
    paddingVertical: 10,
    paddingHorizontal: 2,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chapBtnText: {
    fontSize: 16,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  listContent: {
    padding: 16,
    gap: 10,
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 64,
    gap: 8,
  },
  emptyText: {
    fontSize: 15,
    fontWeight: '600',
  },
  emptySub: {
    fontSize: 12,
    textAlign: 'center',
  },
  recordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  recordHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  recordRef: {
    fontSize: 14,
    fontWeight: '700',
  },
  recordTime: {
    fontSize: 11,
  },
  recordExcerpt: {
    fontSize: 13,
    lineHeight: 19,
  },
  delIconBtn: {
    padding: 6,
  },
});
