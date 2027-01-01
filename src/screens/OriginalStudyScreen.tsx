import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { BottomSheetModal } from '../components/BottomSheetModal';
import { THEMES } from '../constants/themes';
import {
  getLexiconEntry,
  getOriginalParsing,
  getRelatedVersesByStrong,
  searchOriginalLexicon,
} from '../db/bibleRepo';
import { RootStackParamList } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';
import { LexiconEntry, OriginalWordParsing, RelatedVerseResult } from '../types/bible';
import { parseFhlInlineText } from '../utils/textHelpers';

type Props = NativeStackScreenProps<RootStackParamList, 'OriginalStudy'>;

function FhlInlineText({
  text,
  testament,
  color,
  fontSize = 13,
}: {
  text: string | null | undefined;
  testament: 0 | 1;
  color: string;
  fontSize?: number;
}) {
  const runs = useMemo(() => parseFhlInlineText(text, testament), [text, testament]);
  if (runs.length === 0) return null;
  return (
    <Text style={{ color, fontSize, lineHeight: fontSize * 1.55 }}>
      {runs.map((r, idx) => (
        <Text
          key={idx}
          style={
            r.font === 'hebrew'
              ? { fontFamily: 'cobsh', fontSize: fontSize + 5 }
              : r.font === 'greek'
                ? { fontFamily: 'cobsg', fontSize: fontSize + 3 }
                : undefined
          }
        >
          {r.text}
        </Text>
      ))}
    </Text>
  );
}

export function OriginalStudyScreen({ route, navigation }: Props) {
  const insets = useSafeAreaInsets();
  const books = useAppStore((s) => s.books);
  const appearance = useAppStore((s) => s.appearance);
  const navigateTo = useAppStore((s) => s.navigateTo);
  const theme = THEMES[appearance.theme];

  const [tab, setTab] = useState<'parsing' | 'lexicon'>('parsing');
  const [bookIndex, setBookIndex] = useState(route.params.bookIndex);
  const [chapter, setChapter] = useState(route.params.chapter);
  const [section, setSection] = useState(route.params.section);

  const [loading, setLoading] = useState(true);
  const [words, setWords] = useState<OriginalWordParsing[]>([]);
  const [selectedWord, setSelectedWord] = useState<OriginalWordParsing | null>(null);
  const [lexiconModal, setLexiconModal] = useState<{
    testament: 0 | 1;
    sn: string;
    entry: LexiconEntry | null;
    related: RelatedVerseResult[];
    loadingRelated: boolean;
  } | null>(null);

  // Lexicon Search tab state
  const [lexQuery, setLexQuery] = useState('');
  const [lexResults, setLexResults] = useState<LexiconEntry[]>([]);
  const [lexLoading, setLexLoading] = useState(false);

  const bookMap = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);
  const book = bookMap.get(bookIndex);
  const testament: 0 | 1 = bookIndex <= 39 ? 0 : 1;
  const origFont = testament === 0 ? 'cobsh' : 'cobsg';

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getOriginalParsing(bookIndex, chapter, section)
      .then((res) => {
        if (cancelled) return;
        setWords(res.words);
        const firstReal = res.words.find((w) => w.wid > 0) ?? null;
        setSelectedWord(firstReal);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [bookIndex, chapter, section]);

  useEffect(() => {
    if (route.params.initialStrong) {
      openStrongDetail(route.params.initialStrong.testament, route.params.initialStrong.sn);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openStrongDetail = async (t: 0 | 1, sn: string) => {
    setLexiconModal({ testament: t, sn, entry: null, related: [], loadingRelated: true });
    const [entry, related] = await Promise.all([
      getLexiconEntry(t, sn),
      getRelatedVersesByStrong(t, sn, 60),
    ]);
    setLexiconModal({ testament: t, sn, entry, related, loadingRelated: false });
  };

  const runLexSearch = async (qOverride?: string) => {
    const q = (qOverride ?? lexQuery).trim();
    if (!q) return;
    setLexLoading(true);
    try {
      const rows = await searchOriginalLexicon(q);
      setLexResults(rows);
    } finally {
      setLexLoading(false);
    }
  };

  const headerRow = words.find((w) => w.wid === 0);
  const wordRows = words.filter((w) => w.wid > 0);

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      {/* Top Bar */}
      <View
        style={[
          styles.topBar,
          { paddingTop: Math.max(insets.top, 8), backgroundColor: theme.surface, borderBottomColor: theme.divider },
        ]}
      >
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={22} color={theme.text} />
        </TouchableOpacity>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={[styles.topTitle, { color: theme.text }]}>
            {tab === 'parsing' ? `${book?.name_zh ?? ''} ${chapter}:${section}` : '原文词典查询'}
          </Text>
          <Text style={[styles.topSub, { color: theme.textSecondary }]}>
            {testament === 0 ? '旧约希伯来文 (信望爱)' : '新约希腊文 (信望爱)'}
          </Text>
        </View>
        {tab === 'parsing' ? (
          <View style={styles.verseStepRow}>
            <TouchableOpacity
              onPress={() => setSection((s) => Math.max(1, s - 1))}
              style={styles.stepBtn}
            >
              <Ionicons name="chevron-back" size={20} color={theme.text} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setSection((s) => s + 1)} style={styles.stepBtn}>
              <Ionicons name="chevron-forward" size={20} color={theme.text} />
            </TouchableOpacity>
          </View>
        ) : (
          <View style={{ width: 44 }} />
        )}
      </View>

      {/* Mode Switcher */}
      <View style={[styles.tabBar, { backgroundColor: theme.surface, borderBottomColor: theme.divider }]}>
        <View style={[styles.segment, { backgroundColor: theme.segmentBg }]}>
          <TouchableOpacity
            onPress={() => setTab('parsing')}
            style={[styles.segBtn, tab === 'parsing' && { backgroundColor: theme.segmentActiveBg }]}
          >
            <Text style={[styles.segText, { color: tab === 'parsing' ? theme.accent : theme.textSecondary }]}>
              逐字形态分析
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setTab('lexicon')}
            style={[styles.segBtn, tab === 'lexicon' && { backgroundColor: theme.segmentActiveBg }]}
          >
            <Text style={[styles.segText, { color: tab === 'lexicon' ? theme.accent : theme.textSecondary }]}>
              Strong&apos;s 原文词典搜索
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {tab === 'parsing' ? (
        loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={theme.accent} />
            <Text style={{ color: theme.textSecondary, marginTop: 10 }}>正在加载原文数据…</Text>
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.parsingContent}>
            {/* Full Original Script Card */}
            {headerRow && (
              <View style={[styles.origVerseCard, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
                <Text
                  style={[
                    styles.origFullScript,
                    {
                      color: theme.text,
                      fontFamily: origFont,
                      textAlign: testament === 0 ? 'right' : 'left',
                    },
                  ]}
                >
                  {headerRow.word}
                </Text>
                {headerRow.exp ? (
                  <Text style={[styles.literalTrans, { color: theme.textSecondary, borderTopColor: theme.divider }]}>
                    原文直译：{headerRow.exp}
                  </Text>
                ) : null}
              </View>
            )}

            {/* Word-by-word list */}
            {wordRows.length === 0 ? (
              <View style={styles.center}>
                <Text style={{ color: theme.textSecondary }}>本节暂无逐字分析数据</Text>
              </View>
            ) : (
              wordRows.map((w) => {
                const isSelected = selectedWord?.wid === w.wid;
                const snBadge = w.sn ? `${testament === 0 ? 'H' : 'G'}${w.sn}` : null;
                return (
                  <TouchableOpacity
                    key={w.wid}
                    onPress={() => setSelectedWord(w)}
                    style={[
                      styles.wordCard,
                      {
                        backgroundColor: theme.surface,
                        borderColor: isSelected ? theme.accent : theme.cardBorder,
                        borderWidth: isSelected ? 1.5 : StyleSheet.hairlineWidth,
                      },
                    ]}
                  >
                    <View style={styles.wordTopRow}>
                      <View style={styles.wordLeft}>
                        <Text style={[styles.wordScript, { color: theme.text, fontFamily: origFont }]}>
                          {w.word}
                        </Text>
                        {snBadge && (
                          <TouchableOpacity
                            onPress={() => openStrongDetail(testament, w.sn!)}
                            style={[styles.snPill, { backgroundColor: theme.accentSoft }]}
                          >
                            <Text style={[styles.snText, { color: theme.accent }]}>{snBadge} 词典 ›</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                      <Text style={[styles.wordGloss, { color: theme.text }]} numberOfLines={2}>
                        {w.exp ?? ''}
                      </Text>
                    </View>

                    <View style={styles.metaGrid}>
                      {w.orig ? (
                        <View style={styles.metaRow}>
                          <Text style={[styles.metaLabel, { color: theme.textMuted }]}>原型：</Text>
                          <Text style={[styles.metaOrig, { color: theme.text, fontFamily: origFont }]}>{w.orig}</Text>
                        </View>
                      ) : null}
                      {w.pro ? (
                        <View style={styles.metaRow}>
                          <Text style={[styles.metaLabel, { color: theme.textMuted }]}>词性：</Text>
                          <Text style={[styles.metaVal, { color: theme.textSecondary }]}>{w.pro}</Text>
                        </View>
                      ) : null}
                      {w.wform ? (
                        <View style={styles.metaRow}>
                          <Text style={[styles.metaLabel, { color: theme.textMuted }]}>词汇分析：</Text>
                          <View style={{ flex: 1 }}>
                            <FhlInlineText text={w.wform} testament={testament} color={theme.textSecondary} />
                          </View>
                        </View>
                      ) : null}
                      {w.remark ? (
                        <View style={[styles.remarkBox, { backgroundColor: theme.surfaceElevated }]}>
                          <FhlInlineText text={w.remark} testament={testament} color={theme.textSecondary} fontSize={12} />
                        </View>
                      ) : null}
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>
        )
      ) : (
        <View style={{ flex: 1 }}>
          <View style={[styles.lexSearchBar, { backgroundColor: theme.surface, borderBottomColor: theme.divider }]}>
            <TextInput
              value={lexQuery}
              onChangeText={setLexQuery}
              onSubmitEditing={() => runLexSearch()}
              placeholder="输入编号（如 H430、G26）或中文词义（如 创造、爱）"
              placeholderTextColor={theme.textMuted}
              returnKeyType="search"
              style={[styles.lexInput, { backgroundColor: theme.surfaceElevated, color: theme.text, borderColor: theme.cardBorder }]}
            />
            <TouchableOpacity onPress={() => runLexSearch()} style={[styles.lexBtn, { backgroundColor: theme.accent }]}>
              <Text style={{ color: theme.accentText, fontWeight: '700' }}>查询</Text>
            </TouchableOpacity>
          </View>

          {lexLoading ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={theme.accent} />
            </View>
          ) : (
            <FlatList
              data={lexResults}
              keyExtractor={(item) => `${item.testament}_${item.sn}`}
              contentContainerStyle={styles.parsingContent}
              ListEmptyComponent={
                <View style={styles.center}>
                  <Text style={{ color: theme.textSecondary, marginBottom: 12 }}>支持 8,862 条希伯来文 + 5,909 条希腊文词条</Text>
                  <View style={styles.sampleSnRow}>
                    {['H430', 'H3068', 'G26', 'G3056', 'G5547'].map((code) => (
                      <TouchableOpacity
                        key={code}
                        onPress={() => {
                          setLexQuery(code);
                          runLexSearch(code);
                        }}
                        style={[styles.snPill, { backgroundColor: theme.accentSoft, paddingHorizontal: 12, paddingVertical: 6 }]}
                      >
                        <Text style={{ color: theme.accent, fontWeight: '700' }}>{code}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              }
              renderItem={({ item }) => (
                <TouchableOpacity
                  onPress={() => openStrongDetail(item.testament, item.sn)}
                  style={[styles.wordCard, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}
                >
                  <View style={styles.lexHeaderRow}>
                    <Text style={[styles.snBadgeBig, { color: theme.accent }]}>
                      {item.testament === 0 ? `H${item.sn}` : `G${item.sn}`}
                    </Text>
                    {item.orig ? <Text style={[styles.lexOrigUnicode, { color: theme.text }]}>{item.orig}</Text> : null}
                  </View>
                  <Text style={{ color: theme.textSecondary, fontSize: 13, lineHeight: 20 }} numberOfLines={4}>
                    {item.txt ?? ''}
                  </Text>
                </TouchableOpacity>
              )}
            />
          )}
        </View>
      )}

      {/* Strong's Lexicon + Related Verses Bottom Sheet */}
      <BottomSheetModal
        visible={!!lexiconModal}
        onClose={() => setLexiconModal(null)}
        title={
          lexiconModal
            ? `Strong's ${lexiconModal.testament === 0 ? 'H' : 'G'}${lexiconModal.sn}`
            : ''
        }
        subtitle={lexiconModal?.entry?.orig ?? undefined}
        theme={theme}
        maxHeightRatio={0.85}
      >
        {lexiconModal?.entry?.orig ? (
          <View style={[styles.lexUnicodeHero, { backgroundColor: theme.surfaceElevated, borderColor: theme.cardBorder }]}>
            <Text style={[styles.lexUnicodeText, { color: theme.text }]}>{lexiconModal.entry.orig}</Text>
          </View>
        ) : null}

        <Text style={[styles.lexDefBody, { color: theme.text }]}>
          {lexiconModal?.entry?.txt ?? '暂无此编号释义'}
        </Text>

        <View style={[styles.relatedSection, { borderTopColor: theme.divider }]}>
          <Text style={[styles.relatedTitle, { color: theme.accent }]}>
            相关经文 {lexiconModal?.loadingRelated ? '(加载中…)' : `(${lexiconModal?.related.length ?? 0}处)`}
          </Text>
          {lexiconModal?.loadingRelated ? (
            <ActivityIndicator size="small" color={theme.accent} style={{ marginVertical: 16 }} />
          ) : (
            lexiconModal?.related.map((rv, idx) => {
              const b = bookMap.get(rv.book_index);
              return (
                <TouchableOpacity
                  key={`${rv.book_index}_${rv.chapter}_${rv.section}_${idx}`}
                  onPress={() => {
                    setLexiconModal(null);
                    navigateTo(rv.book_index, rv.chapter, rv.section);
                    navigation.navigate('Reader');
                  }}
                  style={[styles.relRow, { borderBottomColor: theme.divider }]}
                >
                  <Text style={[styles.relRef, { color: theme.accent }]}>
                    {b?.name_zh} {rv.chapter}:{rv.section}
                  </Text>
                  <Text style={[styles.relTxt, { color: theme.text }]} numberOfLines={2}>
                    {rv.txt}
                  </Text>
                </TouchableOpacity>
              );
            })
          )}
        </View>
      </BottomSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconBtn: { padding: 8 },
  topTitle: { fontSize: 16, fontWeight: '700' },
  topSub: { fontSize: 11, marginTop: 1 },
  verseStepRow: { flexDirection: 'row', alignItems: 'center' },
  stepBtn: { padding: 6 },
  tabBar: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  segment: { flexDirection: 'row', padding: 3, borderRadius: 10 },
  segBtn: { flex: 1, paddingVertical: 7, borderRadius: 8, alignItems: 'center' },
  segText: { fontSize: 13, fontWeight: '600' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  parsingContent: { padding: 14, gap: 10, paddingBottom: 32 },
  origVerseCard: {
    padding: 16,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  origFullScript: {
    fontSize: 25,
    lineHeight: 38,
  },
  literalTrans: {
    fontSize: 14,
    lineHeight: 22,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  wordCard: {
    padding: 13,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  wordTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  wordLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  wordScript: { fontSize: 24 },
  snPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  snText: { fontSize: 12, fontWeight: '700' },
  wordGloss: { flex: 1, textAlign: 'right', fontSize: 14, fontWeight: '600' },
  metaGrid: { gap: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center' },
  metaLabel: { fontSize: 12, minWidth: 68 },
  metaOrig: { fontSize: 20 },
  metaVal: { fontSize: 13, flex: 1 },
  remarkBox: { padding: 8, borderRadius: 8, marginTop: 4 },
  lexSearchBar: {
    flexDirection: 'row',
    padding: 12,
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  lexInput: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    fontSize: 14,
  },
  lexBtn: {
    paddingHorizontal: 16,
    minHeight: 44,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sampleSnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  lexHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  snBadgeBig: { fontSize: 16, fontWeight: '800' },
  lexOrigUnicode: { fontSize: 22 },
  lexUnicodeHero: {
    padding: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    marginBottom: 12,
  },
  lexUnicodeText: { fontSize: 30 },
  lexDefBody: { fontSize: 15, lineHeight: 25 },
  relatedSection: {
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  relatedTitle: { fontSize: 14, fontWeight: '700', marginBottom: 8 },
  relRow: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, gap: 3 },
  relRef: { fontSize: 13, fontWeight: '700' },
  relTxt: { fontSize: 14, lineHeight: 21 },
});
