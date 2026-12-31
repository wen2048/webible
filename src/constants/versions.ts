import { BibleVersionId } from '../types/bible';

export interface BibleVersionMeta {
  id: BibleVersionId;
  name: string;
  shortName: string;
  description: string;
  language: 'zh-CN' | 'en-US';
  hasStudyFeatures: boolean;
}

export const BIBLE_VERSIONS: BibleVersionMeta[] = [
  {
    id: 'rcuv',
    name: '恢复本（简体）',
    shortName: '恢复本',
    description: '含主题、书介、纲目、串珠与16,657条注解',
    language: 'zh-CN',
    hasStudyFeatures: true,
  },
  {
    id: 'cuv',
    name: '和合本（简体）',
    shortName: '和合本',
    description: '经典中文和合本译本',
    language: 'zh-CN',
    hasStudyFeatures: false,
  },
  {
    id: 'kjv',
    name: 'King James Version (KJV)',
    shortName: 'KJV',
    description: '经典英文钦定本译本',
    language: 'en-US',
    hasStudyFeatures: false,
  },
  {
    id: 'darby',
    name: 'Darby Bible',
    shortName: 'Darby',
    description: '达秘英文逐字直译本',
    language: 'en-US',
    hasStudyFeatures: false,
  },
  {
    id: 'hwuv',
    name: '文理和合本',
    shortName: '文理',
    description: '古文文理圣经译本',
    language: 'zh-CN',
    hasStudyFeatures: false,
  },
];

export const VERSION_META_MAP: Record<BibleVersionId, BibleVersionMeta> = BIBLE_VERSIONS.reduce(
  (acc, v) => {
    acc[v.id] = v;
    return acc;
  },
  {} as Record<BibleVersionId, BibleVersionMeta>
);
