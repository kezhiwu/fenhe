// 城的等第：看地开了多少、城里修了多少、住了多少人。每升一等，产出多一点，民心好一点。
import type { County } from '../core/types';

export const TIERS = [
  { name: '荒邑', need: 0, pop: 0, out: 0, order: 0 },
  { name: '小邑', need: 3, pop: 0, out: 0.02, order: 1 },
  { name: '丰邑', need: 7, pop: 3, out: 0.04, order: 2 },
  { name: '大邑', need: 12, pop: 5, out: 0.07, order: 3 },
  { name: '名都', need: 18, pop: 8, out: 0.1, order: 4 },
] as const;
/** 开垦和营建的总级数 */
export const devOf = (c: County) => c.tiles.reduce((s, t) => s + (t.imp ? t.lvl : 0), 0) + Object.values(c.blds).reduce<number>((s, v) => s + (v ?? 0), 0);
export function tierOf(c: County): number {
  const d = devOf(c);
  let n = 0;
  for (let i = 1; i < TIERS.length; i++) if (d >= TIERS[i].need && c.pop >= TIERS[i].pop) n = i;
  return n;
}
/** 升到下一等还差什么 */
export function nextTier(c: County): { name: string; dev: number; pop: number; have: number; need: number } | null {
  const T = TIERS[tierOf(c) + 1];
  if (!T) return null;
  const d = devOf(c);
  return { name: T.name, dev: Math.max(0, T.need - d), pop: Math.max(0, T.pop - c.pop), have: d, need: T.need };
}
