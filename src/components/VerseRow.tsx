import React, { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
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
  onPressVerse: () => void;
  onLongPressVerse: () => void;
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
  onPressVerse,
  onLongPressVerse,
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

  const fontSize = appearance.fontSize;
  const lineHeight = Math.round(fontSize * 1.82);
  const fontWeight = appearance.boldText ? '600' : '400';

  const sectionLabel =
    verse.flag === 1 ? `${verse.section}上` : verse.flag === 2 ? `${verse.section}下` : `${verse.section}`;

  const rowBg = selected
    ? theme.verseSelectionBg
    : isSpeaking
      ? theme.accentSoft
      : isHighlightedTarget
        ? theme.accentSoft
        : 'transparent';

  return (
    <View>
      {/* Clean book-style outlines matching original WeBible (no noisy stacked vertical lines) */}
      {appearance.showOutline && outlines.length > 0 && (
        <View style={styles.outlineBlock}>
          {outlines.map((o) => {
            const indent = Math.min(3, Math.max(0, o.level - 1)) * 14;
            const isTopLevel = o.level === 1;
            const isSecondLevel = o.level === 2;
            return (
              <Text
                key={o.id}
                style={[
                  styles.outlineText,
                  {
                    paddingLeft: indent,
                    color: isTopLevel ? theme.outlineColor : isSecondLevel ? theme.text : theme.textSecondary,
                    fontSize: Math.max(13, fontSize - (isTopLevel ? 3 : 4)),
                    fontWeight: isTopLevel ? '700' : isSecondLevel ? '600' : '400',
                    marginTop: isTopLevel ? 8 : 2,
                  },
                ]}
              >
                {o.outline}
              </Text>
            );
          })}
        </View>
      )}

      <TouchableOpacity
        activeOpacity={0.75}
        onPress={onPressVerse}
        onLongPress={onLongPressVerse}
        style={[
          styles.verseContainer,
          {
            backgroundColor: rowBg,
            borderBottomColor: appearance.showDivider ? theme.divider : 'transparent',
            borderBottomWidth: appearance.showDivider ? StyleSheet.hairlineWidth : 0,
          },
        ]}
      >
        {/* Left verse number gutter (quiet, book-like, matching original list_item_main) */}
        <View style={styles.gutterCol}>
          {multiSelectMode ? (
            <Ionicons
              name={selected ? 'checkmark-circle' : 'ellipse-outline'}
              size={18}
              color={selected ? theme.accent : theme.textMuted}
              style={{ marginTop: Math.max(4, Math.round((lineHeight - 18) / 2) - 2) }}
            />
          ) : (
            <View style={styles.numStack}>
              <Text
                style={[
                  styles.verseNum,
                  {
                    color: isBookmarked || isSpeaking ? theme.accent : theme.textMuted,
                    fontSize: Math.max(11, fontSize - 6),
                    lineHeight,
                  },
                ]}
              >
                {sectionLabel}
              </Text>
              {isBookmarked && (
                <Ionicons name="star" size={10} color={theme.accent} style={styles.starDot} />
              )}
            </View>
          )}
        </View>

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
                <Text style={[styles.verseText, { color: theme.text, fontSize, lineHeight, fontWeight }]}>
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
                              fontSize: Math.max(12, Math.round(fontSize * 0.72)),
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
                            fontSize: Math.max(11, Math.round(fontSize * 0.68)),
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
                    style={[
                      styles.verseText,
                      {
                        color: theme.text,
                        fontSize: meta.language === 'en-US' ? Math.max(15, fontSize - 2) : fontSize,
                        lineHeight: meta.language === 'en-US' ? Math.round(fontSize * 1.58) : lineHeight,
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
                    lineHeight: Math.round(fontSize * 1.68),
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
                            fontSize: Math.max(10, fontSize - 8),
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

        {/* Right edge note indicator (matches original WeBible ic_note_30dp on right) */}
        {noteCount > 0 && (
          <TouchableOpacity onPress={onPressNotesBadge} hitSlop={8} style={styles.rightNoteCol}>
            <Ionicons name="document-text-outline" size={16} color={theme.accent} />
          </TouchableOpacity>
        )}
      </TouchableOpacity>
    </View>
  );
});

const styles = StyleSheet.create({
  outlineBlock: {
    marginTop: 14,
    marginBottom: 4,
    paddingHorizontal: 22,
    gap: 3,
  },
  outlineText: {
    lineHeight: 23,
    letterSpacing: 0.3,
  },
  verseContainer: {
    flexDirection: 'row',
    paddingLeft: 10,
    paddingRight: 18,
    paddingVertical: 7,
    borderRadius: 6,
  },
  gutterCol: {
    width: 32,
    alignItems: 'center',
  },
  numStack: {
    alignItems: 'center',
  },
  verseNum: {
    fontWeight: '500',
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
    opacity: 0.88,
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
