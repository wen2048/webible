import React, { useState } from 'react';
import { Dimensions, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { BIBLE_MAPS } from '../constants/maps';
import { THEMES } from '../constants/themes';
import { RootStackParamList } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';

type Props = NativeStackScreenProps<RootStackParamList, 'MapViewer'>;

const ZOOM_STEPS = [1, 1.75, 2.5, 3.5];

export function MapViewerScreen({ route, navigation }: Props) {
  const insets = useSafeAreaInsets();
  const appearance = useAppStore((s) => s.appearance);
  const theme = THEMES[appearance.theme];
  const map = BIBLE_MAPS.find((m) => m.id === route.params.mapId) ?? BIBLE_MAPS[0];

  const [zoomIdx, setZoomIdx] = useState(0);
  const zoom = ZOOM_STEPS[zoomIdx];
  const screenW = Dimensions.get('window').width;
  const imgW = screenW * zoom;
  const imgH = imgW / map.aspectRatio;

  return (
    <View style={[styles.root, { backgroundColor: '#111111' }]}>
      <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 8) }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={1}>
            {map.title}
          </Text>
          <Text style={styles.sub} numberOfLines={1}>
            {map.subtitle}
          </Text>
        </View>
        <View style={styles.zoomControls}>
          <TouchableOpacity
            onPress={() => setZoomIdx((z) => Math.max(0, z - 1))}
            style={styles.zoomBtn}
            disabled={zoomIdx === 0}
          >
            <Ionicons name="remove" size={18} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.zoomLabel}>{zoom}x</Text>
          <TouchableOpacity
            onPress={() => setZoomIdx((z) => Math.min(ZOOM_STEPS.length - 1, z + 1))}
            style={styles.zoomBtn}
            disabled={zoomIdx === ZOOM_STEPS.length - 1}
          >
            <Ionicons name="add" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        maximumZoomScale={4}
        minimumZoomScale={1}
        contentContainerStyle={styles.canvasWrap}
      >
        <ScrollView horizontal contentContainerStyle={styles.canvasWrap}>
          <Image
            source={map.source}
            style={{ width: imgW, height: imgH }}
            resizeMode="contain"
          />
        </ScrollView>
      </ScrollView>

      <View style={[styles.bottomHint, { paddingBottom: Math.max(insets.bottom, 10), backgroundColor: 'rgba(0,0,0,0.65)' }]}>
        <Text style={{ color: '#CCCCCC', fontSize: 12 }}>
          点击右上角 +/- 放大细节，支持任意方向滑动查看
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingBottom: 10,
    backgroundColor: 'rgba(0,0,0,0.85)',
    gap: 8,
  },
  iconBtn: { padding: 8 },
  title: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  sub: { color: '#AAAAAA', fontSize: 11, marginTop: 1 },
  zoomControls: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 12,
    paddingHorizontal: 4,
  },
  zoomBtn: { padding: 6 },
  zoomLabel: { color: '#FFFFFF', fontSize: 12, fontWeight: '700', minWidth: 34, textAlign: 'center' },
  canvasWrap: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomHint: {
    alignItems: 'center',
    paddingTop: 8,
  },
});
