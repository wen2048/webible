import { EmphasisColorType, ThemeId } from '../types/bible';

export interface ThemePalette {
  id: ThemeId;
  label: string;
  isDark: boolean;
  statusBarStyle: 'dark' | 'light';
  background: string;
  surface: string;
  surfaceElevated: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  divider: string;
  accent: string;
  accentSoft: string;
  accentText: string;
  footnoteColor: string;
  beadColor: string;
  outlineColor: string;
  verseSelectionBg: string;
  segmentBg: string;
  segmentActiveBg: string;
  cardBorder: string;
}

// Color values faithfully preserved from webible.apk resources.arsc
export const THEMES: Record<ThemeId, ThemePalette> = {
  gray: {
    id: 'gray',
    label: '灰白',
    isDark: false,
    statusBarStyle: 'dark',
    background: '#EAEAEA',
    surface: '#FFFFFF',
    surfaceElevated: '#F6F6F6',
    text: '#2B1B14',
    textSecondary: '#6F584D',
    textMuted: '#9A857A',
    divider: '#D6D6D6',
    accent: '#D75850',
    accentSoft: 'rgba(215, 88, 80, 0.14)',
    accentText: '#FFFFFF',
    footnoteColor: '#D75850',
    beadColor: '#3D6FA8',
    outlineColor: '#8B3A35',
    verseSelectionBg: '#CCE4FF',
    segmentBg: '#E3DCDC',
    segmentActiveBg: '#FFFFFF',
    cardBorder: '#DFDFDF',
  },
  yellow: {
    id: 'yellow',
    label: '浅黄',
    isDark: false,
    statusBarStyle: 'dark',
    background: '#F7F0E3',
    surface: '#FFFBF3',
    surfaceElevated: '#F2EBDE',
    text: '#511D08',
    textSecondary: '#8E7367',
    textMuted: '#AE978B',
    divider: '#E3DCCF',
    accent: '#D75850',
    accentSoft: 'rgba(215, 88, 80, 0.14)',
    accentText: '#FFFFFF',
    footnoteColor: '#D75850',
    beadColor: '#396B9E',
    outlineColor: '#8E372E',
    verseSelectionBg: '#CCE4FF',
    segmentBg: '#EBE2D5',
    segmentActiveBg: '#FFFBF3',
    cardBorder: '#E5DCCB',
  },
  parchment: {
    id: 'parchment',
    label: '米黄',
    isDark: false,
    statusBarStyle: 'dark',
    background: '#F9E5C4',
    surface: '#FDF1DC',
    surfaceElevated: '#F2DEBD',
    text: '#4D3E33',
    textSecondary: '#8E7367',
    textMuted: '#A88F7F',
    divider: '#E5D1B0',
    accent: '#C94C44',
    accentSoft: 'rgba(201, 76, 68, 0.15)',
    accentText: '#FFFFFF',
    footnoteColor: '#C94C44',
    beadColor: '#366594',
    outlineColor: '#7F3129',
    verseSelectionBg: '#D8E3F0',
    segmentBg: '#EBD4B0',
    segmentActiveBg: '#FDF1DC',
    cardBorder: '#E1C9A3',
  },
  deepGray: {
    id: 'deepGray',
    label: '深灰',
    isDark: true,
    statusBarStyle: 'light',
    background: '#373737',
    surface: '#2E2E2E',
    surfaceElevated: '#3E3E3E',
    text: '#EEEEEE',
    textSecondary: '#BBBBBB',
    textMuted: '#8D8D8D',
    divider: '#4B4B4B',
    accent: '#E06860',
    accentSoft: 'rgba(224, 104, 96, 0.22)',
    accentText: '#FFFFFF',
    footnoteColor: '#EE7B73',
    beadColor: '#7AAAE0',
    outlineColor: '#F09D96',
    verseSelectionBg: 'rgba(91, 137, 186, 0.35)',
    segmentBg: '#272729',
    segmentActiveBg: '#464649',
    cardBorder: '#4A4A4A',
  },
  night: {
    id: 'night',
    label: '黑夜',
    isDark: true,
    statusBarStyle: 'light',
    background: '#0F0F0F',
    surface: '#161616',
    surfaceElevated: '#1F1F1F',
    text: '#9B9B9B',
    textSecondary: '#6D6D6D',
    textMuted: '#4A4A4A',
    divider: '#232323',
    accent: '#C9544D',
    accentSoft: 'rgba(201, 84, 77, 0.22)',
    accentText: '#E6E6E6',
    footnoteColor: '#D75850',
    beadColor: '#5F8FC4',
    outlineColor: '#C9706A',
    verseSelectionBg: 'rgba(91, 137, 186, 0.35)',
    segmentBg: '#1C1C1C',
    segmentActiveBg: '#2B2B2B',
    cardBorder: '#262626',
  },
};

export const THEME_ORDER: ThemeId[] = ['gray', 'yellow', 'parchment', 'deepGray', 'night'];

export interface EmphasisBrush {
  type: EmphasisColorType;
  name: string;
  color: string;
  highlightBgLight: string;
  highlightBgDark: string;
}

export const EMPHASIS_BRUSHES: EmphasisBrush[] = [
  { type: 1, name: '朱红色', color: '#E94729', highlightBgLight: 'rgba(233,71,41,0.22)', highlightBgDark: 'rgba(233,71,41,0.34)' },
  { type: 2, name: '橘黄色', color: '#FF6100', highlightBgLight: 'rgba(255,97,0,0.22)', highlightBgDark: 'rgba(255,97,0,0.34)' },
  { type: 3, name: '绿色', color: '#63AC0B', highlightBgLight: 'rgba(99,172,11,0.22)', highlightBgDark: 'rgba(99,172,11,0.34)' },
  { type: 4, name: '蓝色', color: '#206AC8', highlightBgLight: 'rgba(32,106,200,0.22)', highlightBgDark: 'rgba(32,106,200,0.34)' },
  { type: 5, name: '玫红色', color: '#E62F9A', highlightBgLight: 'rgba(230,47,154,0.22)', highlightBgDark: 'rgba(230,47,154,0.34)' },
  { type: 6, name: '紫色', color: '#8223C7', highlightBgLight: 'rgba(130,35,199,0.22)', highlightBgDark: 'rgba(130,35,199,0.34)' },
];

export const EMPHASIS_MAP: Record<EmphasisColorType, EmphasisBrush> = EMPHASIS_BRUSHES.reduce(
  (acc, item) => {
    acc[item.type] = item;
    return acc;
  },
  {} as Record<EmphasisColorType, EmphasisBrush>
);
