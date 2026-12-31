import React, { useState } from 'react';
import { StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ThemePalette } from '../constants/themes';
import { BIBLE_VERSIONS } from '../constants/versions';
import { BibleVersionId } from '../types/bible';
import { BottomSheetModal } from './BottomSheetModal';

interface VersionCompareSheetProps {
  visible: boolean;
  onClose: () => void;
  enabledVersions: BibleVersionId[];
  showOriginalDictCompare: boolean;
  theme: ThemePalette;
  onSelectSingleVersion: (version: BibleVersionId) => void;
  onToggleVersion: (version: BibleVersionId) => boolean;
  onToggleOriginalDict: (v: boolean) => void;
  onNotify: (msg: string) => void;
}

export function VersionCompareSheet({
  visible,
  onClose,
  enabledVersions,
  showOriginalDictCompare,
  theme,
  onSelectSingleVersion,
  onToggleVersion,
  onToggleOriginalDict,
  onNotify,
}: VersionCompareSheetProps) {
  const [compareMode, setCompareMode] = useState(enabledVersions.length > 1);

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      title="圣经译本"
      subtitle={compareMode ? '多译本对照模式：可勾选多个译本同屏对照' : '单译本阅读模式：点击直接切换译本'}
      theme={theme}
    >
      {/* Mode switcher: Single version vs Multi-version compare */}
      <View style={[styles.modeBar, { backgroundColor: theme.segmentBg }]}>
        <TouchableOpacity
          onPress={() => {
            setCompareMode(false);
            if (enabledVersions.length > 1) {
              onSelectSingleVersion(enabledVersions[0]);
            }
          }}
          style={[styles.modeBtn, !compareMode && { backgroundColor: theme.segmentActiveBg }]}
        >
          <Text style={[styles.modeText, { color: !compareMode ? theme.accent : theme.textSecondary }]}>
            单译本阅读
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setCompareMode(true)}
          style={[styles.modeBtn, compareMode && { backgroundColor: theme.segmentActiveBg }]}
        >
          <Text style={[styles.modeText, { color: compareMode ? theme.accent : theme.textSecondary }]}>
            多译本对照
          </Text>
        </TouchableOpacity>
      </View>

      <View style={[styles.listCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.cardBorder }]}>
        {BIBLE_VERSIONS.map((v, idx) => {
          const checked = enabledVersions.includes(v.id);
          return (
            <TouchableOpacity
              key={v.id}
              onPress={() => {
                if (!compareMode) {
                  onSelectSingleVersion(v.id);
                  onClose();
                } else {
                  const ok = onToggleVersion(v.id);
                  if (!ok) onNotify('请至少选择一个译本');
                }
              }}
              style={[
                styles.row,
                idx < BIBLE_VERSIONS.length - 1 && {
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderBottomColor: theme.divider,
                },
              ]}
            >
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={[styles.name, { color: checked ? theme.accent : theme.text }]}>{v.name}</Text>
                <Text style={[styles.desc, { color: theme.textSecondary }]}>{v.description}</Text>
              </View>
              {compareMode ? (
                <Ionicons
                  name={checked ? 'checkbox' : 'square-outline'}
                  size={23}
                  color={checked ? theme.accent : theme.textMuted}
                />
              ) : (
                <Ionicons
                  name={checked ? 'checkmark-circle' : 'ellipse-outline'}
                  size={22}
                  color={checked ? theme.accent : theme.textMuted}
                />
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      <View
        style={[
          styles.origRow,
          { backgroundColor: theme.surfaceElevated, borderColor: theme.cardBorder },
        ]}
      >
        <View style={{ flex: 1, paddingRight: 12 }}>
          <Text style={[styles.name, { color: theme.text }]}>原文词典对照（Strong&apos;s 编号）</Text>
          <Text style={[styles.desc, { color: theme.textSecondary }]}>
            开启后在每节下方显示带原文编号的和合本，日常阅读建议关闭
          </Text>
        </View>
        <Switch
          value={showOriginalDictCompare}
          onValueChange={onToggleOriginalDict}
          trackColor={{ false: theme.divider, true: theme.accent }}
          thumbColor="#FFFFFF"
        />
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  modeBar: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 10,
    marginBottom: 12,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 8,
    alignItems: 'center',
  },
  modeText: {
    fontSize: 13,
    fontWeight: '700',
  },
  listCard: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  name: {
    fontSize: 15,
    fontWeight: '600',
  },
  desc: {
    fontSize: 12,
    marginTop: 2,
  },
  origRow: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
