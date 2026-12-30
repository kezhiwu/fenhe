// 城池画面的布局：一座城居中，六块地围着，城边散着几座官署粮仓。
// 坐标以“一块地的宽”为 1，城心为原点；贴图里的位置写成 (u, v)，都是 0–1。
import { FAR_SITE } from '../../data/sites';
import { TRIBE } from '../../data/tribes';
import type { BldId, County, Terrain } from '../../engine/core/types';
import { AT } from './tiles.gen';

export type Pt = readonly [number, number];
/** 整幅画的宽和高 */
export const WORLD = { w: 3.7, h: 1.76 };
/** 贴图四周留了边：地块宽 1，贴图宽是它的 1.038 倍；CV 是地块中心在贴图里的高度 */
export const CELL = 1.038, CV = 0.527, RATIO = 2 / 3;
/** 城比城外一块地大多少 */
export const BIG = 1.32;
/** 0 是城，1–6 从右起逆时针 */
export const POS: readonly Pt[] = [[0, 0], [1.23, 0.05], [0.71, -0.42], [-0.7, -0.43], [-1.23, 0], [-0.71, 0.43], [0.72, 0.46]];
export const sizeOf = (i: number) => CELL * (i ? 1 : BIG);
/** 第 i 块地上 (u, v) 这一点在画里的位置 */
export const at = (i: number, u: number, v: number): Pt => { const s = sizeOf(i); return [POS[i][0] + (u - 0.5) * s, POS[i][1] + (v - CV) * s * RATIO]; };

/** 城边的建筑：中心位置；before 为真的画在城的后面 */
export const SLOT_W = 0.37;
export const SLOTS: Partial<Record<BldId, { at: Pt; before?: boolean }>> = {
  office: { at: [0.03, -0.48], before: true },
  academy: { at: [-0.5, -0.17], before: true },
  market: { at: [0.02, 0.5] },
  granary: { at: [0.7, 0.19] },
  barracks: { at: [-0.68, 0.19] },
};

/** 城外的大路，从城门出去 */
export const ROADS: { w: number; p: Pt[] }[] = [
  { w: 0.046, p: [[-0.27, 0.19], [-0.33, 0.27], [-0.28, 0.38], [-0.21, 0.52], [-0.18, 0.66], [-0.1, 0.8], [-0.06, 1]] },
  { w: 0.036, p: [[-0.33, 0.27], [-0.5, 0.3], [-0.72, 0.3], [-0.95, 0.27], [-1.25, 0.36], [-1.55, 0.44], [-1.95, 0.46]] },
  { w: 0.032, p: [[-0.21, 0.52], [-0.08, 0.62], [0.1, 0.65], [0.3, 0.58], [0.46, 0.5]] },
  { w: 0.038, p: [[0.55, 0.05], [0.72, 0.07], [0.95, 0.2], [1.2, 0.38], [1.45, 0.46], [1.95, 0.5]] },
  { w: 0.036, p: [[-0.13, -0.3], [-0.16, -0.42], [-0.2, -0.58], [-0.12, -0.74], [-0.1, -1]] },
  { w: 0.028, p: [[-0.2, -0.58], [0.0, -0.64], [0.2, -0.5], [0.32, -0.35]] },
];

/** 种树的地方（城外的空隙） */
export const GROVES: Pt[] = [[-1.62, -0.36], [-1.4, -0.44], [-1.74, -0.14], [-1.24, -0.5], [-1.5, -0.62], [-1.3, -0.7], [1.6, -0.34], [1.4, -0.44], [1.72, -0.12], [1.28, -0.5], [1.5, -0.62], [1.3, -0.72], [-1.6, 0.34], [-1.44, 0.6], [-1.26, 0.7], [-1.7, 0.64], [-1.74, 0.28], [1.5, 0.64], [1.7, 0.7], [1.32, 0.74], [1.72, 0.32], [-0.3, -0.74], [0.16, -0.72], [0.26, -0.64], [0.12, 0.76], [0.24, 0.7], [-0.28, 0.74], [0.83, -0.12], [-0.86, -0.13], [0.95, 0.76], [-0.95, 0.76]];

export type Style = 'han' | 'yurt' | 'mud' | 'rome' | 'thatch';
/** 按地方定样子：波斯、阿拉伯是土坯城，日耳曼是木寨 */
const BY_LAND: Record<string, Style> = { 安息: 'mud', 波斯: 'mud', 乌弋: 'mud', 阿拉伯: 'mud', 埃塞俄比亚: 'mud', 亚美尼亚: 'mud', 粟特: 'mud', 日耳曼: 'thatch' };
export function styleOf(c: County): Style {
  if (c.kind !== 'tribe' && !FAR_SITE.has(c.id)) return 'han';
  if (BY_LAND[c.zhou]) return BY_LAND[c.zhou];
  const k = TRIBE[c.core]?.kind;
  return k === 'qin' ? 'rome' : k === 'zhu' || k === 'xi' ? 'mud' : k === 'qi' ? 'yurt' : 'thatch';
}
/** 城用哪张图：汉地五等五张，外国（毡帐、土坯、罗马、寨子）各三张 */
export function cityTile(s: Style, tier: number): string {
  if (s === 'han') return `city_han${tier + 1}`;
  const n = tier < 2 ? 1 : tier < 4 ? 2 : 3;
  return AT[`city_${s}${n}`] ? `city_${s}${n}` : `city_thatch${Math.min(2, n)}`;
}
export const isSnow = (m: number) => m === 0 || m >= 10;
const SOUTH = new Set(['扬州', '荆州', '交州', '益州', '南海', '师子国', '泰米尔', '倭', '三韩', '西南']);
/** 城外第 i 块地用哪张图。m 是月份（0 是正月） */
export function landTile(t: Terrain, imp: string | undefined, lvl: number, m: number, zhou: string): string {
  if (!imp || lvl <= 0) return `land_${t}`;
  let fam = imp === 'farm' && SOUTH.has(zhou) && AT.rice1 ? 'rice' : imp, n = lvl;
  if (!AT[`${fam}1`]) fam = 'farm';
  while (n > 1 && !AT[fam + n]) n--;
  const s = isSnow(m) ? '_winter' : m >= 6 ? '_autumn' : '';
  return AT[fam + n + s] ? fam + n + s : fam + n;
}
/** 铺地的底：看哪种地多 */
export function groundOf(c: County): 'grass' | 'dry' | 'sand' {
  const n = (t: Terrain) => c.tiles.filter((x) => x.t === t).length;
  return n('desert') >= 2 ? 'sand' : n('steppe') + n('desert') >= 3 ? 'dry' : 'grass';
}
/** 定死的“随机”：同一座城每次画出来都一样 */
export function seeded(s: string) {
  let h = 2166136261;
  for (const x of s) h = Math.imul(h ^ x.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909); return ((h >>> 0) % 10000) / 10000; };
}
/** 折线的转角磨圆，每段分六截 */
export function smooth(p: readonly Pt[]): Pt[] {
  const q: Pt[] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
    for (let k = 0; k < 6; k++) {
      const t = k / 6, u = t * t, v = u * t, f = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * v);
      q.push([f(0), f(1)]);
    }
  }
  q.push(p[p.length - 1]);
  return q;
}
