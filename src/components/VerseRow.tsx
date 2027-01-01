import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { EMPHASIS_MAP, ThemePalette } from '../constants/themes';
import { VERSION_META_MAP } from '../constants/versions';
import { PINYIN_DICT } from '../data/pinyin';
import {
  AppearanceSettings,
  BeadItem,
  BibleVersionId,
  EmphasisRecord,
  FootnoteItem,
  OutlineItem,
  RecoveryVerse,
} from '../types/bible';
import {
  annotatePinyin,
  buildVerseSegments,
  parseStrongVerse,
  toSuperscriptLetters,
  toSuperscriptNumber,
} from '../utils/textHelpers';

interface VerseRowProps {
  verse: RecoveryVerse;
  outlines: OutlineItem[];
  footnotes: FootnoteItem[];
  beads: BeadItem[];
  emphases: EmphasisRecord[];
  extraTranslations: Partial<Record<BibleVersionId, string>>;
  strongCuvText?: string;
  appearance: AppearanceSettings;
  theme: ThemePalette;
  selected: boolean;
  multiSelectMode: boolean;
  isBookmarked: boolean;
  noteCount: number;
  isSpeaking: boolean;
  isHighlightedTarget: boolean;
  onTapBody: () => void;
  onOpenVerseActions: () => void;
  onPressFootnote: (fn: FootnoteItem, resolvedNote: string) => void;
  onPressBead: (bead: BeadItem) => void;
  onPressStrong: (testament: 0 | 1, sn: string) => void;
  onPressNotesBadge: () => void;
}

export const VerseRow = React.memo(function VerseRow({
  verse,
  outlines,
  footnotes,
  beads,
  emphases,
  extraTranslations,
  strongCuvText,
  appearance,
  theme,
  selected,
  multiSelectMode,
  isBookmarked,
  noteCount,
  isSpeaking,
  isHighlightedTarget,
  onTapBody,
  onOpenVerseActions,
  onPressFootnote,
  onPressBead,
  onPressStrong,
  onPressNotesBadge,
}: VerseRowProps) {
  const showRcuv = appearance.enabledVersions.includes('rcuv');
  const otherVersions = appearance.enabledVersions.filter((v) => v !== 'rcuv');
  const isCompareMode = appearance.enabledVersions.length > 1;

  const segments = useMemo(
    () =>
      buildVerseSegments(
        verse.content,
        footnotes,
        beads,
        emphases,
        appearance.showFootnote,
        appearance.showBead
      ),
    [verse.content, footnotes, beads, emphases, appearance.showFootnote, appearance.showBead]
  );

  const pinyinPairs = useMemo(() => {
    if (!appearance.showPinyin || !showRcuv) return null;
    return annotatePinyin(verse.content, PINYIN_DICT);
  }, [appearance.showPinyin, showRcuv, verse.content]);

  const strongTokens = useMemo(() => {
    if (!appearance.showOriginalDictCompare || !strongCuvText) return null;
    return parseStrongVerse(strongCuvText);
  }, [appearance.showOriginalDictCompare, strongCuvText]);

  const { fontScale } = useWindowDimensions();
  const effectiveScale = Math.min(Math.max(fontScale || 1, 1), 1.25);

  const fontSize = appearance.fontSize;
  const lineHeight = Math.round(fontSize * 1.72);
  const fontWeight = appearance.boldText ? '600' : '400';

  // Dynamic gutter scales cleanly with BOTH in-app font size AND Android/iOS system fontScale
  const verseNumSize = Math.max(13, Math.min(20, Math.round(fontSize * 0.65)));
  const gutterWidth = Math.max(42, Math.round(verseNumSize * effectiveScale * 2.4));

  const sectionLabel =
    verse.flag === 1 ? `${verse.section}上` : verse.flag === 2 ? `${verse.section}下` : `${verse.section}`;

  const speakingBg = theme.isDark ? 'rgba(224, 104, 96, 0.24)' : 'rgba(215, 88, 80, 0.16)';
  const rowBg = selected
    ? theme.verseSelectionBg
    : isSpeaking
      ? speakingBg
      : isHighlightedTarget
        ? theme.accentSoft
        : 'transparent';

  return (
    <View>
      {/* Original WeBible style soft tinted outline band */}
      {appearance.showOutline && outlines.length > 0 && (
        <View style={[styles.outlineBand, { backgroundColor: theme.surfaceElevated }]}>
          {outlines.map((o) => {
            const indent = Math.min(2, Math.max(0, o.level - 1)) * 12;
            const isMajor = o.level <= 2;
            return (
              <Text
                key={o.id}
                maxFontSizeMultiplier={1.25}
                style={[
                  styles.outlineText,
                  {
                    paddingLeft: indent,
                    color: isMajor ? theme.text : theme.textSecondary,
                    fontSize: Math.max(14, Math.min(24, fontSize - 4)),
                    lineHeight: Math.round(Math.max(14, Math.min(24, fontSize - 4)) * 1.55),
                    fontWeight: o.level === 1 ? '700' : '500',
                  },
                ]}
              >
                {o.outline}
              </Text>
            );
          })}
        </View>
      )}

      <Pressable
        onPress={onTapBody}
        onLongPress={onOpenVerseActions}
        delayLongPress={280}
        style={[
          styles.verseContainer,
          {
            backgroundColor: rowBg,
            borderLeftWidth: isSpeaking ? 4 : 0,
            borderLeftColor: isSpeaking ? theme.accent : 'transparent',
            paddingLeft: isSpeaking ? 8 : 12,
            borderBottomColor: appearance.showDivider ? theme.divider : 'transparent',
            borderBottomWidth: appearance.showDivider ? StyleSheet.hairlineWidth : 0,
          },
        ]}
      >
        {/* Tap verse number directly to open verse actions / footnotes */}
        <TouchableOpacity
          onPress={onOpenVerseActions}
          hitSlop={6}
          style={[styles.gutterCol, { width: gutterWidth }]}
          accessibilityLabel={`第${sectionLabel}节操作`}
        >
          {multiSelectMode ? (
            <Ionicons
              name={selected ? 'checkmark-circle' : 'ellipse-outline'}
              size={20}
              color={selected ? theme.accent : theme.textMuted}
              style={{ marginTop: Math.max(4, Math.round((lineHeight - 20) / 2) - 2) }}
            />
          ) : (
            <View style={styles.numStack}>
              <Text
                maxFontSizeMultiplier={1.25}
                numberOfLines={1}
                style={[
                  styles.verseNum,
                  {
                    color: isSpeaking || isBookmarked ? theme.accent : theme.textSecondary,
                    fontSize: verseNumSize,
                    lineHeight,
                    fontWeight: isSpeaking ? '800' : '500',
                  },
                ]}
              >
                {sectionLabel}
              </Text>
              {isBookmarked && (
                <Ionicons name="star" size={11} color={theme.accent} style={styles.starDot} />
              )}
            </View>
          )}
        </TouchableOpacity>

        {/* Main scripture text column */}
        <View style={styles.bodyCol}>
          {showRcuv && (
            <View>
              {isCompareMode && (
                <Text style={[styles.verTag, { color: theme.accent }]}>恢复本</Text>
              )}

              {pinyinPairs ? (
                <View style={styles.pinyinWrap}>
                  {pinyinPairs.map((pair, idx) => (
                    <View key={idx} style={styles.pinyinCell}>
                      <Text style={[styles.pinyinTop, { color: theme.textSecondary }]}>
                        {pair.pinyin || ' '}
                      </Text>
                      <Text style={{ color: theme.text, fontSize, fontWeight }}>{pair.char}</Text>
                    </View>
                  ))}
                </View>
              ) : (
                <Text
                  maxFontSizeMultiplier={1.25}
                  style={[styles.verseText, { color: theme.text, fontSize, lineHeight, fontWeight }]}
                >
                  {segments.map((seg, idx) => {
                    if (seg.kind === 'text') {
                      const brush = seg.emphasis ? EMPHASIS_MAP[seg.emphasis] : undefined;
                      const bgColor = brush
                        ? theme.isDark
                          ? brush.highlightBgDark
                          : brush.highlightBgLight
                        : undefined;
                      return (
                        <Text
                          key={idx}
                          style={
                            brush
                              ? {
                                  backgroundColor: bgColor,
                                  color: theme.text,
                                  borderRadius: 3,
                                }
                              : undefined
                          }
                        >
                          {seg.text}
                        </Text>
                      );
                    }
                    if (seg.kind === 'footnote') {
                      return (
                        <Text
                          key={idx}
                          onPress={() => onPressFootnote(seg.footnote, seg.resolvedNote)}
                          style={[
                            styles.supFootnote,
                            {
                              color: theme.footnoteColor,
                              fontSize: Math.max(12, Math.round(fontSize * 0.65)),
                            },
                          ]}
                        >
                          {toSuperscriptNumber(seg.footnote.seq)}
                        </Text>
                      );
                    }
                    return (
                      <Text
                        key={idx}
                        onPress={() => onPressBead(seg.bead)}
                        style={[
                          styles.supBead,
                          {
                            color: theme.textSecondary,
                            fontSize: Math.max(11, Math.round(fontSize * 0.62)),
                          },
                        ]}
                      >
                        {toSuperscriptLetters(seg.bead.seq)}
                      </Text>
                    );
                  })}
                </Text>
              )}
            </View>
          )}

          {/* Extra translations (only render once per section when flag !== 2) */}
          {verse.flag !== 2 &&
            otherVersions.map((verId) => {
              const txt = extraTranslations[verId];
              if (!txt) return null;
              const meta = VERSION_META_MAP[verId];
              return (
                <View
                  key={verId}
                  style={isCompareMode ? [styles.parallelBox, { borderLeftColor: theme.divider }] : undefined}
                >
                  {isCompareMode && (
                    <Text style={[styles.verTag, { color: theme.textSecondary }]}>{meta.shortName}</Text>
                  )}
                  <Text
                    maxFontSizeMultiplier={1.25}
                    style={[
                      styles.verseText,
                      {
                        color: theme.text,
                        fontSize: meta.language === 'en-US' ? Math.max(15, fontSize - 2) : fontSize,
                        lineHeight: meta.language === 'en-US' ? Math.round(fontSize * 1.55) : lineHeight,
                        fontWeight,
                      },
                    ]}
                  >
                    {txt}
                  </Text>
                </View>
              );
            })}

          {/* Original Strong's dictionary inline compare (opt-in only) */}
          {verse.flag !== 2 && strongTokens && (
            <View style={[styles.strongBox, { backgroundColor: theme.surfaceElevated, borderColor: theme.cardBorder }]}>
              <Text style={[styles.verTag, { color: theme.textSecondary }]}>原文词典（点击编号查释义）</Text>
              <Text
                style={[
                  styles.verseText,
                  {
                    color: theme.text,
                    fontSize: Math.max(15, fontSize - 3),
                    lineHeight: Math.round(fontSize * 1.65),
                  },
                ]}
              >
                {strongTokens.map((tok, idx) => (
                  <React.Fragment key={idx}>
                    <Text>{tok.text}</Text>
                    {tok.strongs
                      .filter((s) => !s.isTense)
                      .map((s, sIdx) => (
                        <Text
                          key={`${idx}-${sIdx}`}
                          onPress={() => onPressStrong(s.testament, s.sn)}
                          style={{
                            color: theme.accent,
                            fontSize: Math.max(11, fontSize - 8),
                            fontWeight: '500',
                          }}
                        >
                          {` ${s.raw} `}
                        </Text>
                      ))}
                  </React.Fragment>
                ))}
              </Text>
            </View>
          )}
        </View>

        {noteCount > 0 && (
          <TouchableOpacity onPress={onPressNotesBadge} hitSlop={8} style={styles.rightNoteCol}>
            <Ionicons name="document-text-outline" size={16} color={theme.accent} />
          </TouchableOpacity>
        )}
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  outlineBand: {
    marginTop: 8,
    marginBottom: 6,
    paddingHorizontal: 22,
    paddingVertical: 12,
    gap: 5,
  },
  outlineText: {
    letterSpacing: 0.3,
  },
  verseContainer: {
    flexDirection: 'row',
    paddingRight: 18,
    paddingVertical: 9,
  },
  gutterCol: {
    alignItems: 'center',
    marginRight: 6,
  },
  numStack: {
    alignItems: 'center',
  },
  verseNum: {
    fontVariant: ['tabular-nums'],
  },
  starDot: {
    marginTop: -6,
  },
  bodyCol: {
    flex: 1,
    gap: 8,
  },
  rightNoteCol: {
    width: 24,
    alignItems: 'center',
    paddingTop: 8,
  },
  verTag: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.3,
    marginBottom: 2,
    opacity: 0.85,
  },
  verseText: {
    letterSpacing: 0.4,
  },
  supFootnote: {
    fontWeight: '600',
    opacity: 0.85,
  },
  supBead: {
    fontWeight: '500',
    opacity: 0.72,
  },
  parallelBox: {
    borderLeftWidth: 2,
    paddingLeft: 10,
    marginTop: 2,
  },
  strongBox: {
    marginTop: 4,
    padding: 10,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pinyinWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
  },
  pinyinCell: {
    alignItems: 'center',
    marginRight: 3,
    marginBottom: 6,
  },
  pinyinTop: {
    fontSize: 10,
    lineHeight: 13,
  },
});
