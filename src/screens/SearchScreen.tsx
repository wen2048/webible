import React, { useMemo, useState } from 'react';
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
import { THEMES } from '../constants/themes';
import { BIBLE_VERSIONS } from '../constants/versions';
import { searchBible } from '../db/bibleRepo';
import { RootStackParamList } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';
import { BibleVersionId, SearchResultItem } from '../types/bible';

type Props = NativeStackScreenProps<RootStackParamList, 'Search'>;
type SearchScope = 'all' | 'scripture' | 'footnote';

function HighlightedSnippet({
  text,
  keyword,
  textColor,
  accentColor,
}: {
  text: string;
  keyword: string;
  textColor: string;
  accentColor: string;
}) {
  const trimmed = keyword.trim();
  if (!trimmed) return <Text style={{ color: textColor }}>{text}</Text>;

  // Center snippet around first match for long footnotes
  const lower = text.toLowerCase();
  const idx = lower.indexOf(trimmed.toLowerCase());
  let display = text;
  if (idx > 60) {
    display = '…' + text.slice(idx - 40, idx + 140) + (text.length > idx + 140 ? '…' : '');
  } else if (text.length > 180) {
    display = text.slice(0, 180) + '…';
  }

  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = display.split(new RegExp(`(${escaped})`, 'gi'));
  return (
    <Text style={{ color: textColor, fontSize: 14, lineHeight: 22 }}>
      {parts.map((part, i) =>
        part.toLowerCase() === trimmed.toLowerCase() ? (
          <Text key={i} style={{ color: accentColor, fontWeight: '700' }}>
            {part}
          </Text>
        ) : (
          <Text key={i}>{part}</Text>
        )
      )}
    </Text>
  );
}

export function SearchScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const books = useAppStore((s) => s.books);
  const appearance = useAppStore((s) => s.appearance);
  const navigateTo = useAppStore((s) => s.navigateTo);
  const theme = THEMES[appearance.theme];

  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<SearchScope>('all');
  const [version, setVersion] = useState<BibleVersionId>('rcuv');
  const [filterBook, setFilterBook] = useState<number | null>(null);
  const [showBookPicker, setShowBookPicker] = useState(false);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [results, setResults] = useState<SearchResultItem[]>([]);

  const bookMap = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);

  const runSearch = async (
    qOverride?: string,
    sOverride?: SearchScope,
    vOverride?: BibleVersionId,
    bOverride?: number | null
  ) => {
    const q = (qOverride ?? query).trim();
    if (!q) return;
    setLoading(true);
    setHasSearched(true);
    try {
      const rows = await searchBible(
        q,
        sOverride ?? scope,
        vOverride ?? version,
        bOverride === undefined ? filterBook : bOverride,
        150
      );
      setResults(rows);
    } finally {
      setLoading(false);
    }
  };

  const selectedBookName = filterBook ? bookMap.get(filterBook)?.name_zh ?? '所有书卷' : '所有书卷';

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      {/* Search Top Bar */}
      <View
        style={[
          styles.topBar,
          { paddingTop: Math.max(insets.top, 8), backgroundColor: theme.surface, borderBottomColor: theme.divider },
        ]}
      >
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={theme.text} />
        </TouchableOpacity>
        <View style={[styles.inputBox, { backgroundColor: theme.surfaceElevated, borderColor: theme.cardBorder }]}>
          <Ionicons name="search" size={17} color={theme.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => runSearch()}
            placeholder="搜索经文和注解…"
            placeholderTextColor={theme.textMuted}
            returnKeyType="search"
            autoFocus
            style={[styles.input, { color: theme.text }]}
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery('')}>
              <Ionicons name="close-circle" size={18} color={theme.textMuted} />
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity onPress={() => runSearch()} style={[styles.searchBtn, { backgroundColor: theme.accent }]}>
          <Text style={[styles.searchBtnText, { color: theme.accentText }]}>搜索</Text>
        </TouchableOpacity>
      </View>

      {/* Filters Row */}
      <View style={[styles.filtersPanel, { backgroundColor: theme.surface, borderBottomColor: theme.divider }]}>
        {/* Scope segment */}
        <View style={[styles.scopeRow, { backgroundColor: theme.segmentBg }]}>
          {(
            [
              { id: 'all', label: '全部' },
              { id: 'scripture', label: '经文' },
              { id: 'footnote', label: '注解' },
            ] as { id: SearchScope; label: string }[]
          ).map((item) => {
            const active = scope === item.id;
            return (
              <TouchableOpacity
                key={item.id}
                onPress={() => {
                  setScope(item.id);
                  if (query.trim()) runSearch(query, item.id, version, filterBook);
                }}
                style={[styles.scopeBtn, active && { backgroundColor: theme.segmentActiveBg }]}
              >
                <Text style={[styles.scopeText, { color: active ? theme.accent : theme.textSecondary }]}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Version + Book filter pills */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
          {BIBLE_VERSIONS.map((v) => {
            const active = version === v.id;
            return (
              <TouchableOpacity
                key={v.id}
                onPress={() => {
                  setVersion(v.id);
                  if (query.trim()) runSearch(query, scope, v.id, filterBook);
                }}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? theme.accentSoft : theme.surfaceElevated,
                    borderColor: active ? theme.accent : theme.cardBorder,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: active ? theme.accent : theme.textSecondary }]}>
                  {v.shortName}
                </Text>
              </TouchableOpacity>
            );
          })}

          <TouchableOpacity
            onPress={() => setShowBookPicker((v) => !v)}
            style={[
              styles.chip,
              {
                backgroundColor: filterBook ? theme.accentSoft : theme.surfaceElevated,
                borderColor: filterBook ? theme.accent : theme.cardBorder,
              },
            ]}
          >
            <Text style={[styles.chipText, { color: filterBook ? theme.accent : theme.text }]}>
              {selectedBookName} ▾
            </Text>
          </TouchableOpacity>
        </ScrollView>

        {showBookPicker && (
          <ScrollView style={styles.bookDrop} contentContainerStyle={styles.bookDropInner}>
            <TouchableOpacity
              onPress={() => {
                setFilterBook(null);
                setShowBookPicker(false);
                if (query.trim()) runSearch(query, scope, version, null);
              }}
              style={[
                styles.bookChip,
                {
                  backgroundColor: filterBook === null ? theme.accent : theme.surfaceElevated,
                  borderColor: theme.cardBorder,
                },
              ]}
            >
              <Text style={{ color: filterBook === null ? theme.accentText : theme.text, fontSize: 12 }}>
                所有书卷
              </Text>
            </TouchableOpacity>
            {books.map((b) => {
              const active = filterBook === b.id;
              return (
                <TouchableOpacity
                  key={b.id}
                  onPress={() => {
                    setFilterBook(b.id);
                    setShowBookPicker(false);
                    if (query.trim()) runSearch(query, scope, version, b.id);
                  }}
                  style={[
                    styles.bookChip,
                    {
                      backgroundColor: active ? theme.accent : theme.surfaceElevated,
                      borderColor: theme.cardBorder,
                    },
                  ]}
                >
                  <Text style={{ color: active ? theme.accentText : theme.text, fontSize: 12 }}>{b.abbr_zh}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}
      </View>

      {/* Results List */}
      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={theme.accent} />
          <Text style={[styles.centerText, { color: theme.textSecondary }]}>正在搜索……</Text>
        </View>
      ) : !hasSearched ? (
        <View style={styles.centerBox}>
          <Ionicons name="search-outline" size={44} color={theme.textMuted} />
          <Text style={[styles.centerText, { color: theme.textSecondary }]}>输入关键词搜索 5 大译本经文与恢复本注解</Text>
          <View style={styles.quickRow}>
            {['经纶', '生命', '福音', '那灵', '神爱世人', 'grace'].map((kw) => (
              <TouchableOpacity
                key={kw}
                onPress={() => {
                  const targetVer: BibleVersionId = /^[a-z]+$/i.test(kw) ? 'kjv' : version;
                  setQuery(kw);
                  setVersion(targetVer);
                  runSearch(kw, scope, targetVer, filterBook);
                }}
                style={[styles.quickPill, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}
              >
                <Text style={{ color: theme.textSecondary, fontSize: 13 }}>{kw}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      ) : (
        <FlatList
          data={results}
          keyExtractor={(item, idx) => `${item.source}_${item.book_index}_${item.chapter}_${item.section}_${idx}`}
          contentContainerStyle={styles.resultsList}
          ListHeaderComponent={
            results.length > 0 ? (
              <Text style={[styles.countHeader, { color: theme.textSecondary }]}>
                找到 {results.length} 条相关结果{results.length >= 150 ? '（仅显示前150条）' : ''}
              </Text>
            ) : null
          }
          ListEmptyComponent={
            <View style={styles.centerBox}>
              <Ionicons name="document-text-outline" size={42} color={theme.textMuted} />
              <Text style={[styles.centerText, { color: theme.textSecondary }]}>无结果</Text>
            </View>
          }
          renderItem={({ item }) => {
            const b = bookMap.get(item.book_index);
            return (
              <TouchableOpacity
                onPress={() => {
                  navigateTo(item.book_index, item.chapter, item.section);
                  navigation.navigate('Reader');
                }}
                style={[styles.resultCard, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}
              >
                <View style={styles.resultTop}>
                  <Text style={[styles.resultRef, { color: theme.accent }]}>
                    {b?.name_zh ?? `书卷${item.book_index}`} {item.chapter}:{item.section}
                  </Text>
                  <View
                    style={[
                      styles.badge,
                      {
                        backgroundColor: item.source === 'footnote' ? theme.accentSoft : theme.surfaceElevated,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeText,
                        { color: item.source === 'footnote' ? theme.accent : theme.textSecondary },
                      ]}
                    >
                      {item.source === 'footnote' ? '注解' : '经文'}
                    </Text>
                  </View>
                </View>
                <HighlightedSnippet
                  text={item.snippet}
                  keyword={query}
                  textColor={theme.text}
                  accentColor={theme.accent}
                />
              </TouchableOpacity>
            );
          }}
        />
      )}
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
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: { padding: 6 },
  inputBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    minHeight: 42,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 6,
  },
  input: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 2,
  },
  searchBtn: {
    paddingHorizontal: 14,
    minHeight: 42,
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBtnText: { fontSize: 14, fontWeight: '700' },
  filtersPanel: {
    paddingTop: 8,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  scopeRow: {
    flexDirection: 'row',
    marginHorizontal: 14,
    padding: 3,
    borderRadius: 10,
    marginBottom: 8,
  },
  scopeBtn: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 8,
    alignItems: 'center',
  },
  scopeText: { fontSize: 13, fontWeight: '600' },
  chipsScroll: {
    paddingHorizontal: 14,
    gap: 8,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipText: { fontSize: 12, fontWeight: '600' },
  bookDrop: {
    maxHeight: 160,
    marginTop: 10,
    paddingHorizontal: 14,
  },
  bookDropInner: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingBottom: 6,
  },
  bookChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 12,
  },
  centerText: {
    fontSize: 14,
    textAlign: 'center',
  },
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
  },
  quickPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  resultsList: {
    padding: 14,
    gap: 10,
  },
  countHeader: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 4,
  },
  resultCard: {
    padding: 13,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 6,
  },
  resultTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  resultRef: {
    fontSize: 14,
    fontWeight: '700',
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
});
