import React from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { APP_VERSION } from '../constants/appVersion';
import { ThemePalette } from '../constants/themes';
import { RemoteUpdateInfo } from '../services/updater';

interface UpdateModalProps {
  visible: boolean;
  update: RemoteUpdateInfo | null;
  theme: ThemePalette;
  onClose: () => void;
  onSkipVersion?: () => void;
  onNotify: (msg: string) => void;
}

export function UpdateModal({
  visible,
  update,
  theme,
  onClose,
  onSkipVersion,
  onNotify,
}: UpdateModalProps) {
  if (!update) return null;

  const sizeMb = update.sizeBytes ? `${(update.sizeBytes / (1024 * 1024)).toFixed(1)} MB` : '约 61 MB';

  const handleDownload = async () => {
    try {
      await Linking.openURL(update.downloadUrl);
      onClose();
    } catch {
      await Clipboard.setStringAsync(update.downloadUrl);
      onNotify('无法直接拉起浏览器，已复制下载链接');
    }
  };

  const handleCopyUrl = async () => {
    await Clipboard.setStringAsync(update.downloadUrl);
    onNotify('已复制 APK 下载链接，可粘贴到手机浏览器下载');
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.dialog, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
          <Text maxFontSizeMultiplier={1.2} style={[styles.title, { color: theme.accent }]}>
            发现新版本 v{update.version}
          </Text>
          <Text maxFontSizeMultiplier={1.15} style={[styles.meta, { color: theme.textSecondary }]}>
            当前版本：v{APP_VERSION} · 包大小：{sizeMb}
          </Text>

          <ScrollView style={[styles.notesBox, { backgroundColor: theme.surfaceElevated, borderColor: theme.cardBorder }]}>
            <Text maxFontSizeMultiplier={1.2} style={[styles.notesLabel, { color: theme.text }]}>
              更新说明
            </Text>
            <Text maxFontSizeMultiplier={1.2} style={[styles.notesText, { color: theme.textSecondary }]}>
              {update.notes}
            </Text>
          </ScrollView>

          <TouchableOpacity onPress={handleDownload} style={[styles.primaryBtn, { backgroundColor: theme.accent }]}>
            <Text maxFontSizeMultiplier={1.15} style={[styles.primaryBtnText, { color: theme.accentText }]}>
              立即下载更新
            </Text>
          </TouchableOpacity>

          <View style={styles.secondaryRow}>
            <TouchableOpacity onPress={handleCopyUrl} style={styles.linkBtn}>
              <Text maxFontSizeMultiplier={1.15} style={[styles.linkText, { color: theme.textSecondary }]}>
                复制链接
              </Text>
            </TouchableOpacity>
            {onSkipVersion && (
              <TouchableOpacity
                onPress={() => {
                  onSkipVersion();
                  onClose();
                }}
                style={styles.linkBtn}
              >
                <Text maxFontSizeMultiplier={1.15} style={[styles.linkText, { color: theme.textMuted }]}>
                  忽略此版本
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={onClose} style={styles.linkBtn}>
              <Text maxFontSizeMultiplier={1.15} style={[styles.linkText, { color: theme.textSecondary }]}>
                稍后再说
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
    padding: 24,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  dialog: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 20,
    gap: 12,
    elevation: 16,
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    textAlign: 'center',
  },
  meta: {
    fontSize: 12,
    textAlign: 'center',
  },
  notesBox: {
    maxHeight: 170,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
  },
  notesLabel: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 6,
  },
  notesText: {
    fontSize: 14,
    lineHeight: 22,
  },
  primaryBtn: {
    minHeight: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
  },
  primaryBtnText: {
    fontSize: 16,
    fontWeight: '700',
    includeFontPadding: false,
  },
  secondaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingTop: 2,
  },
  linkBtn: {
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  linkText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
