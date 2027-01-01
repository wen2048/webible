import React, { useEffect, useRef } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Speech from 'expo-speech';
import { Ionicons } from '@expo/vector-icons';
import { ThemePalette } from '../constants/themes';
import { VERSION_META_MAP } from '../constants/versions';
import { BibleVersionId, BookInfo, RecoveryVerse } from '../types/bible';

interface AudioPlayerBarProps {
  visible: boolean;
  chromeVisible: boolean;
  book: BookInfo | undefined;
  chapter: number;
  verses: RecoveryVerse[];
  primaryVersion: BibleVersionId;
  extraTranslations: Record<string, Record<number, string>>;
  isSpeaking: boolean;
  speakingSection: number | null;
  speechRate: number;
  repeatMode: 'sequence' | 'single';
  speakTrigger: { section: number; nonce: number } | null;
  theme: ThemePalette;
  onStateChange: (patch: {
    isSpeaking?: boolean;
    speakingSection?: number | null;
    speechRate?: number;
    repeatMode?: 'sequence' | 'single';
  }) => void;
  onRevealChrome: () => void;
  onPrevChapter: () => void;
  onNextChapter: () => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

const RATES = [0.8, 1.0, 1.2, 1.5];

export function AudioPlayerBar({
  visible,
  chromeVisible,
  book,
  chapter,
  verses,
  primaryVersion,
  extraTranslations,
  isSpeaking,
  speakingSection,
  speechRate,
  repeatMode,
  speakTrigger,
  theme,
  onStateChange,
  onRevealChrome,
  onPrevChapter,
  onNextChapter,
  onClose,
  onNotify,
}: AudioPlayerBarProps) {
  const insets = useSafeAreaInsets();
  const activeRunId = useRef(0);
  const lastTriggerNonce = useRef<number>(0);

  // Build deduplicated spoken queue respecting active translation
  const buildSpokenItems = () => {
    if (primaryVersion === 'rcuv') {
      return verses.map((v) => ({ section: v.section, text: v.content }));
    }
    const verMap = extraTranslations[primaryVersion] ?? {};
    const seen = new Set<number>();
    const out: { section: number; text: string }[] = [];
    for (const v of verses) {
      if (seen.has(v.section)) continue;
      seen.add(v.section);
      const txt = verMap[v.section] ?? v.content;
      if (txt) out.push({ section: v.section, text: txt });
    }
    return out;
  };

  const stopPlayback = () => {
    activeRunId.current += 1;
    Speech.stop();
    onStateChange({ isSpeaking: false, speakingSection: null });
  };

  useEffect(() => {
    return () => {
      activeRunId.current += 1;
      Speech.stop();
    };
  }, [book?.id, chapter]);

  const speakFromSection = (targetSection: number, rate: number, mode: 'sequence' | 'single') => {
    const queue = buildSpokenItems();
    if (queue.length === 0) return;
    const startIdx = Math.max(
      0,
      queue.findIndex((q) => q.section >= targetSection)
    );
    const runId = ++activeRunId.current;
    const lang = VERSION_META_MAP[primaryVersion]?.language ?? 'zh-CN';
    Speech.stop();

    const playNext = (idx: number) => {
      if (activeRunId.current !== runId) return;
      if (idx >= queue.length) {
        if (mode === 'single') {
          playNext(0);
        } else {
          onStateChange({ isSpeaking: false, speakingSection: null });
          onNextChapter();
        }
        return;
      }
      const item = queue[idx];
      onStateChange({ isSpeaking: true, speakingSection: item.section });
      Speech.speak(item.text, {
        language: lang,
        rate,
        onDone: () => playNext(idx + 1),
        onStopped: () => {},
        onError: () => {
          if (activeRunId.current === runId) {
            onStateChange({ isSpeaking: false, speakingSection: null });
          }
        },
      });
    };

    playNext(startIdx);
  };

  // Triggered by "从本节开始朗读" or tapping bottom "朗读"
  useEffect(() => {
    if (!speakTrigger || speakTrigger.nonce === lastTriggerNonce.current || verses.length === 0) return;
    lastTriggerNonce.current = speakTrigger.nonce;
    speakFromSection(speakTrigger.section, speechRate, repeatMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speakTrigger, verses.length]);

  const togglePlay = () => {
    if (isSpeaking) {
      stopPlayback();
      return;
    }
    speakFromSection(speakingSection ?? 1, speechRate, repeatMode);
  };

  const cycleRate = () => {
    const nextRate = RATES[(RATES.indexOf(speechRate) + 1) % RATES.length];
    onStateChange({ speechRate: nextRate });
    if (isSpeaking) {
      speakFromSection(speakingSection ?? 1, nextRate, repeatMode);
    }
  };

  const toggleRepeat = () => {
    const nextMode = repeatMode === 'sequence' ? 'single' : 'sequence';
    onStateChange({ repeatMode: nextMode });
    onNotify(nextMode === 'sequence' ? '切换到顺序播放' : '切换到本章循环播放');
  };

  if (!visible && !isSpeaking) return null;

  // Full-screen reading mode: ultra-compact floating pill that never blocks big-font scripture!
  if (!chromeVisible) {
    if (!isSpeaking) return null;
    return (
      <View
        style={[
          styles.floatingPill,
          {
            bottom: Math.max(insets.bottom, 16) + 8,
            backgroundColor: theme.surface,
            borderColor: theme.accent,
          },
        ]}
      >
        <TouchableOpacity onPress={togglePlay} style={[styles.pillPlayBtn, { backgroundColor: theme.accent }]}>
          <Ionicons name="pause" size={14} color="#FFFFFF" />
        </TouchableOpacity>
        <TouchableOpacity onPress={onRevealChrome} style={styles.pillTextBtn}>
          <Text maxFontSizeMultiplier={1.15} style={[styles.pillText, { color: theme.text }]} numberOfLines={1}>
            朗读 第{speakingSection ?? 1}节
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Chrome-visible mode: sleek single-row compact player docked right above the text-only bottom bar
  return (
    <View
      style={[
        styles.dockBar,
        {
          bottom: Math.max(insets.bottom, 10) + 46,
          backgroundColor: theme.surface,
          borderTopColor: theme.divider,
        },
      ]}
    >
      <TouchableOpacity onPress={toggleRepeat} style={styles.compactBtn}>
        <Text maxFontSizeMultiplier={1.15} style={[styles.compactLabel, { color: repeatMode === 'single' ? theme.accent : theme.textSecondary }]}>
          {repeatMode === 'single' ? '循环' : '顺序'}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        onPress={() => {
          stopPlayback();
          onPrevChapter();
        }}
        style={styles.iconBtn}
      >
        <Ionicons name="play-skip-back" size={19} color={theme.text} />
      </TouchableOpacity>

      <TouchableOpacity onPress={togglePlay} style={[styles.playBtn, { backgroundColor: theme.accent }]}>
        <Ionicons name={isSpeaking ? 'pause' : 'play'} size={19} color={theme.accentText} />
      </TouchableOpacity>

      <TouchableOpacity
        onPress={() => {
          stopPlayback();
          onNextChapter();
        }}
        style={styles.iconBtn}
      >
        <Ionicons name="play-skip-forward" size={19} color={theme.text} />
      </TouchableOpacity>

      <TouchableOpacity onPress={cycleRate} style={[styles.ratePill, { backgroundColor: theme.accentSoft }]}>
        <Text maxFontSizeMultiplier={1.15} style={[styles.rateText, { color: theme.accent }]}>{speechRate.toFixed(1)}x</Text>
      </TouchableOpacity>

      <Text maxFontSizeMultiplier={1.15} style={[styles.secHint, { color: theme.textSecondary }]} numberOfLines={1}>
        {speakingSection ? `第${speakingSection}节` : '就绪'}
      </Text>

      <TouchableOpacity
        onPress={() => {
          stopPlayback();
          onClose();
        }}
        style={styles.iconBtn}
      >
        <Ionicons name="close" size={18} color={theme.textSecondary} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  floatingPill: {
    position: 'absolute',
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 6,
    paddingRight: 12,
    paddingVertical: 6,
    borderRadius: 22,
    borderWidth: 1,
    gap: 8,
    elevation: 8,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 6,
    zIndex: 40,
  },
  pillPlayBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillTextBtn: {
    paddingVertical: 2,
  },
  pillText: {
    fontSize: 13,
    fontWeight: '700',
  },
  dockBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    zIndex: 35,
  },
  compactBtn: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  compactLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  iconBtn: {
    padding: 6,
  },
  playBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ratePill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  rateText: {
    fontSize: 12,
    fontWeight: '700',
  },
  secHint: {
    fontSize: 12,
    minWidth: 42,
    textAlign: 'center',
  },
});
