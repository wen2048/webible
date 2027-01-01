import React, { useState } from 'react';
import { Image, Linking, Platform, ScrollView, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ToastBanner } from '../components/ToastBanner';
import { UpdateModal } from '../components/UpdateModal';
import { VersionCompareSheet } from '../components/VersionCompareSheet';
import { APP_VERSION, WEB_APP_URL } from '../constants/appVersion';
import { THEMES } from '../constants/themes';
import { VERSION_META_MAP } from '../constants/versions';
import { RootStackParamList } from '../navigation/types';
import { runCloudSync } from '../services/cloudSync';
import { checkForAppUpdate, RemoteUpdateInfo } from '../services/updater';
import { useAppStore } from '../store/useAppStore';

type Props = NativeStackScreenProps<RootStackParamList, 'More'>;

// eslint-disable-next-line @typescript-eslint/no-require-imports
const APP_ICON = require('../../assets/images/icon.png');

export function MoreScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const books = useAppStore((s) => s.books);
  const bookIndex = useAppStore((s) => s.bookIndex);
  const chapter = useAppStore((s) => s.chapter);
  const appearance = useAppStore((s) => s.appearance);
  const lastSyncAt = useAppStore((s) => s.lastSyncAt);
  const syncStatus = useAppStore((s) => s.syncStatus);
  const selectSingleVersion = useAppStore((s) => s.selectSingleVersion);
  const toggleVersion = useAppStore((s) => s.toggleVersion);
  const updateAppearance = useAppStore((s) => s.updateAppearance);
  const theme = THEMES[appearance.theme];
  const [toast, setToast] = useState<string | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<RemoteUpdateInfo | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);

  const curBook = books.find((b) => b.id === bookIndex);
  const versionSummary = [
    ...appearance.enabledVersions.map((v) => VERSION_META_MAP[v].shortName),
    ...(appearance.showOriginalDictCompare ? ['原文编号'] : []),
  ].join(' + ');

  const formatSyncTime = (ts: number | null): string => {
    if (!ts) return '尚未同步，点击立即同步';
    const diff = Date.now() - ts;
    if (diff < 60_000) return '上次同步：刚刚';
    const d = new Date(ts);
    const pad = (n: number) => (n < 10 ? `0${n}` : String(n));
    return `上次同步：${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const handleManualSync = async () => {
    if (syncStatus === 'syncing') return;
    setToast('正在同步阅读进度与笔记…');
    const res = await runCloudSync({ reason: 'manual' });
    if (!res.ok) {
      setToast(`同步失败：${res.error || '请检查网络'}`);
      return;
    }
    if (res.positionChanged && res.bookIndex && res.chapter) {
      const bk = books.find((b) => b.id === res.bookIndex);
      setToast(`同步成功，已更新到 ${bk?.name_zh ?? ''} 第${res.chapter}章`);
    } else if (res.dataChanged) {
      setToast('同步成功，已合并来自其他设备的记录');
    } else {
      setToast('云端同步完成，已是最新进度');
    }
  };

  const handleCheckUpdate = async () => {
    if (checkingUpdate) return;
    setCheckingUpdate(true);
    setToast('正在检查新版本…');
    const res = await checkForAppUpdate({ silent: false });
    setCheckingUpdate(false);
    if (res.error) {
      setToast(res.error);
      return;
    }
    if (res.hasUpdate && res.remote) {
      setUpdateInfo(res.remote);
      return;
    }
    setToast(`你已经是最新版了（v${APP_VERSION}）`);
  };

  const handleOpenWebApp = async () => {
    try {
      await Linking.openURL(WEB_APP_URL);
    } catch {
      await Clipboard.setStringAsync(WEB_APP_URL);
      setToast(`已复制网页版地址：${WEB_APP_URL}`);
    }
  };

  const handleShareApp = async () => {
    const msg =
      '推荐您使用《微圣经》跨平台版（支持 iOS & Android），完整离线内置恢复本注解/纲目/串珠、五大译本对照与希伯来/希腊原文逐字分析。';
    if (Platform.OS === 'web') {
      await Clipboard.setStringAsync(msg);
      setToast('已复制推荐文案');
      return;
    }
    try {
      await Share.share({ message: msg });
    } catch {
      // dismissed
    }
  };

  type MenuRow = {
    icon: keyof typeof Ionicons.glyphMap;
    iconColor: string;
    title: string;
    subtitle: string;
    onPress: () => void;
  };

  const studyItems: MenuRow[] = [
    {
      icon: 'calendar-outline',
      iconColor: '#D75850',
      title: '读经计划',
      subtitle: '每日读经打卡、旧约/新约精读与泛读计划',
      onPress: () => navigation.navigate('ReadingPlan'),
    },
    {
      icon: 'book-outline',
      iconColor: '#FF6100',
      title: '圣经译本与对照',
      subtitle: `当前：${versionSummary}（支持 5 大译本切换与多译本同屏对照）`,
      onPress: () => setCompareOpen(true),
    },
    {
      icon: 'create-outline',
      iconColor: '#206AC8',
      title: '灵修笔记',
      subtitle: '管理全部经文笔记与亮光记录',
      onPress: () => navigation.navigate('Notes'),
    },
    {
      icon: 'language-outline',
      iconColor: '#8223C7',
      title: '原文逐字分析与词典',
      subtitle: '信望爱希伯来文 / 希腊文形态分析与 Strong\'s 词典',
      onPress: () => navigation.navigate('OriginalStudy', { bookIndex, chapter, section: 1 }),
    },
    {
      icon: 'map-outline',
      iconColor: '#63AC0B',
      title: '查看圣经图表（9张）',
      subtitle: '圣地地图、保罗行程、经纶与七十个七高清图',
      onPress: () => navigation.navigate('Maps'),
    },
    {
      icon: 'information-circle-outline',
      iconColor: '#D75850',
      title: `查看本卷书介（${curBook?.name_zh ?? ''}）`,
      subtitle: '著者、著时、主题与书卷背景',
      onPress: () => navigation.navigate('BookInfo', { bookIndex, initialTab: 'intro' }),
    },
    {
      icon: 'list-outline',
      iconColor: '#FF6100',
      title: `查看本卷纲目（${curBook?.name_zh ?? ''}）`,
      subtitle: '全卷分层纲目，点击直达对应章节',
      onPress: () => navigation.navigate('BookInfo', { bookIndex, initialTab: 'outline' }),
    },
  ];

  const systemItems: MenuRow[] = [
    {
      icon: 'sync-outline',
      iconColor: '#206AC8',
      title: syncStatus === 'syncing' ? '正在云端同步…' : '云端自动同步（立即同步）',
      subtitle: `手机与 iPad 网页版自动互通阅读进度与打卡 · ${formatSyncTime(lastSyncAt)}`,
      onPress: handleManualSync,
    },
    {
      icon: 'cloud-download-outline',
      iconColor: '#D75850',
      title: checkingUpdate ? '正在检查新版本…' : `检查新版本（当前 v${APP_VERSION}）`,
      subtitle: '有新版本时弹窗引导一键下载最新 APK',
      onPress: handleCheckUpdate,
    },
    {
      icon: 'tablet-landscape-outline',
      iconColor: '#63AC0B',
      title: 'iPad / Safari 离线网页版',
      subtitle: WEB_APP_URL,
      onPress: handleOpenWebApp,
    },
    {
      icon: 'cloud-upload-outline',
      iconColor: '#206AC8',
      title: '数据备份与跨设备迁移',
      subtitle: '导出 / 导入收藏、笔记、重点高亮与读经记录（iOS/Android/iPad 互通）',
      onPress: () => navigation.navigate('Backup'),
    },
    {
      icon: 'share-social-outline',
      iconColor: '#63AC0B',
      title: '分享微圣经',
      subtitle: '推荐给弟兄姊妹与朋友',
      onPress: handleShareApp,
    },
    {
      icon: 'shield-checkmark-outline',
      iconColor: '#8E7367',
      title: '隐私政策',
      subtitle: '经文全量离线，个人阅读进度通过私有云端自动同步',
      onPress: () => navigation.navigate('Privacy'),
    },
  ];

  const renderGroup = (header: string, items: MenuRow[]) => (
    <View style={styles.group}>
      <Text style={[styles.groupTitle, { color: theme.textSecondary }]}>{header}</Text>
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
        {items.map((item, idx) => (
          <TouchableOpacity
            key={item.title}
            onPress={item.onPress}
            style={[
              styles.row,
              idx < items.length - 1 && {
                borderBottomWidth: StyleSheet.hairlineWidth,
                borderBottomColor: theme.divider,
              },
            ]}
          >
            <View style={[styles.iconBadge, { backgroundColor: `${item.iconColor}1A` }]}>
              <Ionicons name={item.icon} size={20} color={item.iconColor} />
            </View>
            <View style={{ flex: 1 }}>
              <Text maxFontSizeMultiplier={1.2} style={[styles.rowTitle, { color: theme.text }]}>{item.title}</Text>
              <Text maxFontSizeMultiplier={1.2} style={[styles.rowSub, { color: theme.textSecondary }]} numberOfLines={2}>
                {item.subtitle}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );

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
        <Text style={[styles.topTitle, { color: theme.text }]}>更多与研读工具</Text>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* Brand Banner */}
        <View style={[styles.brandCard, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
          <Image source={APP_ICON} style={styles.brandIcon} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.brandName, { color: theme.text }]}>微圣经 WeBible</Text>
            <Text style={[styles.brandMeta, { color: theme.textSecondary }]}>
              v{APP_VERSION} 跨平台重构版（iOS · Android · iPad 网页版）
            </Text>
            <Text style={[styles.brandStats, { color: theme.accent }]}>
              全量离线：5 大译本 · 16,657 注解 · 48 万原文词条
            </Text>
          </View>
        </View>

        {renderGroup('研读工具', studyItems)}
        {renderGroup('数据与关于', systemItems)}
      </ScrollView>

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

      <UpdateModal
        visible={!!updateInfo}
        update={updateInfo}
        theme={theme}
        onClose={() => setUpdateInfo(null)}
        onNotify={setToast}
      />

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
  content: { padding: 14, gap: 18, paddingBottom: 36 },
  brandCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 14,
  },
  brandIcon: { width: 58, height: 58, borderRadius: 14 },
  brandName: { fontSize: 18, fontWeight: '800' },
  brandMeta: { fontSize: 12, marginTop: 2 },
  brandStats: { fontSize: 12, fontWeight: '600', marginTop: 4 },
  group: { gap: 8 },
  groupTitle: { fontSize: 12, fontWeight: '700', paddingHorizontal: 4 },
  card: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 12,
  },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { fontSize: 15, fontWeight: '600' },
  rowSub: { fontSize: 12, marginTop: 2 },
});
