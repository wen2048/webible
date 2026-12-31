import { ImageSourcePropType } from 'react-native';

export interface BibleMapItem {
  id: string;
  title: string;
  subtitle: string;
  aspectRatio: number;
  source: ImageSourcePropType;
}

export const BIBLE_MAPS: BibleMapItem[] = [
  {
    id: 'map_1',
    title: '旧约时代远古近东地区',
    subtitle: '美索不达米亚、迦南与埃及全图',
    aspectRatio: 2230 / 1421,
    source: require('../../assets/maps/map_1.png'),
  },
  {
    id: 'map_2',
    title: '旧约时代的以色列',
    subtitle: '十二支派分地与南北国界',
    aspectRatio: 1421 / 2230,
    source: require('../../assets/maps/map_2.png'),
  },
  {
    id: 'map_3',
    title: '新约时代的圣地',
    subtitle: '加利利、撒玛利亚与犹太全境',
    aspectRatio: 1024 / 1606,
    source: require('../../assets/maps/map_3.png'),
  },
  {
    id: 'map_4',
    title: '保罗的行程',
    subtitle: '三次宣教旅程及往罗马路线',
    aspectRatio: 1536 / 978,
    source: require('../../assets/maps/map_4.png'),
  },
  {
    id: 'map_5',
    title: '神新约的经纶',
    subtitle: '福音书、书信与启示录结构总览',
    aspectRatio: 800 / 509,
    source: require('../../assets/maps/map_5.png'),
  },
  {
    id: 'map_6',
    title: '七十个七与基督来临并圣徒被提图',
    subtitle: '但以理书与启示录末世预言时间轴',
    aspectRatio: 1887 / 1358,
    source: require('../../assets/maps/map_6.png'),
  },
  {
    id: 'map_7',
    title: '耶稣基督的谱系',
    subtitle: '马太福音与路加福音家谱对照',
    aspectRatio: 614 / 1120,
    source: require('../../assets/maps/map_7.png'),
  },
  {
    id: 'map_8',
    title: '诸天之国与神的国分别图',
    subtitle: '从已过永远到新天新地的国度全览',
    aspectRatio: 1400 / 1096,
    source: require('../../assets/maps/map_8.png'),
  },
  {
    id: 'map_9',
    title: '兽的数字',
    subtitle: '启示录 666 希伯来/希腊字母数值解析',
    aspectRatio: 354 / 254,
    source: require('../../assets/maps/map_9.png'),
  },
];
