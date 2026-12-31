import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ThemePalette } from '../constants/themes';
import { BookInfo, RecoveryVerse } from '../types/bible';
import { BottomSheetModal } from './BottomSheetModal';

interface VerseActionSheetProps {
  verse: RecoveryVerse | null;
  book: BookInfo | undefined;
  footnoteCount: number;
  isBookmarked: boolean;
  showOriginalDictCompare: boolean;
  theme: ThemePalette;
  onClose: () => void;
  onViewFootnotes: () => void;
  onSpeakFromHere: () => void;
  onStartMultiSelect: () => void;
  onCopy: () => void;
  onEditEmphasis: () => void;
  onAddNote: () => void;
  onToggleBookmark: () => void;
  onToggleOriginalDict: () => void;
  onOpenOriginalStudy: () => void;
  onShare: () => void;
}

export function VerseActionSheet({
  verse,
  book,
  footnoteCount,
  isBookmarked,
  showOriginalDictCompare,
  theme,
  onClose,
  onViewFootnotes,
  onSpeakFromHere,
  onStartMultiSelect,
  onCopy,
  onEditEmphasis,
  onAddNote,
  onToggleBookmark,
  onToggleOriginalDict,
  onOpenOriginalStudy,
  onShare,
}: VerseActionSheetProps) {
  if (!verse || !book) return null;

  const refTitle = `${book.name_zh} ${verse.chapter}:${verse.section}${verse.flag === 1 ? '上' : verse.flag === 2 ? '下' : ''}`;

  const actions: { icon: keyof typeof Ionicons.glyphMap; label: string; color?: string; onPress: () => void }[] = [
    ...(footnoteCount > 0
      ? [
          {
            icon: 'document-text-outline' as const,
            label: `查看本节恢复本注解（${footnoteCount}条）`,
            color: theme.accent,
            onPress: onViewFootnotes,
          },
        ]
      : []),
    { icon: 'volume-high-outline', label: '从本节开始朗读', color: theme.accent, onPress: onSpeakFromHere },
    { icon: 'copy-outline', label: '复制经文', onPress: onCopy },
    { icon: 'color-wand-outline', label: '编辑重点（6色画笔）', color: '#E94729', onPress: onEditEmphasis },
    { icon: 'create-outline', label: '新增 / 查看笔记', color: '#206AC8', onPress: onAddNote },
    {
      icon: isBookmarked ? 'bookmark' : 'bookmark-outline',
      label: isBookmarked ? '取消收藏' : '添加至收藏夹',
      color: theme.accent,
      onPress: onToggleBookmark,
    },
    { icon: 'checkbox-outline', label: '开启多选', onPress: onStartMultiSelect },
    { icon: 'language-outline', label: '查看原文字汇分析', color: '#8223C7', onPress: onOpenOriginalStudy },
    {
      icon: 'book-outline',
      label: showOriginalDictCompare ? '关闭原文词典对照' : '开启原文词典对照',
      onPress: onToggleOriginalDict,
    },
    { icon: 'share-social-outline', label: '分享至……', onPress: onShare },
  ];

  return (
    <BottomSheetModal
      visible={!!verse}
      onClose={onClose}
      title={refTitle}
      subtitle={verse.content.slice(0, 42) + (verse.content.length > 42 ? '…' : '')}
      theme={theme}
    >
      <View style={styles.grid}>
        {actions.map((a) => (
          <TouchableOpacity
            key={a.label}
            onPress={() => {
              onClose();
              a.onPress();
            }}
            style={[styles.actionBtn, { backgroundColor: theme.surfaceElevated, borderColor: theme.cardBorder }]}
          >
            <Ionicons name={a.icon} size={20} color={a.color ?? theme.text} />
            <Text style={[styles.actionLabel, { color: theme.text }]} numberOfLines={1}>
              {a.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  grid: {
    gap: 8,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  actionLabel: {
    fontSize: 15,
    fontWeight: '500',
  },
});
