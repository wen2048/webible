import React, { useEffect, useRef } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as Speech from 'expo-speech';
import { Ionicons } from '@expo/vector-icons';
import { ThemePalette } from '../constants/themes';
import { BookInfo, RecoveryVerse } from '../types/bible';

interface AudioPlayerBarProps {
  visible: boolean;
  book: BookInfo | undefined;
  chapter: number;
  verses: RecoveryVerse[];
  isSpeaking: boolean;
  speakingSection: number | null;
  speechRate: number;
  repeatMode: 'sequence' | 'single';
  theme: ThemePalette;
  onStateChange: (patch: {
    isSpeaking?: boolean;
    speakingSection?: number | null;
    speechRate?: number;
    repeatMode?: 'sequence' | 'single';
  }) => void;
  onPrevChapter: () => void;
  onNextChapter: () => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

const RATES = [0.8, 1.0, 1.2, 1.5];

export function AudioPlayerBar({
  visible,
  book,
  chapter,
  verses,
  isSpeaking,
  speakingSection,
  speechRate,
  repeatMode,
  theme,
  onStateChange,
  onPrevChapter,
  onNextChapter,
  onClose,
  onNotify,
}: AudioPlayerBarProps) {
  const activeRunId = useRef(0);

  const stopPlayback = () => {
    activeRunId.current += 1;
    Speech.stop();
    onStateChange({ isSpeaking: false, speakingSection: null });
  };

  useEffect(() => {
    // Stop when chapter changes or unmounts
    return () => {
      activeRunId.current += 1;
      Speech.stop();
    };
  }, [book?.id, chapter]);

  const speakFromIndex = (startIndex: number, rate: number, mode: 'sequence' | 'single') => {
    if (!verses.length) return;
    const runId = ++activeRunId.current;
    Speech.stop();

    const playNext = (idx: number) => {
      if (activeRunId.current !== runId) return;
      if (idx >= verses.length) {
        if (mode === 'single') {
          playNext(0);
        } else {
          onStateChange({ isSpeaking: false, speakingSection: null });
          onNextChapter();
        }
        return;
      }
      const v = verses[idx];
      onStateChange({ isSpeaking: true, speakingSection: v.section });
      Speech.speak(v.content, {
        language: 'zh-CN',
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

    playNext(startIndex);
  };

  const togglePlay = () => {
    if (isSpeaking) {
      stopPlayback();
      return;
    }
    const startIdx = speakingSection ? Math.max(0, verses.findIndex((v) => v.section === speakingSection)) : 0;
    speakFromIndex(startIdx, speechRate, repeatMode);
  };

  const cycleRate = () => {
    const nextRate = RATES[(RATES.indexOf(speechRate) + 1) % RATES.length];
    onStateChange({ speechRate: nextRate });
    if (isSpeaking) {
      const idx = speakingSection ? Math.max(0, verses.findIndex((v) => v.section === speakingSection)) : 0;
      speakFromIndex(idx, nextRate, repeatMode);
    }
  };

  const toggleRepeat = () => {
    const nextMode = repeatMode === 'sequence' ? 'single' : 'sequence';
    onStateChange({ repeatMode: nextMode });
    onNotify(nextMode === 'sequence' ? '切换到顺序播放' : '切换到本章循环播放');
  };

  if (!visible) return null;

  return (
    <View style={[styles.container, { backgroundColor: theme.surface, borderTopColor: theme.divider }]}>
      <View style={styles.topRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
            {book ? `${book.name_zh} 第${chapter}章` : '语音朗读'}
            {speakingSection ? ` · 第${speakingSection}节` : ''}
          </Text>
          <Text style={[styles.sub, { color: theme.textSecondary }]}>离线语音朗读（系统 TTS）</Text>
        </View>
        <TouchableOpacity onPress={cycleRate} style={[styles.ratePill, { backgroundColor: theme.accentSoft }]}>
          <Text style={[styles.rateText, { color: theme.accent }]}>{speechRate.toFixed(1)}x</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => {
            stopPlayback();
            onClose();
          }}
          style={styles.iconBtn}
        >
          <Ionicons name="close" size={20} color={theme.textSecondary} />
        </TouchableOpacity>
      </View>

      <View style={styles.controlsRow}>
        <TouchableOpacity onPress={toggleRepeat} style={styles.iconBtn}>
          <Ionicons
            name={repeatMode === 'single' ? 'repeat' : 'list-outline'}
            size={21}
            color={repeatMode === 'single' ? theme.accent : theme.textSecondary}
          />
        </TouchableOpacity>

        <View style={styles.mainControls}>
          <TouchableOpacity
            onPress={() => {
              stopPlayback();
              onPrevChapter();
            }}
            style={styles.iconBtn}
          >
            <Ionicons name="play-skip-back" size={22} color={theme.text} />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={togglePlay}
            style={[styles.playBtn, { backgroundColor: theme.accent }]}
          >
            <Ionicons name={isSpeaking ? 'pause' : 'play'} size={22} color={theme.accentText} />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              stopPlayback();
              onNextChapter();
            }}
            style={styles.iconBtn}
          >
            <Ionicons name="play-skip-forward" size={22} color={theme.text} />
          </TouchableOpacity>
        </View>

        <Text style={[styles.modeHint, { color: theme.textMuted }]}>
          {repeatMode === 'single' ? '循环' : '顺序'}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
  },
  sub: {
    fontSize: 11,
    marginTop: 1,
  },
  ratePill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
  },
  rateText: {
    fontSize: 12,
    fontWeight: '700',
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  mainControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
  },
  iconBtn: {
    padding: 6,
  },
  playBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeHint: {
    fontSize: 11,
    width: 32,
    textAlign: 'right',
  },
});
