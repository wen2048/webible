import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { BottomSheetModal } from '../components/BottomSheetModal';
import { ToastBanner } from '../components/ToastBanner';
import { THEMES } from '../constants/themes';
import { getPlanDefinition } from '../data/plans';
import { userDbDriver } from '../db/bibleRepo';
import { RootStackParamList } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';
import { ReadingPlanRecord, ReadingPlanRound, ReadingPlanType } from '../types/bible';
import { CHECK_IN_HEX, computeReadingPlanScore, getCheckInColor } from '../utils/textHelpers';

type Props = NativeStackScreenProps<RootStackParamList, 'ReadingPlan'>;

export function ReadingPlanScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const books = useAppStore((s) => s.books);
  const appearance = useAppStore((s) => s.appearance);
  const userDataRev = useAppStore((s) => s.userDataRev);
  const activeRoundId = useAppStore((s) => s.activeRoundId);
  const setActiveRoundId = useAppStore((s) => s.setActiveRoundId);
  const bumpUserDataRev = useAppStore((s) => s.bumpUserDataRev);
  const theme = THEMES[appearance.theme];

  const [tab, setTab] = useState<'progress' | 'records'>('progress');
  const [rounds, setRounds] = useState<ReadingPlanRound[]>([]);
  const [records, setRecords] = useState<ReadingPlanRecord[]>([]);
  const [newPlanModal, setNewPlanModal] = useState(false);
  const [scoreModal, setScoreModal] = useState(false);
  const [pickOt, setPickOt] = useState<number>(0); // 0 = 新约, 1 = 旧约
  const [pickType, setPickType] = useState<ReadingPlanType>(1); // 0 = 精读, 1 = 泛读
  const [toast, setToast] = useState<string | null>(null);

  const bookMap = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);

  const loadData = useCallback(async () => {
    const allRounds = await userDbDriver.getReadingPlanRounds();
    setRounds(allRounds);
    if (allRounds.length === 0) {
      setRecords([]);
      return;
    }
    const targetId =
      activeRoundId && allRounds.some((r) => r._id === activeRoundId) ? activeRoundId : allRounds[0]._id;
    if (targetId !== activeRoundId) setActiveRoundId(targetId);
    const recs = await userDbDriver.getRoundRecords(targetId);
    setRecords(recs);
  }, [activeRoundId, setActiveRoundId]);

  useEffect(() => {
    loadData();
  }, [loadData, userDataRev]);

  const activeRound = rounds.find((r) => r._id === activeRoundId) ?? rounds[0] ?? null;
  const planDef = activeRound ? getPlanDefinition(activeRound.type, activeRound.ot) : null;

  const recordByDay = useMemo(() => {
    const m = new Map<number, ReadingPlanRecord>();
    for (const r of records) m.set(r.day, r);
    return m;
  }, [records]);

  const scoreSummary = useMemo(() => {
    if (!activeRound) return null;
    return computeReadingPlanScore(activeRound, records);
  }, [activeRound, records]);

  // Compute recommended next unread day ("今日")
  const todayTargetDay = useMemo(() => {
    if (!activeRound) return 1;
    for (let d = 1; d <= activeRound.total; d++) {
      if (!recordByDay.has(d)) return d;
    }
    return activeRound.total;
  }, [activeRound, recordByDay]);

  const handleCreateRound = async () => {
    const def = getPlanDefinition(pickType, pickOt);
    const created = await userDbDriver.createReadingPlanRound(pickType, pickOt, def.days.length);
    setActiveRoundId(created._id);
    bumpUserDataRev();
    setNewPlanModal(false);
    setTab('progress');
    setToast(`已开启新一轮${def.title}`);
  };

  const handleDeleteRound = (r: ReadingPlanRound) => {
    const doDel = async () => {
      await userDbDriver.deleteReadingPlanRound(r._id);
      if (activeRoundId === r._id) setActiveRoundId(null);
      bumpUserDataRev();
      setToast('已删除该读经记录');
    };
    if (Platform.OS === 'web') {
      doDel();
      return;
    }
    Alert.alert('删除记录', '确认删除这一轮读经记录吗？', [
      { text: '取消', style: 'cancel' },
      { text: '删除', style: 'destructive', onPress: doDel },
    ]);
  };

  const formatDayPassage = (day: number): string => {
    if (!planDef) return '';
    const entry = planDef.days[day - 1];
    if (!entry) return '';
    const b1 = bookMap.get(entry.book)?.abbr_zh ?? '';
    const b2 = bookMap.get(entry.book_to)?.abbr_zh ?? '';
    if (entry.book === entry.book_to && entry.chapter === entry.chapter_to) {
      return `${b1}${entry.chapter}:${entry.section}-${entry.section_to}`;
    }
    if (entry.book === entry.book_to) {
      return `${b1}${entry.chapter}:${entry.section}-${entry.chapter_to}:${entry.section_to}`;
    }
    return `${b1}${entry.chapter}至${b2}${entry.chapter_to}`;
  };

  const completedRounds = rounds.filter((r) => r.current >= r.total);
  const inProgressRounds = rounds.filter((r) => r.current < r.total);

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
        <Text style={[styles.topTitle, { color: theme.text }]}>读经计划</Text>
        <TouchableOpacity onPress={() => setNewPlanModal(true)} style={[styles.newBtn, { backgroundColor: theme.accent }]}>
          <Ionicons name="add" size={16} color={theme.accentText} />
          <Text style={[styles.newBtnText, { color: theme.accentText }]}>新计划</Text>
        </TouchableOpacity>
      </View>

      {/* Progress / Records Segment */}
      <View style={[styles.tabWrap, { backgroundColor: theme.surface, borderBottomColor: theme.divider }]}>
        <View style={[styles.segment, { backgroundColor: theme.segmentBg }]}>
          <TouchableOpacity
            onPress={() => setTab('progress')}
            style={[styles.segBtn, tab === 'progress' && { backgroundColor: theme.segmentActiveBg }]}
          >
            <Text style={[styles.segText, { color: tab === 'progress' ? theme.accent : theme.textSecondary }]}>
              进度
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setTab('records')}
            style={[styles.segBtn, tab === 'records' && { backgroundColor: theme.segmentActiveBg }]}
          >
            <Text style={[styles.segText, { color: tab === 'records' ? theme.accent : theme.textSecondary }]}>
              记录 ({rounds.length})
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {tab === 'progress' ? (
        !activeRound || !planDef ? (
          <View style={styles.emptyBox}>
            <Ionicons name="calendar-outline" size={54} color={theme.accent} />
            <Text style={[styles.emptyTitle, { color: theme.text }]}>开启你的一年度读经计划</Text>
            <Text style={[styles.emptyDesc, { color: theme.textSecondary }]}>
              内置旧约/新约 × 精读/泛读共 4 套经典 365 天读经计划，支持每日吗哪晨兴打卡与评分统计。
            </Text>
            <TouchableOpacity
              onPress={() => setNewPlanModal(true)}
              style={[styles.ctaBtn, { backgroundColor: theme.accent }]}
            >
              <Text style={[styles.ctaBtnText, { color: theme.accentText }]}>新增读经记录</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.scrollContent}>
            {/* Overview Hero Card */}
            <View style={[styles.heroCard, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
              <View style={styles.heroTop}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.planTitle, { color: theme.text }]}>{planDef.title}</Text>
                  <Text style={[styles.planMeta, { color: theme.textSecondary }]}>
                    已完成 {activeRound.current} / {activeRound.total} 天 · 开始于 {activeRound.start_time.slice(0, 10)}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setScoreModal(true)}
                  style={[styles.scoreBadge, { backgroundColor: theme.accentSoft }]}
                >
                  <Text style={[styles.scoreVal, { color: theme.accent }]}>{scoreSummary?.score ?? 0}分</Text>
                  <Text style={[styles.scoreLbl, { color: theme.accent }]}>评分详情</Text>
                </TouchableOpacity>
              </View>

              {/* Progress Bar */}
              <View style={[styles.progressTrack, { backgroundColor: theme.surfaceElevated }]}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      backgroundColor: theme.accent,
                      width: `${Math.min(100, (activeRound.current / Math.max(1, activeRound.total)) * 100)}%`,
                    },
                  ]}
                />
              </View>

              {/* Today quick read button */}
              <TouchableOpacity
                onPress={() =>
                  navigation.navigate('ReadingPlanDay', {
                    roundId: activeRound._id,
                    day: todayTargetDay,
                    planType: activeRound.type,
                    ot: activeRound.ot,
                  })
                }
                style={[styles.todayBtn, { backgroundColor: theme.accent }]}
              >
                <Ionicons name="book-outline" size={18} color={theme.accentText} />
                <Text style={[styles.todayBtnText, { color: theme.accentText }]}>
                  今日读经（第 {todayTargetDay} 天 · {formatDayPassage(todayTargetDay)}）
                </Text>
              </TouchableOpacity>

              {/* Morning Manna Color Legend */}
              <View style={styles.legendRow}>
                <View style={styles.legendItem}>
                  <View style={[styles.dot, { backgroundColor: CHECK_IN_HEX.green }]} />
                  <Text style={[styles.legendText, { color: theme.textSecondary }]}>早4-8点</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.dot, { backgroundColor: CHECK_IN_HEX.yellow }]} />
                  <Text style={[styles.legendText, { color: theme.textSecondary }]}>早8-18点</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.dot, { backgroundColor: CHECK_IN_HEX.red }]} />
                  <Text style={[styles.legendText, { color: theme.textSecondary }]}>其他时段</Text>
                </View>
              </View>
            </View>

            {/* 365 Day Grid */}
            <Text style={[styles.gridHeader, { color: theme.textSecondary }]}>
              全部进度（点击任意天数进入当日读经）
            </Text>
            <View style={styles.dayGrid}>
              {planDef.days.map((entry) => {
                const rec = recordByDay.get(entry.d);
                const colorKey = rec ? getCheckInColor(rec.time) : null;
                const isToday = entry.d === todayTargetDay;
                return (
                  <TouchableOpacity
                    key={entry.d}
                    onPress={() =>
                      navigation.navigate('ReadingPlanDay', {
                        roundId: activeRound._id,
                        day: entry.d,
                        planType: activeRound.type,
                        ot: activeRound.ot,
                      })
                    }
                    style={[
                      styles.dayCell,
                      {
                        backgroundColor: colorKey ? CHECK_IN_HEX[colorKey] : theme.surface,
                        borderColor: isToday ? theme.accent : theme.cardBorder,
                        borderWidth: isToday ? 2 : StyleSheet.hairlineWidth,
                      },
                    ]}
                  >
                    <Text
                      maxFontSizeMultiplier={1.15}
                      numberOfLines={1}
                      style={[
                        styles.dayNum,
                        { color: colorKey ? '#FFFFFF' : isToday ? theme.accent : theme.text },
                      ]}
                    >
                      {entry.d}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>
        )
      ) : (
        <ScrollView contentContainerStyle={styles.scrollContent}>
          {inProgressRounds.length > 0 && (
            <View style={styles.roundSection}>
              <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>
                进行中（即将完成 {inProgressRounds.length} 遍读经）
              </Text>
              {inProgressRounds.map((r) => {
                const def = getPlanDefinition(r.type, r.ot);
                const isActive = r._id === activeRound?._id;
                return (
                  <TouchableOpacity
                    key={r._id}
                    onPress={() => {
                      setActiveRoundId(r._id);
                      setTab('progress');
                    }}
                    style={[
                      styles.roundCard,
                      {
                        backgroundColor: theme.surface,
                        borderColor: isActive ? theme.accent : theme.cardBorder,
                        borderWidth: isActive ? 1.5 : StyleSheet.hairlineWidth,
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.roundTitle, { color: theme.text }]}>
                        {def.title} {isActive ? '（当前）' : ''}
                      </Text>
                      <Text style={[styles.roundSub, { color: theme.textSecondary }]}>
                        进度：{r.current}/{r.total} 天 · 开始于 {r.start_time.slice(0, 10)}
                      </Text>
                    </View>
                    <TouchableOpacity onPress={() => handleDeleteRound(r)} style={{ padding: 6 }}>
                      <Ionicons name="trash-outline" size={18} color={theme.textMuted} />
                    </TouchableOpacity>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {completedRounds.length > 0 && (
            <View style={styles.roundSection}>
              <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>
                已完成 {completedRounds.length} 遍读经
              </Text>
              {completedRounds.map((r) => {
                const def = getPlanDefinition(r.type, r.ot);
                return (
                  <TouchableOpacity
                    key={r._id}
                    onPress={() => {
                      setActiveRoundId(r._id);
                      setTab('progress');
                    }}
                    style={[styles.roundCard, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.roundTitle, { color: theme.text }]}>{def.title}</Text>
                      <Text style={[styles.roundSub, { color: theme.textSecondary }]}>
                        {r.start_time.slice(0, 10)} ~ {r.end_time?.slice(0, 10) ?? ''}
                      </Text>
                    </View>
                    <Ionicons name="trophy" size={20} color="#F5A623" />
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {rounds.length === 0 && (
            <View style={styles.emptyBox}>
              <Text style={{ color: theme.textSecondary }}>暂无读经记录</Text>
            </View>
          )}
        </ScrollView>
      )}

      {/* New Reading Plan Sheet */}
      <BottomSheetModal visible={newPlanModal} onClose={() => setNewPlanModal(false)} title="开启新一轮读经计划" theme={theme}>
        <Text style={[styles.label, { color: theme.textSecondary }]}>选择圣经约别</Text>
        <View style={styles.optRow}>
          {[
            { val: 1, label: '旧约 (39卷)' },
            { val: 0, label: '新约 (27卷)' },
          ].map((o) => (
            <TouchableOpacity
              key={o.val}
              onPress={() => setPickOt(o.val)}
              style={[
                styles.optBtn,
                {
                  backgroundColor: pickOt === o.val ? theme.accent : theme.surfaceElevated,
                  borderColor: pickOt === o.val ? theme.accent : theme.cardBorder,
                },
              ]}
            >
              <Text style={{ color: pickOt === o.val ? theme.accentText : theme.text, fontWeight: '600' }}>
                {o.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={[styles.label, { color: theme.textSecondary, marginTop: 16 }]}>选择阅读方式</Text>
        <View style={styles.optRow}>
          {[
            { val: 0 as ReadingPlanType, label: '精读 (364天)' },
            { val: 1 as ReadingPlanType, label: '泛读 (365天)' },
          ].map((o) => (
            <TouchableOpacity
              key={o.val}
              onPress={() => setPickType(o.val)}
              style={[
                styles.optBtn,
                {
                  backgroundColor: pickType === o.val ? theme.accent : theme.surfaceElevated,
                  borderColor: pickType === o.val ? theme.accent : theme.cardBorder,
                },
              ]}
            >
              <Text style={{ color: pickType === o.val ? theme.accentText : theme.text, fontWeight: '600' }}>
                {o.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={[styles.planDescBox, { backgroundColor: theme.surfaceElevated, borderColor: theme.cardBorder }]}>
          <Text style={{ color: theme.text, fontWeight: '700', marginBottom: 4 }}>
            {getPlanDefinition(pickType, pickOt).title}
          </Text>
          <Text style={{ color: theme.textSecondary, fontSize: 13, lineHeight: 20 }}>
            {getPlanDefinition(pickType, pickOt).description}
          </Text>
        </View>

        <TouchableOpacity onPress={handleCreateRound} style={[styles.ctaBtn, { backgroundColor: theme.accent, marginTop: 16 }]}>
          <Text style={[styles.ctaBtnText, { color: theme.accentText }]}>开始这一轮读经</Text>
        </TouchableOpacity>
      </BottomSheetModal>

      {/* Score Breakdown Sheet */}
      <BottomSheetModal visible={scoreModal} onClose={() => setScoreModal(false)} title="读经记录评分" theme={theme}>
        {scoreSummary && (
          <View style={{ gap: 12 }}>
            <View style={[styles.bigScoreCard, { backgroundColor: theme.accentSoft }]}>
              <Text style={[styles.bigScoreNum, { color: theme.accent }]}>{scoreSummary.score}</Text>
              <Text style={{ color: theme.accent, fontWeight: '600' }}>综合评分（满分 100 分）</Text>
            </View>
            <Text style={{ color: theme.textSecondary, fontSize: 13, lineHeight: 21 }}>
              拾取吗哪有时间限制。早起读经是历代基督徒蒙恩秘诀。绿、黄、红三色标注不同读经时段，越早越佳：
            </Text>
            <View style={[styles.statBox, { backgroundColor: theme.surfaceElevated, borderColor: theme.cardBorder }]}>
              <Text style={[styles.statLine, { color: theme.text }]}>
                本次读经总用时：{scoreSummary.totalElapsedDays} 天
              </Text>
              <Text style={[styles.statLine, { color: theme.text }]}>
                按量完成天数：{scoreSummary.onTimeDays} 天
              </Text>
              <Text style={[styles.statLine, { color: theme.text }]}>
                不按量（补读）天数：{scoreSummary.offPaceDays} 天
              </Text>
              <Text style={[styles.statLine, { color: theme.text }]}>
                未读天数：{scoreSummary.missedDays} 天
              </Text>
              <Text style={[styles.statLine, { color: CHECK_IN_HEX.green, fontWeight: '700' }]}>
                绿（早 4:00～8:00）：{scoreSummary.greenCount} 次
              </Text>
              <Text style={[styles.statLine, { color: CHECK_IN_HEX.yellow, fontWeight: '700' }]}>
                黄（早 8:00～18:00）：{scoreSummary.yellowCount} 次
              </Text>
              <Text style={[styles.statLine, { color: CHECK_IN_HEX.red, fontWeight: '700' }]}>
                红（其他时段）：{scoreSummary.redCount} 次
              </Text>
            </View>
          </View>
        )}
      </BottomSheetModal>

      <ToastBanner message={toast} onDismiss={() => setToast(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconBtn: { padding: 8 },
  topTitle: { fontSize: 17, fontWeight: '700' },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 14,
  },
  newBtnText: { fontSize: 13, fontWeight: '700' },
  tabWrap: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  segment: { flexDirection: 'row', padding: 3, borderRadius: 10 },
  segBtn: { flex: 1, paddingVertical: 7, borderRadius: 8, alignItems: 'center' },
  segText: { fontSize: 13, fontWeight: '600' },
  emptyBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 14,
  },
  emptyTitle: { fontSize: 18, fontWeight: '700' },
  emptyDesc: { fontSize: 14, lineHeight: 22, textAlign: 'center' },
  ctaBtn: {
    paddingHorizontal: 24,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  ctaBtnText: { fontSize: 15, fontWeight: '700' },
  scrollContent: { padding: 14, gap: 14, paddingBottom: 40 },
  heroCard: {
    padding: 16,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  planTitle: { fontSize: 18, fontWeight: '800' },
  planMeta: { fontSize: 12, marginTop: 3 },
  scoreBadge: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: 'center',
  },
  scoreVal: { fontSize: 16, fontWeight: '800' },
  scoreLbl: { fontSize: 10, fontWeight: '600' },
  progressTrack: { height: 8, borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 4 },
  todayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
  },
  todayBtnText: { fontSize: 14, fontWeight: '700' },
  legendRow: { flexDirection: 'row', justifyContent: 'space-around', paddingTop: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { fontSize: 12 },
  gridHeader: { fontSize: 12, fontWeight: '600', marginTop: 4 },
  dayGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  dayCell: {
    width: '18%',
    minHeight: 44,
    paddingVertical: 8,
    paddingHorizontal: 2,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayNum: { fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'], includeFontPadding: false },
  roundSection: { gap: 8 },
  sectionHeader: { fontSize: 13, fontWeight: '700' },
  roundCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  roundTitle: { fontSize: 15, fontWeight: '700' },
  roundSub: { fontSize: 12, marginTop: 3 },
  label: { fontSize: 12, fontWeight: '700', marginBottom: 8 },
  optRow: { flexDirection: 'row', gap: 10 },
  optBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
  planDescBox: {
    marginTop: 14,
    padding: 12,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  bigScoreCard: {
    padding: 18,
    borderRadius: 14,
    alignItems: 'center',
    gap: 4,
  },
  bigScoreNum: { fontSize: 38, fontWeight: '800' },
  statBox: {
    padding: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 7,
  },
  statLine: { fontSize: 14 },
});
