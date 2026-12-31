import React from 'react';
import { FlatList, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { BIBLE_MAPS } from '../constants/maps';
import { THEMES } from '../constants/themes';
import { RootStackParamList } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';

type Props = NativeStackScreenProps<RootStackParamList, 'Maps'>;

export function MapsScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const appearance = useAppStore((s) => s.appearance);
  const theme = THEMES[appearance.theme];

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <View
        style={[
          styles.topBar,
          { paddingTop: Math.max(insets.top, 8), backgroundColor: theme.surface, borderBottomColor: theme.divider },
        ]}
      >
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={22} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.topTitle, { color: theme.text }]}>圣经图表 ({BIBLE_MAPS.length})</Text>
        <View style={{ width: 38 }} />
      </View>

      <FlatList
        data={BIBLE_MAPS}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item, index }) => (
          <TouchableOpacity
            onPress={() => navigation.navigate('MapViewer', { mapId: item.id })}
            style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}
          >
            <Image source={item.source} style={styles.thumb} resizeMode="cover" />
            <View style={styles.meta}>
              <Text style={[styles.idx, { color: theme.accent }]}>图 {index + 1}</Text>
              <Text style={[styles.title, { color: theme.text }]}>{item.title}</Text>
              <Text style={[styles.sub, { color: theme.textSecondary }]} numberOfLines={2}>
                {item.subtitle}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconBtn: { padding: 8 },
  topTitle: { fontSize: 17, fontWeight: '700' },
  list: { padding: 14, gap: 12, paddingBottom: 32 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  thumb: {
    width: 84,
    height: 64,
    borderRadius: 8,
    backgroundColor: '#E8E3D9',
  },
  meta: { flex: 1, gap: 3 },
  idx: { fontSize: 11, fontWeight: '700' },
  title: { fontSize: 15, fontWeight: '700' },
  sub: { fontSize: 12 },
});
