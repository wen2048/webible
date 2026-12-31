import { PlanDayEntry, ReadingPlanType } from '../types/bible';

// Bundled offline JSON plans extracted from webible.apk
// eslint-disable-next-line @typescript-eslint/no-require-imports
const a365ot = require('../../assets/plans/a365ot.json') as PlanDayEntry[];
// eslint-disable-next-line @typescript-eslint/no-require-imports
const a365nt = require('../../assets/plans/a365nt.json') as PlanDayEntry[];
// eslint-disable-next-line @typescript-eslint/no-require-imports
const b365ot = require('../../assets/plans/b365ot.json') as PlanDayEntry[];
// eslint-disable-next-line @typescript-eslint/no-require-imports
const b365nt = require('../../assets/plans/b365nt.json') as PlanDayEntry[];

export interface PlanDefinition {
  type: ReadingPlanType; // 0 = 精读, 1 = 泛读
  ot: number; // 1 = 旧约, 0 = 新约
  title: string;
  shortTitle: string;
  description: string;
  days: PlanDayEntry[];
}

export const READING_PLANS: Record<string, PlanDefinition> = {
  '0_1': {
    type: 0,
    ot: 1,
    title: '旧约精读计划',
    shortTitle: '旧约 · 精读',
    description: '364天每日精读旧约经文与注解，细细消化旧约预表与启示。',
    days: a365ot,
  },
  '0_0': {
    type: 0,
    ot: 0,
    title: '新约精读计划',
    shortTitle: '新约 · 精读',
    description: '364天每日精读新约经文与注解，一年扎实读完新约全书。',
    days: a365nt,
  },
  '1_1': {
    type: 1,
    ot: 1,
    title: '旧约泛读计划',
    shortTitle: '旧约 · 泛读',
    description: '365天通读旧约39卷，每日约2-4章，建立整本旧约全景。',
    days: b365ot,
  },
  '1_0': {
    type: 1,
    ot: 0,
    title: '新约泛读计划',
    shortTitle: '新约 · 泛读',
    description: '365天每日一章轻松通读新约27卷，适合每日灵修。',
    days: b365nt,
  },
};

export function getPlanDefinition(type: ReadingPlanType, ot: number): PlanDefinition {
  return READING_PLANS[`${type}_${ot ? 1 : 0}`] ?? READING_PLANS['1_0'];
}
