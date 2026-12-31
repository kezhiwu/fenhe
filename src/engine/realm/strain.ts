// 内忧：家业过广、新附未安、民心不附、主少国疑、连年用兵，都会在国中积成内忧。积得深了，远方便有人据地自立。
// 各家同一笔账，玩家也在内。记在 F.strain，0 到 100：每季往“该有的数”走几分，该有的数由 strainOf 逐项列出，界面照着念。
// 消解的办法：分封一方（realm/house.ts grant），直辖的就少了；与民休息，稳住民心和大义；让新得之地慢慢归心。
import { SITE_SPHERE } from '../../data/sites';
import { sphereOf } from '../../data/tribes';
import { levelOf } from '../core/level';
import { memoLand } from '../core/memo';
import type { FacId, GameState } from '../core/types';
import { ageOf, char, countiesOf } from '../core/util';
import { isTribe } from '../world/facts';
import { mod } from '../world/mods';
import { realmy } from '../world/spheres';
import { birthShare } from '../world/wary';

export const STRAIN = {
  least: 8, // 不足八城，谈不上内忧
  free: 0.15, rank: 0.02, vast: 400, // 直辖自己那片天下不到这个份额，不算过广；位号每进一级多容一些；超出的部分乘以 vast
  soon: 12, fresh: 80, // 取得未满三年、又不是故土的城，占直辖的几成 × 80
  mood: 58, moodK: 0.5, right: 55, rightK: 0.3, calm: 5, // 民心、大义低于这个数的添乱；高于的压得住，每样（连同主上之才）至多压下五分
  young: 12, reign: 6, reignV: 10, able: 24, ableK: 0.6, // 幼主、新主初立、主上之才
  weary: 15, wearyK: 0.3, // 厌战
  step: 5, heed: 50, dire: 75, // 每季至多动几分；到这里有事要处理；到这里有人要自立
};
/** 自己做主的一家 */
export const own = (st: GameState, f: FacId) => { const F = st.facs[f]; return !!F?.alive && !F.overlord && !F.guest && !F.court && !F.rebel && (!isTribe(f) || realmy(f)); };
const worth = (k: string) => (k === 'seat' ? 3 : k === 'tribe' ? 0.5 : 1);
/** 各片天下共有多大 */
const realms = memoLand((st) => { const m = new Map<string, number>(); for (const c of st.counties) { const s = SITE_SPHERE[c.id] ?? 'han'; m.set(s, (m.get(s) ?? 0) + worth(c.kind)); } return m; });
/** 直辖的（不算附庸）占自己那片天下的几成 */
export const heldBy = (st: GameState, f: FacId) => Math.min(1, countiesOf(st, f).reduce((s, c) => s + worth(c.kind), 0) / Math.max(1, realms(st).get(sphereOf(f)) ?? 1));
/** 容得下多广：立国时就有的家业，大致不算过广 */
export const roomOf = (st: GameState, f: FacId) => Math.max(STRAIN.free, Math.min(0.7, birthShare(st, f))) + st.facs[f].rank * STRAIN.rank;

export interface StrainPart { label: string; v: number }
/** 该有几分内忧，从哪几样来 */
export function strainOf(st: GameState, f: FacId): { goal: number; parts: StrainPart[] } {
  const F = st.facs[f], L = countiesOf(st, f), parts: StrainPart[] = [], add = (label: string, v: number) => { if (Math.abs(v) >= 0.5) parts.push({ label, v }); };
  if (!own(st, f) || L.length < STRAIN.least) return { goal: 0, parts };
  const R = char(st, F.ruler), age = R ? ageOf(st, R) : 40, able = R ? R.wit + R.pol : 16;
  add('直辖过广', Math.max(0, heldBy(st, f) - roomOf(st, f)) * STRAIN.vast);
  add('新附未安', (L.filter((c) => c.captured !== undefined && st.turn - c.captured < STRAIN.soon && c.core !== f).length / L.length) * STRAIN.fresh);
  add('民心', Math.max(-STRAIN.calm, (STRAIN.mood - L.reduce((s, c) => s + c.order, 0) / L.length) * STRAIN.moodK));
  add('大义', Math.max(-STRAIN.calm, (STRAIN.right - F.legit) * STRAIN.rightK));
  add('厌战', Math.max(0, F.exhaustion - STRAIN.weary) * STRAIN.wearyK);
  if (age < 20) add('主少国疑', STRAIN.young);
  if (st.turn - Number(st.flags[`reign_${f}`] ?? -99) <= STRAIN.reign) add('新主初立', STRAIN.reignV);
  add('主上之才', Math.max(-STRAIN.calm, (STRAIN.able - able) * STRAIN.ableK));
  const sum = Math.max(0, parts.reduce((s, x) => s + x.v, 0)), k = Math.max(0.3, 1 + mod(st, F, 'unrest')), L0 = f === st.player ? levelOf(st).strain : 1;
  if (sum && k !== 1) add('政令与理念', sum * (k - 1));
  if (sum && L0 !== 1) add('难度', sum * k * (L0 - 1));
  return { goal: Math.max(0, Math.min(100, sum * k * L0)), parts };
}
/** 每季末 */
export function strainTick(st: GameState) {
  for (const F of Object.values(st.facs)) {
    const now = F.strain ?? 0, { goal } = F.alive ? strainOf(st, F.id) : { goal: 0 }, v = now + Math.max(-STRAIN.step, Math.min(STRAIN.step, goal - now));
    F.strain = v >= 0.5 ? v : undefined;
  }
}
/** 事件、分封之类当场添减几分 */
export const ease = (st: GameState, f: FacId, v: number) => { const F = st.facs[f]; F.strain = Math.max(0, Math.min(100, (F.strain ?? 0) + v)) || undefined; };
