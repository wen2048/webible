import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { THEMES } from '../constants/themes';
import { getBookIntros, getBookOutlineOverview } from '../db/bibleRepo';
import { RootStackParamList } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';
import { BookIntroItem, OutlineItem } from '../types/bible';

type Props = NativeStackScreenProps<RootStackParamList, 'BookInfo'>;

export function BookInfoScreen({ route, navigation }: Props) {
  const { bookIndex, initialTab } = route.params;
  const insets = useSafeAreaInsets();
  const books = useAppStore((s) => s.books);
  const appearance = useAppStore((s) => s.appearance);
  const navigateTo = useAppStore((s) => s.navigateTo);
  const theme = THEMES[appearance.theme];

  const [tab, setTab] = useState<'intro' | 'outline'>(initialTab);
  const [loading, setLoading] = useState(true);
  const [intros, setIntros] = useState<BookIntroItem[]>([]);
  const [outlines, setOutlines] = useState<OutlineItem[]>([]);

  const book = books.find((b) => b.id === bookIndex);

  useEffect(() => {
    setLoading(true);
    Promise.all([getBookIntros(bookIndex), getBookOutlineOverview(bookIndex)])
      .then(([ins, outs]) => {
        setIntros(ins);
        setOutlines(outs);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [bookIndex]);

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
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
          <Text style={[styles.topTitle, { color: theme.text }]}>{book?.name_zh ?? '书卷资料'}</Text>
          <Text style={[styles.topSub, { color: theme.textSecondary }]}>
            {book?.engf} · 共{book?.chapter_count}章
          </Text>
        </View>
        <View style={{ width: 38 }} />
      </View>

      <View style={[styles.tabWrap, { backgroundColor: theme.surface, borderBottomColor: theme.divider }]}>
        <View style={[styles.segment, { backgroundColor: theme.segmentBg }]}>
          <TouchableOpacity
            onPress={() => setTab('intro')}
            style={[styles.segBtn, tab === 'intro' && { backgroundColor: theme.segmentActiveBg }]}
          >
            <Text style={[styles.segText, { color: tab === 'intro' ? theme.accent : theme.textSecondary }]}>
              本卷书介
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setTab('outline')}
            style={[styles.segBtn, tab === 'outline' && { backgroundColor: theme.segmentActiveBg }]}
          >
            <Text style={[styles.segText, { color: tab === 'outline' ? theme.accent : theme.textSecondary }]}>
              全卷纲目 ({outlines.length})
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.accent} />
        </View>
      ) : tab === 'intro' ? (
        <ScrollView contentContainerStyle={styles.content}>
          {book?.topic ? (
            <View
              style={[
                styles.card,
                { backgroundColor: theme.surface, borderColor: theme.cardBorder, borderLeftColor: theme.accent, borderLeftWidth: 4 },
              ]}
            >
              <Text style={[styles.cardLabel, { color: theme.accent }]}>全书主题</Text>
              <Text style={[styles.cardBody, { color: theme.text, fontWeight: '600' }]}>{book.topic}</Text>
            </View>
          ) : null}

          {intros.map((item) => (
            <View
              key={item.id}
              style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}
            >
              <Text style={[styles.cardBody, { color: theme.text }]}>{item.intro}</Text>
            </View>
          ))}
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={[styles.outlineHint, { color: theme.textSecondary }]}>点击任意纲目条目可直接跳转对应经节</Text>
          <View style={[styles.outlineContainer, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
            {outlines.map((o, idx) => {
              const indent = Math.min(4, Math.max(0, o.level - 1)) * 16;
              const isMajor = o.level <= 2;
              return (
                <TouchableOpacity
                  key={o.id}
                  onPress={() => {
                    navigateTo(bookIndex, o.chapter, o.section);
                    navigation.navigate('Reader');
                  }}
                  style={[
                    styles.outlineRow,
                    {
                      paddingLeft: 14 + indent,
                      borderBottomColor: idx < outlines.length - 1 ? theme.divider : 'transparent',
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: isMajor ? theme.outlineColor : theme.text,
                      fontSize: isMajor ? 15 : 14,
                      fontWeight: isMajor ? '700' : '400',
                      lineHeight: 23,
                      flex: 1,
                    }}
                  >
                    {o.outline}
                  </Text>
                  <Ionicons name="chevron-forward" size={15} color={theme.textMuted} />
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>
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
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconBtn: { padding: 8 },
  topTitle: { fontSize: 17, fontWeight: '700' },
  topSub: { fontSize: 11, marginTop: 1 },
  tabWrap: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  segment: { flexDirection: 'row', padding: 3, borderRadius: 10 },
  segBtn: { flex: 1, paddingVertical: 7, borderRadius: 8, alignItems: 'center' },
  segText: { fontSize: 13, fontWeight: '600' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 14, gap: 10, paddingBottom: 36 },
  card: {
    padding: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  cardLabel: { fontSize: 12, fontWeight: '700', marginBottom: 4 },
  cardBody: { fontSize: 15, lineHeight: 25 },
  outlineHint: { fontSize: 12, marginBottom: 2 },
  outlineContainer: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  outlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 12,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
});
