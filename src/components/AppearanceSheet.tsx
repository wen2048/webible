import React from 'react';
import { StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { THEME_ORDER, THEMES, ThemePalette } from '../constants/themes';
import { AppearanceSettings, ThemeId } from '../types/bible';
import { BottomSheetModal } from './BottomSheetModal';

interface AppearanceSheetProps {
  visible: boolean;
  onClose: () => void;
  appearance: AppearanceSettings;
  theme: ThemePalette;
  onUpdate: (patch: Partial<AppearanceSettings>) => void;
  onSelectTheme: (id: ThemeId) => void;
}

const FONT_PRESETS = [
  { label: '标准', size: 20 },
  { label: '大字', size: 24 },
  { label: '特大', size: 28 },
  { label: '超大', size: 32 },
];

const TOGGLES: { key: keyof AppearanceSettings; label: string; desc?: string }[] = [
  { key: 'showOutline', label: '经文纲目' },
  { key: 'showFootnote', label: '行内注解小数字', desc: '关闭时正文更纯净，点击节号或长按经文仍可查看注解' },
  { key: 'showBead', label: '经节串珠' },
  { key: 'showTopic', label: '书卷主题' },
  { key: 'showIntro', label: '书卷简介', desc: '在第1章顶部展示著者、著时与背景' },
  { key: 'showPinyin', label: '显示原注版拼音', desc: '为恢复本汉字标注拼音' },
  { key: 'showDivider', label: '经节分割线' },
];

export function AppearanceSheet({
  visible,
  onClose,
  appearance,
  theme,
  onUpdate,
  onSelectTheme,
}: AppearanceSheetProps) {
  const stepFont = (delta: number) => {
    const next = Math.max(14, Math.min(34, appearance.fontSize + delta));
    onUpdate({ fontSize: next });
  };

  const isPureMode = !appearance.showFootnote && !appearance.showBead;

  return (
    <BottomSheetModal visible={visible} onClose={onClose} title="阅读排版与主题" theme={theme}>
      {/* One-tap Reading Mode Preset */}
      <View style={[styles.presetRow, { backgroundColor: theme.segmentBg }]}>
        <TouchableOpacity
          onPress={() =>
            onUpdate({
              showFootnote: false,
              showBead: false,
              showPinyin: false,
            })
          }
          style={[styles.presetBtn, isPureMode && { backgroundColor: theme.segmentActiveBg }]}
        >
          <Text maxFontSizeMultiplier={1.15} numberOfLines={1} style={[styles.presetText, { color: isPureMode ? theme.accent : theme.textSecondary }]}>
            清爽阅读（无小数字）
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() =>
            onUpdate({
              showFootnote: true,
              showBead: false,
              showOutline: true,
            })
          }
          style={[styles.presetBtn, !isPureMode && { backgroundColor: theme.segmentActiveBg }]}
        >
          <Text maxFontSizeMultiplier={1.15} numberOfLines={1} style={[styles.presetText, { color: !isPureMode ? theme.accent : theme.textSecondary }]}>
            研读模式（显示注解）
          </Text>
        </TouchableOpacity>
      </View>

      {/* Font size & elder presets */}
      <Text maxFontSizeMultiplier={1.2} style={[styles.sectionLabel, { color: theme.textSecondary }]}>字号与字重（支持特大字号）</Text>
      <View style={styles.fontRow}>
        <TouchableOpacity
          onPress={() => stepFont(-2)}
          style={[styles.fontBtn, { backgroundColor: theme.surfaceElevated, borderColor: theme.cardBorder }]}
        >
          <Text maxFontSizeMultiplier={1.15} numberOfLines={1} style={[styles.fontBtnSmall, { color: theme.text }]}>A-</Text>
        </TouchableOpacity>
        <View style={[styles.fontIndicator, { backgroundColor: theme.surfaceElevated }]}>
          <Text maxFontSizeMultiplier={1.15} numberOfLines={1} style={[styles.fontSizeValue, { color: theme.text }]}>{appearance.fontSize} pt</Text>
        </View>
        <TouchableOpacity
          onPress={() => stepFont(2)}
          style={[styles.fontBtn, { backgroundColor: theme.surfaceElevated, borderColor: theme.cardBorder }]}
        >
          <Text maxFontSizeMultiplier={1.15} numberOfLines={1} style={[styles.fontBtnLarge, { color: theme.text }]}>A+</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => onUpdate({ boldText: !appearance.boldText })}
          style={[
            styles.boldBtn,
            {
              backgroundColor: appearance.boldText ? theme.accent : theme.surfaceElevated,
              borderColor: appearance.boldText ? theme.accent : theme.cardBorder,
            },
          ]}
        >
          <Text maxFontSizeMultiplier={1.15} numberOfLines={1} style={[styles.boldBtnText, { color: appearance.boldText ? theme.accentText : theme.text }]}>
            加粗
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.fontPresetsRow}>
        {FONT_PRESETS.map((p) => {
          const active = appearance.fontSize === p.size;
          return (
            <TouchableOpacity
              key={p.size}
              onPress={() => onUpdate({ fontSize: p.size })}
              style={[
                styles.fontPresetChip,
                {
                  backgroundColor: active ? theme.accentSoft : theme.surfaceElevated,
                  borderColor: active ? theme.accent : theme.cardBorder,
                },
              ]}
            >
              <Text maxFontSizeMultiplier={1.15} numberOfLines={1} style={[styles.fontPresetText, { color: active ? theme.accent : theme.text }]}>
                {p.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* 5 Reading Themes */}
      <Text maxFontSizeMultiplier={1.2} style={[styles.sectionLabel, { color: theme.textSecondary, marginTop: 18 }]}>阅读主题</Text>
      <View style={styles.themeRow}>
        {THEME_ORDER.map((tid) => {
          const pal = THEMES[tid];
          const active = appearance.theme === tid;
          return (
            <TouchableOpacity
              key={tid}
              onPress={() => onSelectTheme(tid)}
              style={[
                styles.themeChip,
                {
                  backgroundColor: pal.background,
                  borderColor: active ? theme.accent : pal.divider,
                  borderWidth: active ? 2.5 : 1,
                },
              ]}
            >
              {active && <Ionicons name="checkmark-circle" size={14} color={theme.accent} style={styles.themeCheck} />}
              <Text maxFontSizeMultiplier={1.15} numberOfLines={1} style={[styles.themeChipText, { color: pal.text }]}>{pal.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Display Toggles */}
      <Text style={[styles.sectionLabel, { color: theme.textSecondary, marginTop: 20 }]}>显示选项</Text>
      <View style={[styles.toggleCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.cardBorder }]}>
        {TOGGLES.map((item, idx) => (
          <View
            key={item.key}
            style={[
              styles.toggleRow,
              idx < TOGGLES.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.divider },
            ]}
          >
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={[styles.toggleLabel, { color: theme.text }]}>{item.label}</Text>
              {item.desc ? <Text style={[styles.toggleDesc, { color: theme.textMuted }]}>{item.desc}</Text> : null}
            </View>
            <Switch
              value={Boolean(appearance[item.key])}
              onValueChange={(v) => onUpdate({ [item.key]: v })}
              trackColor={{ false: theme.divider, true: theme.accent }}
              thumbColor="#FFFFFF"
            />
          </View>
        ))}
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  presetRow: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 10,
    marginBottom: 16,
  },
  presetBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  presetText: {
    fontSize: 13,
    fontWeight: '700',
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.4,
    marginBottom: 10,
  },
  fontRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  fontBtn: {
    flex: 1,
    minHeight: 46,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fontBtnSmall: {
    fontSize: 15,
    fontWeight: '600',
    includeFontPadding: false,
  },
  fontBtnLarge: {
    fontSize: 19,
    fontWeight: '700',
    includeFontPadding: false,
  },
  fontIndicator: {
    paddingHorizontal: 12,
    minHeight: 46,
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fontSizeValue: {
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  boldBtn: {
    paddingHorizontal: 14,
    minHeight: 46,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boldBtnText: {
    fontSize: 14,
    fontWeight: '700',
    includeFontPadding: false,
  },
  fontPresetsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  fontPresetChip: {
    flex: 1,
    minHeight: 40,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fontPresetText: {
    fontSize: 13,
    fontWeight: '600',
    includeFontPadding: false,
  },
  themeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  themeChip: {
    flex: 1,
    minHeight: 48,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  themeCheck: {
    position: 'absolute',
    top: 4,
    right: 4,
  },
  themeChipText: {
    fontSize: 13,
    fontWeight: '600',
    includeFontPadding: false,
  },
  toggleCard: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  toggleLabel: {
    fontSize: 15,
    fontWeight: '500',
  },
  toggleDesc: {
    fontSize: 11,
    marginTop: 2,
  },
});
