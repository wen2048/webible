import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, TextInput, View } from 'react-native';

// Belt-and-suspenders cap for Android/iOS extreme system font scales (1.6x-2.0x elder mode)
// so secondary labels, dialogs, and inputs never clip while still scaling comfortably up to 1.25x.
const TextAny = Text as unknown as { defaultProps?: Record<string, unknown> };
TextAny.defaultProps = { ...(TextAny.defaultProps ?? {}), maxFontSizeMultiplier: 1.25 };
const TextInputAny = TextInput as unknown as { defaultProps?: Record<string, unknown> };
TextInputAny.defaultProps = { ...(TextInputAny.defaultProps ?? {}), maxFontSizeMultiplier: 1.25 };
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Font from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { THEMES } from './src/constants/themes';
import { getBooks, initDatabases } from './src/db/bibleRepo';
import { RootStackParamList } from './src/navigation/types';
import { BackupScreen } from './src/screens/BackupScreen';
import { BookInfoScreen } from './src/screens/BookInfoScreen';
import { EmphasisEditorScreen } from './src/screens/EmphasisEditorScreen';
import { MapsScreen } from './src/screens/MapsScreen';
import { MapViewerScreen } from './src/screens/MapViewerScreen';
import { MoreScreen } from './src/screens/MoreScreen';
import { NotesScreen } from './src/screens/NotesScreen';
import { OriginalStudyScreen } from './src/screens/OriginalStudyScreen';
import { PrivacyScreen } from './src/screens/PrivacyScreen';
import { ReaderScreen } from './src/screens/ReaderScreen';
import { ReadingPlanDayScreen } from './src/screens/ReadingPlanDayScreen';
import { ReadingPlanScreen } from './src/screens/ReadingPlanScreen';
import { SearchScreen } from './src/screens/SearchScreen';
import { useAppStore } from './src/store/useAppStore';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const SPLASH_ICON = require('./assets/images/icon.png');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const FONT_HEBREW = require('./assets/fonts/cobsh.ttf');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const FONT_GREEK = require('./assets/fonts/cobsg.ttf');

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function App() {
  const ready = useAppStore((s) => s.ready);
  const appearance = useAppStore((s) => s.appearance);
  const setReady = useAppStore((s) => s.setReady);
  const setBooks = useAppStore((s) => s.setBooks);
  const hydratePreferences = useAppStore((s) => s.hydratePreferences);

  const [bootError, setBootError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await Promise.all([
          Font.loadAsync({
            cobsh: FONT_HEBREW,
            cobsg: FONT_GREEK,
          }),
          hydratePreferences(),
          initDatabases(),
        ]);
        const books = await getBooks();
        if (!mounted) return;
        setBooks(books);
        setReady(true);
      } catch (err) {
        if (mounted) {
          setBootError(String(err));
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, [hydratePreferences, setBooks, setReady]);

  const theme = THEMES[appearance.theme];

  if (!ready) {
    return (
      <SafeAreaProvider>
        <View style={styles.splash}>
          <StatusBar style="light" />
          <Image source={SPLASH_ICON} style={styles.splashIcon} />
          <Text style={styles.splashTitle}>微圣经</Text>
          <Text style={styles.splashSub}>离线圣经研读 · 恢复本 / 五译本 / 原文分析</Text>
          {bootError ? (
            <View style={styles.errBox}>
              <Text style={styles.errText}>初始化失败：{bootError}</Text>
              <Text style={styles.errHint}>
                若在 Web 预览模式下运行，请确保已启动本地数据库桥接服务：python3 scripts/web_db_bridge.py
              </Text>
            </View>
          ) : (
            <ActivityIndicator size="small" color="#E5C07B" style={{ marginTop: 22 }} />
          )}
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style={theme.statusBarStyle} />
      <NavigationContainer>
        <Stack.Navigator
          initialRouteName="Reader"
          screenOptions={{
            headerShown: false,
            animation: 'slide_from_right',
            contentStyle: { backgroundColor: theme.background },
          }}
        >
          <Stack.Screen name="Reader" component={ReaderScreen} />
          <Stack.Screen name="Search" component={SearchScreen} />
          <Stack.Screen name="OriginalStudy" component={OriginalStudyScreen} />
          <Stack.Screen name="EmphasisEditor" component={EmphasisEditorScreen} />
          <Stack.Screen name="Notes" component={NotesScreen} />
          <Stack.Screen name="ReadingPlan" component={ReadingPlanScreen} />
          <Stack.Screen name="ReadingPlanDay" component={ReadingPlanDayScreen} />
          <Stack.Screen name="BookInfo" component={BookInfoScreen} />
          <Stack.Screen name="Maps" component={MapsScreen} />
          <Stack.Screen name="MapViewer" component={MapViewerScreen} />
          <Stack.Screen name="More" component={MoreScreen} />
          <Stack.Screen name="Backup" component={BackupScreen} />
          <Stack.Screen name="Privacy" component={PrivacyScreen} />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    backgroundColor: '#2C1820',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  splashIcon: {
    width: 96,
    height: 96,
    borderRadius: 22,
    marginBottom: 16,
  },
  splashTitle: {
    color: '#F3D696',
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: 3,
  },
  splashSub: {
    color: '#C7AEB6',
    fontSize: 13,
    marginTop: 8,
    textAlign: 'center',
  },
  errBox: {
    marginTop: 24,
    backgroundColor: 'rgba(215, 88, 80, 0.2)',
    padding: 14,
    borderRadius: 12,
    maxWidth: 360,
  },
  errText: {
    color: '#FFB4AE',
    fontSize: 13,
    fontWeight: '600',
  },
  errHint: {
    color: '#E0C9CE',
    fontSize: 12,
    marginTop: 6,
    lineHeight: 18,
  },
});
