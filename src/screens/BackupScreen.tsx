import React, { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ToastBanner } from '../components/ToastBanner';
import { THEMES } from '../constants/themes';
import { userDbDriver } from '../db/bibleRepo';
import { RootStackParamList } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';
import { BackupPayload } from '../types/bible';

type Props = NativeStackScreenProps<RootStackParamList, 'Backup'>;

export function BackupScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const appearance = useAppStore((s) => s.appearance);
  const bumpUserDataRev = useAppStore((s) => s.bumpUserDataRev);
  const theme = THEMES[appearance.theme];

  const [stats, setStats] = useState({
    bookmarks: 0,
    notes: 0,
    emphases: 0,
    history: 0,
    rounds: 0,
    records: 0,
  });
  const [pasteJson, setPasteJson] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const refreshStats = async () => {
    const b = await userDbDriver.exportBackup();
    setStats({
      bookmarks: b.bookmarks.length,
      notes: b.notes.length,
      emphases: b.emphases.length,
      history: b.history.length,
      rounds: b.readingPlanRounds.length,
      records: b.readingPlanRecords.length,
    });
  };

  useEffect(() => {
    refreshStats();
  }, []);

  const handleExport = async () => {
    try {
      const payload = await userDbDriver.exportBackup();
      const jsonStr = JSON.stringify(payload, null, 2);

      if (Platform.OS === 'web') {
        await Clipboard.setStringAsync(jsonStr);
        setToast('已复制备份 JSON 到剪贴板');
        return;
      }

      const fileName = `webible_backup_${new Date().toISOString().slice(0, 10)}.json`;
      const uri = `${FileSystem.cacheDirectory}${fileName}`;
      await FileSystem.writeAsStringAsync(uri, jsonStr, { encoding: FileSystem.EncodingType.UTF8 });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'application/json', dialogTitle: '导出微圣经数据备份' });
      } else {
        await Clipboard.setStringAsync(jsonStr);
        setToast('已复制备份内容到剪贴板');
      }
    } catch (e) {
      setToast(`导出失败: ${String(e)}`);
    }
  };

  const applyImportJson = async (raw: string) => {
    try {
      const parsed = JSON.parse(raw) as BackupPayload;
      if (parsed.app !== 'webible') {
        setToast('无法识别该备份文件格式');
        return;
      }
      const res = await userDbDriver.importBackup(parsed);
      bumpUserDataRev();
      await refreshStats();
      setPasteJson('');
      setToast(
        `已导入${res.bookmarks}条收藏，${res.notes}条笔记，${res.emphases}个重点，${res.history}条历史，${res.rounds}个读经进度，${res.records}条读经记录`
      );
    } catch {
      setToast('导入失败：JSON 格式错误');
    }
  };

  const handlePickFile = async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({ type: 'application/json', copyToCacheDirectory: true });
      if (picked.canceled || !picked.assets?.[0]) return;
      const uri = picked.assets[0].uri;
      const raw = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.UTF8 });
      await applyImportJson(raw);
    } catch (e) {
      setToast(`读取备份文件失败: ${String(e)}`);
    }
  };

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
        <Text style={[styles.topTitle, { color: theme.text }]}>数据备份与迁移</Text>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
          <Text style={[styles.cardTitle, { color: theme.text }]}>当前设备用户数据概览</Text>
          <Text style={[styles.cardSub, { color: theme.textSecondary }]}>
            本操作可将你的读经计划、笔记、重点高亮、收藏与历史记录导出为标准 JSON 文件，在 iOS 与 Android 设备间自由迁移。
          </Text>

          <View style={styles.statsGrid}>
            {[
              { label: '收藏', val: stats.bookmarks },
              { label: '笔记', val: stats.notes },
              { label: '重点高亮', val: stats.emphases },
              { label: '历史', val: stats.history },
              { label: '读经轮次', val: stats.rounds },
              { label: '打卡天数', val: stats.records },
            ].map((s) => (
              <View key={s.label} style={[styles.statBox, { backgroundColor: theme.surfaceElevated }]}>
                <Text style={[styles.statNum, { color: theme.accent }]}>{s.val}</Text>
                <Text style={[styles.statLbl, { color: theme.textSecondary }]}>{s.label}</Text>
              </View>
            ))}
          </View>

          <TouchableOpacity onPress={handleExport} style={[styles.primaryBtn, { backgroundColor: theme.accent }]}>
            <Ionicons name="share-outline" size={18} color={theme.accentText} />
            <Text style={[styles.primaryBtnText, { color: theme.accentText }]}>
              {Platform.OS === 'web' ? '导出并复制备份 JSON' : '导出备份文件（AirDrop / 文件 / 微信发送）'}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
          <Text style={[styles.cardTitle, { color: theme.text }]}>从备份恢复 / 导入</Text>

          {Platform.OS !== 'web' && (
            <TouchableOpacity
              onPress={handlePickFile}
              style={[styles.secondaryBtn, { borderColor: theme.accent, backgroundColor: theme.accentSoft }]}
            >
              <Ionicons name="folder-open-outline" size={18} color={theme.accent} />
              <Text style={[styles.secondaryBtnText, { color: theme.accent }]}>选择本地备份 JSON 文件</Text>
            </TouchableOpacity>
          )}

          <Text style={[styles.pasteLabel, { color: theme.textSecondary }]}>或直接粘贴备份 JSON 文本导入：</Text>
          <TextInput
            value={pasteJson}
            onChangeText={setPasteJson}
            placeholder='{"schemaVersion":2,"app":"webible",...}'
            placeholderTextColor={theme.textMuted}
            multiline
            textAlignVertical="top"
            style={[
              styles.jsonInput,
              { backgroundColor: theme.surfaceElevated, color: theme.text, borderColor: theme.cardBorder },
            ]}
          />
          <TouchableOpacity
            disabled={!pasteJson.trim()}
            onPress={() => applyImportJson(pasteJson)}
            style={[
              styles.primaryBtn,
              { backgroundColor: theme.accent, opacity: pasteJson.trim() ? 1 : 0.45 },
            ]}
          >
            <Ionicons name="download-outline" size={18} color={theme.accentText} />
            <Text style={[styles.primaryBtnText, { color: theme.accentText }]}>执行文本导入</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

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
  content: { padding: 14, gap: 14, paddingBottom: 40 },
  card: {
    padding: 16,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  cardTitle: { fontSize: 16, fontWeight: '700' },
  cardSub: { fontSize: 13, lineHeight: 20 },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statBox: {
    width: '31%',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  statNum: { fontSize: 20, fontWeight: '800' },
  statLbl: { fontSize: 12, marginTop: 2 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
  },
  primaryBtnText: { fontSize: 14, fontWeight: '700' },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  secondaryBtnText: { fontSize: 14, fontWeight: '700' },
  pasteLabel: { fontSize: 12, fontWeight: '600', marginTop: 4 },
  jsonInput: {
    minHeight: 110,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
    fontSize: 12,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
});
