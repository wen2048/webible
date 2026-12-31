import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { THEMES } from '../constants/themes';
import { RootStackParamList } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';

type Props = NativeStackScreenProps<RootStackParamList, 'Privacy'>;

export function PrivacyScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const appearance = useAppStore((s) => s.appearance);
  const theme = THEMES[appearance.theme];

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
        <Text style={[styles.topTitle, { color: theme.text }]}>隐私政策</Text>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
          <Text style={[styles.h1, { color: theme.text }]}>微圣经隐私声明（v2.0 跨平台版）</Text>
          <Text style={[styles.p, { color: theme.textSecondary }]}>
            感谢您使用微圣经（WeBible）。新版本为 iOS 与 Android 跨平台完全重写版本，秉持最小化与完全离线优先的隐私保护原则：
          </Text>
          <Text style={[styles.h2, { color: theme.text }]}>1. 100% 本地离线数据</Text>
          <Text style={[styles.p, { color: theme.textSecondary }]}>
            全部圣经译本、恢复本注解、纲目、串珠、原文逐字形态分析、词典及图表均内置于应用本地，无需联网即可完整使用。
          </Text>
          <Text style={[styles.h2, { color: theme.text }]}>2. 您的个人数据只属于您</Text>
          <Text style={[styles.p, { color: theme.textSecondary }]}>
            您的收藏、灵修笔记、6 色重点高亮、阅读历史与读经计划打卡记录仅存储在您本机的本地数据库内，不会上传至任何远程服务器。
          </Text>
          <Text style={[styles.h2, { color: theme.text }]}>3. 无第三方统计或广告 SDK</Text>
          <Text style={[styles.p, { color: theme.textSecondary }]}>
            本版本已彻底移除旧版中的第三方异常上报与统计 SDK（如 TalkingData、Bugly），不收集设备唯一标识符、IP 地址或行为追踪信息。
          </Text>
          <Text style={[styles.h2, { color: theme.text }]}>4. 数据导出与删除</Text>
          <Text style={[styles.p, { color: theme.textSecondary }]}>
            您可随时在「更多 → 数据备份与迁移」中将个人数据导出为 JSON 文件进行备份或迁移，卸载应用即可完全清除本机数据。
          </Text>
        </View>
      </ScrollView>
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
  content: { padding: 14, paddingBottom: 36 },
  card: {
    padding: 18,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  h1: { fontSize: 18, fontWeight: '800', marginBottom: 4 },
  h2: { fontSize: 15, fontWeight: '700', marginTop: 6 },
  p: { fontSize: 14, lineHeight: 23 },
});
