import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ToastBanner } from '../components/ToastBanner';
import { THEMES } from '../constants/themes';
import { getPlanDefinition } from '../data/plans';
import { getPassageVerses, userDbDriver } from '../db/bibleRepo';
import { RootStackParamList } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';
import { RecoveryVerse } from '../types/bible';
import { CHECK_IN_HEX, getCheckInColor } from '../utils/textHelpers';

type Props = NativeStackScreenProps<RootStackParamList, 'ReadingPlanDay'>;

export function ReadingPlanDayScreen({ route, navigation }: Props) {
  const { roundId, planType, ot } = route.params;
  const insets = useSafeAreaInsets();
  const books = useAppStore((s) => s.books);
  const appearance = useAppStore((s) => s.appearance);
  const bumpUserDataRev = useAppStore((s) => s.bumpUserDataRev);
  const navigateTo = useAppStore((s) => s.navigateTo);
  const theme = THEMES[appearance.theme];

  const planDef = getPlanDefinition(planType, ot);
  const [day, setDay] = useState(route.params.day);
  const [verses, setVerses] = useState<RecoveryVerse[]>([]);
  const [loading, setLoading] = useState(true);
  const [checkedTime, setCheckedTime] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const bookMap = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);
  const entry = planDef.days[day - 1];

  useEffect(() => {
    let cancelled = false;
    if (!entry) return;
    setLoading(true);
    Promise.all([
      getPassageVerses(
        entry.book,
        entry.chapter,
        entry.section,
        entry.book_to,
        entry.chapter_to,
        entry.section_to
      ),
      userDbDriver.getRoundRecords(roundId),
    ])
      .then(([vs, recs]) => {
        if (cancelled) return;
        setVerses(vs);
        const match = recs.find((r) => r.day === day);
        setCheckedTime(match ? match.time : null);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [day, entry, roundId]);

  const handleToggleCheckIn = async () => {
    const res = await userDbDriver.togglePlanDayRecord(roundId, day);
    setCheckedTime(res.checked && res.record ? res.record.time : null);
    bumpUserDataRev();
    setToast(res.checked ? '已标记为已读' : '已取消本日打卡');
  };

  const passageTitle = useMemo(() => {
    if (!entry) return '';
    const b1 = bookMap.get(entry.book)?.name_zh ?? '';
    const b2 = bookMap.get(entry.book_to)?.name_zh ?? '';
    if (entry.book === entry.book_to && entry.chapter === entry.chapter_to) {
      return `${b1} ${entry.chapter}:${entry.section}-${entry.section_to}`;
    }
    if (entry.book === entry.book_to) {
      return `${b1} ${entry.chapter}:${entry.section} ～ ${entry.chapter_to}:${entry.section_to}`;
    }
    return `${b1} ${entry.chapter} ～ ${b2} ${entry.chapter_to}`;
  }, [entry, bookMap]);

  const checkedColor = checkedTime ? CHECK_IN_HEX[getCheckInColor(checkedTime)] : null;
  const fontSize = appearance.fontSize;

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
          <Text style={[styles.topTitle, { color: theme.text }]}>
            第 {day} 天 / 共 {planDef.days.length} 天
          </Text>
          <Text style={[styles.topSub, { color: theme.textSecondary }]} numberOfLines={1}>
            {passageTitle}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => {
            if (entry) {
              navigateTo(entry.book, entry.chapter, entry.section);
              navigation.navigate('Reader');
            }
          }}
          style={styles.iconBtn}
          accessibilityLabel="在主阅读器打开"
        >
          <Ionicons name="open-outline" size={20} color={theme.accent} />
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.accent} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          {verses.map((v, idx) => {
            const prev = idx > 0 ? verses[idx - 1] : null;
            const showChapBanner = !prev || prev.book_index !== v.book_index || prev.chapter !== v.chapter;
            const b = bookMap.get(v.book_index);
            return (
              <View key={`${v.id}_${v.section}_${v.flag}`}>
                {showChapBanner && (
                  <Text style={[styles.chapBanner, { color: theme.accent, borderBottomColor: theme.divider }]}>
                    {b?.name_zh} 第{v.chapter}章
                  </Text>
                )}
                <View style={styles.verseRow}>
                  <Text style={[styles.verseNum, { color: theme.textSecondary }]}>
                    {v.section}
                    {v.flag === 1 ? '上' : v.flag === 2 ? '下' : ''}
                  </Text>
                  <Text
                    style={{
                      flex: 1,
                      color: theme.text,
                      fontSize,
                      lineHeight: Math.round(fontSize * 1.72),
                    }}
                  >
                    {v.content}
                  </Text>
                </View>
              </View>
            );
          })}

          {/* Check-in Footer */}
          <View style={styles.footerWrap}>
            <TouchableOpacity
              onPress={handleToggleCheckIn}
              style={[
                styles.checkBtn,
                { backgroundColor: checkedColor ?? theme.accent },
              ]}
            >
              <Ionicons name={checkedTime ? 'checkmark-circle' : 'checkmark-circle-outline'} size={22} color="#FFFFFF" />
              <Text style={styles.checkBtnText}>
                {checkedTime ? `已读（${checkedTime.slice(0, 16).replace('T', ' ')}）` : '标记今日经文已读'}
              </Text>
            </TouchableOpacity>

            <View style={styles.dayNavRow}>
              <TouchableOpacity
                disabled={day <= 1}
                onPress={() => setDay((d) => Math.max(1, d - 1))}
                style={[
                  styles.dayNavBtn,
                  { backgroundColor: theme.surface, borderColor: theme.cardBorder, opacity: day <= 1 ? 0.4 : 1 },
                ]}
              >
                <Ionicons name="chevron-back" size={18} color={theme.text} />
                <Text style={{ color: theme.text, fontWeight: '600' }}>前一天</Text>
              </TouchableOpacity>
              <TouchableOpacity
                disabled={day >= planDef.days.length}
                onPress={() => setDay((d) => Math.min(planDef.days.length, d + 1))}
                style={[
                  styles.dayNavBtn,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.cardBorder,
                    opacity: day >= planDef.days.length ? 0.4 : 1,
                  },
                ]}
              >
                <Text style={{ color: theme.text, fontWeight: '600' }}>下一天</Text>
                <Ionicons name="chevron-forward" size={18} color={theme.text} />
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      )}

      <ToastBanner message={toast} onDismiss={() => setToast(null)} />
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
  topSub: { fontSize: 12, marginTop: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 16, paddingBottom: 40, gap: 6 },
  chapBanner: {
    fontSize: 17,
    fontWeight: '800',
    marginTop: 14,
    marginBottom: 8,
    paddingBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  verseRow: { flexDirection: 'row', gap: 8, paddingVertical: 4 },
  verseNum: { minWidth: 38, fontSize: 13, fontWeight: '600', paddingTop: 5, textAlign: 'right', includeFontPadding: false },
  footerWrap: { marginTop: 26, gap: 12 },
  checkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
  },
  checkBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  dayNavRow: { flexDirection: 'row', gap: 12 },
  dayNavBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
