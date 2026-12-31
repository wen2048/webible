import React, { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { ThemePalette } from '../constants/themes';
import { BookInfo, LexiconEntry } from '../types/bible';
import { extractScriptureRefs, formatFootnoteText } from '../utils/textHelpers';
import { BottomSheetModal } from './BottomSheetModal';

export type StudySheetContent =
  | {
      kind: 'footnote';
      refLabel: string;
      seq: number;
      note: string;
      allChapterNotes?: { section: number; seq: number; note: string }[];
    }
  | {
      kind: 'bead';
      refLabel: string;
      seq: string;
      bead: string;
    }
  | {
      kind: 'strong';
      testament: 0 | 1;
      sn: string;
      entry: LexiconEntry | null;
      bookIndex: number;
      chapter: number;
      section: number;
    };

interface FootnoteBeadSheetProps {
  content: StudySheetContent | null;
  books: BookInfo[];
  theme: ThemePalette;
  onClose: () => void;
  onJumpToRef: (bookIndex: number, chapter: number, section: number) => void;
  onOpenOriginalStudy?: (bookIndex: number, chapter: number, section: number, sn?: { testament: 0 | 1; sn: string }) => void;
  onNotify: (msg: string) => void;
}

export function FootnoteBeadSheet({
  content,
  books,
  theme,
  onClose,
  onJumpToRef,
  onOpenOriginalStudy,
  onNotify,
}: FootnoteBeadSheetProps) {
  const bodyText = useMemo(() => {
    if (!content) return '';
    if (content.kind === 'footnote') return formatFootnoteText(content.note);
    if (content.kind === 'bead') return content.bead;
    return content.entry?.txt ?? '暂无此 Strong 编号释义';
  }, [content]);

  const refs = useMemo(() => extractScriptureRefs(bodyText, books), [bodyText, books]);

  const title = !content
    ? ''
    : content.kind === 'footnote'
      ? `注解 [${content.seq}]`
      : content.kind === 'bead'
        ? `经节串珠 (${content.seq})`
        : `原文词典 ${content.testament === 0 ? 'H' : 'G'}${content.sn}`;

  const subtitle = !content
    ? ''
    : content.kind === 'strong'
      ? content.entry?.orig ?? (content.testament === 0 ? '旧约希伯来文' : '新约希腊文')
      : content.refLabel;

  const handleCopy = async () => {
    await Clipboard.setStringAsync(`${title} ${subtitle}\n${bodyText}`);
    onNotify('复制成功');
  };

  return (
    <BottomSheetModal
      visible={!!content}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      theme={theme}
      headerRight={
        <TouchableOpacity onPress={handleCopy} style={[styles.copyBtn, { backgroundColor: theme.accentSoft }]}>
          <Ionicons name="copy-outline" size={15} color={theme.accent} />
          <Text style={[styles.copyText, { color: theme.accent }]}>复制</Text>
        </TouchableOpacity>
      }
    >
      {content?.kind === 'strong' && content.entry?.orig ? (
        <View style={[styles.origWordBadge, { backgroundColor: theme.surfaceElevated, borderColor: theme.cardBorder }]}>
          <Text style={[styles.origWordText, { color: theme.text }]}>{content.entry.orig}</Text>
          <Text style={[styles.origMetaText, { color: theme.textSecondary }]}>
            Strong&apos;s {content.testament === 0 ? `H${content.sn} (希伯来文)` : `G${content.sn} (希腊文)`}
          </Text>
        </View>
      ) : null}

      <Text style={[styles.bodyText, { color: theme.text }]}>{bodyText || '（无详细内容）'}</Text>

      {refs.length > 0 && (
        <View style={[styles.refsSection, { borderTopColor: theme.divider }]}>
          <Text style={[styles.refsTitle, { color: theme.textSecondary }]}>
            文中引用经节（点击直达）
          </Text>
          <View style={styles.refsWrap}>
            {refs.slice(0, 24).map((r) => (
              <TouchableOpacity
                key={r.label}
                onPress={() => {
                  onClose();
                  onJumpToRef(r.bookIndex, r.chapter, r.section);
                }}
                style={[styles.refChip, { backgroundColor: theme.accentSoft, borderColor: theme.accent }]}
              >
                <Text style={[styles.refChipText, { color: theme.accent }]}>{r.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      {content?.kind === 'strong' && onOpenOriginalStudy && (
        <TouchableOpacity
          onPress={() => {
            onClose();
            onOpenOriginalStudy(content.bookIndex, content.chapter, content.section, {
              testament: content.testament,
              sn: content.sn,
            });
          }}
          style={[styles.primaryBtn, { backgroundColor: theme.accent }]}
        >
          <Ionicons name="language-outline" size={18} color={theme.accentText} />
          <Text style={[styles.primaryBtnText, { color: theme.accentText }]}>进入原文字汇分析与相关经文</Text>
        </TouchableOpacity>
      )}
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  copyText: {
    fontSize: 13,
    fontWeight: '600',
  },
  origWordBadge: {
    padding: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 12,
    alignItems: 'center',
  },
  origWordText: {
    fontSize: 26,
    fontWeight: '600',
  },
  origMetaText: {
    fontSize: 12,
    marginTop: 4,
  },
  bodyText: {
    fontSize: 16,
    lineHeight: 27,
  },
  refsSection: {
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  refsTitle: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 10,
  },
  refsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  refChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  refChipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  primaryBtn: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '600',
  },
});
