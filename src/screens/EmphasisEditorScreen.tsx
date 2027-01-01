import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { EMPHASIS_BRUSHES, EMPHASIS_MAP, THEMES } from '../constants/themes';
import { userDbDriver } from '../db/bibleRepo';
import { RootStackParamList } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';
import { EmphasisColorType } from '../types/bible';
import { collapseEmphasisColorsToRanges } from '../utils/textHelpers';

type Props = NativeStackScreenProps<RootStackParamList, 'EmphasisEditor'>;

export function EmphasisEditorScreen({ route, navigation }: Props) {
  const { bookIndex, chapter, section, flag, content, version } = route.params;
  const insets = useSafeAreaInsets();
  const books = useAppStore((s) => s.books);
  const appearance = useAppStore((s) => s.appearance);
  const bumpUserDataRev = useAppStore((s) => s.bumpUserDataRev);
  const theme = THEMES[appearance.theme];

  const chars = Array.from(content);
  const [charColors, setCharColors] = useState<(EmphasisColorType | null)[]>(() => new Array(chars.length).fill(null));
  const [brush, setBrush] = useState<EmphasisColorType | null>(1);
  const [anchorIdx, setAnchorIdx] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const book = books.find((b) => b.id === bookIndex);

  useEffect(() => {
    userDbDriver.getChapterEmphases(bookIndex, chapter, version).then((list) => {
      const next = new Array<EmphasisColorType | null>(chars.length).fill(null);
      for (const e of list) {
        if (e.section === section && e.flag === flag) {
          for (let i = Math.max(0, e.location); i < Math.min(chars.length, e.location + e.length); i++) {
            next[i] = e.type;
          }
        }
      }
      setCharColors(next);
    });
  }, [bookIndex, chapter, section, flag, version, chars.length]);

  const paintChar = (idx: number) => {
    setCharColors((prev) => {
      const next = [...prev];
      next[idx] = brush;
      return next;
    });
  };

  // Long-press sets range start/end so users can highlight whole phrases effortlessly
  const paintRange = (idx: number) => {
    if (anchorIdx === null) {
      setAnchorIdx(idx);
      paintChar(idx);
      return;
    }
    const start = Math.min(anchorIdx, idx);
    const end = Math.max(anchorIdx, idx);
    setCharColors((prev) => {
      const next = [...prev];
      for (let i = start; i <= end; i++) {
        next[i] = brush;
      }
      return next;
    });
    setAnchorIdx(null);
  };

  const paintAll = () => {
    setCharColors(new Array(chars.length).fill(brush));
    setAnchorIdx(null);
  };

  const handleSave = async () => {
    setSaving(true);
    const ranges = collapseEmphasisColorsToRanges(charColors);
    await userDbDriver.replaceVerseEmphases(bookIndex, chapter, section, flag, version, ranges);
    bumpUserDataRev();
    setSaving(false);
    navigation.goBack();
  };

  const activeBrushMeta = brush ? EMPHASIS_MAP[brush] : null;

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <View
        style={[
          styles.header,
          { paddingTop: Math.max(insets.top, 8), backgroundColor: theme.surface, borderBottomColor: theme.divider },
        ]}
      >
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerBtn}>
          <Ionicons name="arrow-back" size={22} color={theme.text} />
        </TouchableOpacity>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={[styles.headerTitle, { color: theme.text }]}>编辑重点</Text>
          <Text style={[styles.headerSub, { color: theme.textSecondary }]}>
            {book?.name_zh} {chapter}:{section}
          </Text>
        </View>
        <TouchableOpacity onPress={handleSave} disabled={saving} style={[styles.saveBtn, { backgroundColor: theme.accent }]}>
          <Text style={[styles.saveText, { color: theme.accentText }]}>{saving ? '保存中' : '保存'}</Text>
        </TouchableOpacity>
      </View>

      {/* Brush Status Bar */}
      <View style={[styles.statusBanner, { backgroundColor: theme.surfaceElevated, borderBottomColor: theme.divider }]}>
        <View style={styles.statusLeft}>
          <View
            style={[
              styles.brushDot,
              {
                backgroundColor: activeBrushMeta ? activeBrushMeta.color : 'transparent',
                borderColor: activeBrushMeta ? activeBrushMeta.color : theme.textMuted,
              },
            ]}
          />
          <Text style={[styles.statusText, { color: theme.text }]}>
            {activeBrushMeta ? `当前画笔：${activeBrushMeta.name}` : '当前画笔：橡皮擦'}
          </Text>
        </View>
        <TouchableOpacity onPress={paintAll} style={[styles.allBtn, { borderColor: theme.cardBorder }]}>
          <Text style={[styles.allBtnText, { color: theme.accent }]}>{brush ? '整节标色' : '全部擦除'}</Text>
        </TouchableOpacity>
      </View>

      <Text style={[styles.hintText, { color: theme.textSecondary }]}>
        点按单字上色/擦除；长按起止两字可快速批量涂色{anchorIdx !== null ? `（已选起点第 ${anchorIdx + 1} 字，长按终点完成）` : ''}
      </Text>

      {/* Interactive Character Grid (BigBang style) */}
      <ScrollView contentContainerStyle={styles.gridWrap}>
        {chars.map((ch, idx) => {
          const c = charColors[idx];
          const b = c ? EMPHASIS_MAP[c] : null;
          const isAnchor = anchorIdx === idx;
          return (
            <TouchableOpacity
              key={idx}
              onPress={() => paintChar(idx)}
              onLongPress={() => paintRange(idx)}
              style={[
                styles.charTile,
                {
                  backgroundColor: b
                    ? theme.isDark
                      ? b.highlightBgDark
                      : b.highlightBgLight
                    : theme.surface,
                  borderColor: isAnchor ? theme.accent : b ? b.color : theme.cardBorder,
                  borderWidth: isAnchor ? 2 : 1,
                },
              ]}
            >
              <Text maxFontSizeMultiplier={1.2} style={[styles.charText, { color: theme.text }]}>{ch}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Bottom 6-Color Palette + Eraser */}
      <View
        style={[
          styles.paletteBar,
          { paddingBottom: Math.max(insets.bottom, 12), backgroundColor: theme.surface, borderTopColor: theme.divider },
        ]}
      >
        {EMPHASIS_BRUSHES.map((item) => {
          const active = brush === item.type;
          return (
            <TouchableOpacity
              key={item.type}
              onPress={() => setBrush(item.type)}
              style={[
                styles.colorCircle,
                {
                  backgroundColor: item.color,
                  borderColor: active ? theme.text : 'transparent',
                  transform: [{ scale: active ? 1.18 : 1 }],
                },
              ]}
              accessibilityLabel={item.name}
            >
              {active && <Ionicons name="checkmark" size={16} color="#FFFFFF" />}
            </TouchableOpacity>
          );
        })}
        <TouchableOpacity
          onPress={() => setBrush(null)}
          style={[
            styles.eraserBtn,
            {
              backgroundColor: brush === null ? theme.accentSoft : theme.surfaceElevated,
              borderColor: brush === null ? theme.accent : theme.cardBorder,
            },
          ]}
          accessibilityLabel="橡皮擦"
        >
          <Ionicons name="backspace-outline" size={20} color={brush === null ? theme.accent : theme.textSecondary} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerBtn: {
    padding: 8,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  headerSub: {
    fontSize: 12,
  },
  saveBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 14,
  },
  saveText: {
    fontSize: 13,
    fontWeight: '700',
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  statusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brushDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1.5,
  },
  statusText: {
    fontSize: 14,
    fontWeight: '600',
  },
  allBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  allBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  hintText: {
    fontSize: 12,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 6,
  },
  gridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: 14,
    gap: 8,
  },
  charTile: {
    minWidth: 48,
    minHeight: 48,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  charText: {
    fontSize: 20,
    fontWeight: '500',
    includeFontPadding: false,
  },
  paletteBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingTop: 14,
    paddingHorizontal: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  colorCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eraserBtn: {
    width: 40,
    height: 34,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
