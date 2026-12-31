// 查问：谁挨着谁、谁强谁弱、谁算部族、一家几郡。只读不写，哪一层都能用；
// 要改局面的动作一律不放这里（各规则文件互相查问时走这里，免得绕成一圈）。
import { CULTS } from '../../data/cultures';
import { REALM, realmOf } from '../../data/realms';
import { scenarioById } from '../../data/scenarios';
import { isFar, strange, TRIBE, TRIBE_DEFS, type TribeKind } from '../../data/tribes';
import { armiesOf } from '../core/armies';
import { TECH, techReq } from '../core/content';
import { memo, memoLand } from '../core/memo';
import type { Army, FacId, FacReport, Faction, GameState, Ledger, Rel, Template } from '../core/types';
import { countOf, county, rk, size, turnOf } from '../core/util';
import { neighbors } from './map';

export const isTribe = (f: FacId | undefined): boolean => !!f && !!TRIBE[f];
/** 两家里恰有一家是部族：返回 [诸侯, 部族] */
export const lordAndTribe = (a: FacId, b: FacId): [FacId, FacId] | null => (isTribe(a) === isTribe(b) ? null : isTribe(a) ? [b, a] : [a, b]);
export const TR = {
  mart: { coin: 40, need: -5, opinion: 40 }, // 开市的本钱、好感门槛、互市之下好感慢慢涨到多少
  borrow: { coin: 90, need: 25, cool: 10, stay: 8 },
  incite: { coin: 90, prestige: 6, cool: 8 },
  keep: 110, // 期满留下番兵的花费
};
/** 每季互市所得：各族有什么卖什么 */
export const MART: Record<TribeKind, { coin: number; horse?: number; iron?: number; good: string }> = {
  qi: { coin: 1, horse: 1, good: '马匹、皮毛' }, qiang: { coin: 1.5, horse: 0.8, good: '马匹、牦牛' }, di: { coin: 2, horse: 0.4, good: '羊马、殊缕布' },
  man: { coin: 2.5, iron: 0.2, good: '丹砂、賨布' }, yue: { coin: 1.5, iron: 0.8, good: '铜铁、竹木' }, dong: { coin: 2, horse: 0.5, good: '貂皮、赤玉、名马' }, xi: { coin: 4, horse: 0.4, good: '香罽、葡萄、良马' },
  wo: { coin: 2, good: '班布、真珠、青玉' }, nan: { coin: 4, good: '象牙、翡翠、沉香' }, zhu: { coin: 5, horse: 0.2, good: '明珠、胡椒、火浣布' }, qin: { coin: 6, good: '琉璃、珊瑚、织成金缕罽' },
};
/** 这一家卖什么、每季进多少：外国各有名产 */
export const martOf = (t: FacId): { coin: number; horse?: number; iron?: number; good: string } => REALM[t]?.mart ?? (TRIBE[t] ? MART[TRIBE[t].kind] : realmOf(t).mart);
export const martsOf = (st: GameState, f: FacId): FacId[] => (isFar(f) ? Object.keys(st.facs) : Object.keys(TRIBE)).filter((t) => st.facs[t]?.alive && t !== f && st.rels[rk(f, t)]?.mart !== undefined);
/** 近两年犯过边：据此讨伐，师出有名 */
export const raidedLately = (st: GameState, t: FacId, f: FacId) => st.turn - Number(st.flags[`fan_${t}_${f}`] ?? -99) <= 8;
/** 好感平日的归宿：互市的、称藩的、寻常的 */
export function restingOpinion(st: GameState, a: FacId, b: FacId, r: Rel): number {
  const p = lordAndTribe(a, b);
  if (r.mart !== undefined) return TR.mart.opinion;
  if (!p) return st.facs[a]?.overlord === b || st.facs[b]?.overlord === a ? 25 : TRIBE[a]?.foes?.includes(b) || TRIBE[b]?.foes?.includes(a) ? -25 : 0;
  if (st.facs[p[1]]?.overlord === p[0]) return 35;
  if (r.envoy !== undefined) return st.flags[`feng_${p[1]}`] === p[0] ? 45 : TRIBE[p[1]].temper + 12; // 受封的更亲近，通过使的也记得你
  return TRIBE[p[1]].temper;
}
export const auxOf = (st: GameState, f: FacId, t?: FacId): Army[] => st.armies.filter((a) => a.fac === f && a.aux && (!t || a.aux.of === t));
/** 各家的地界挨着哪几家 */
const touching = memoLand((st) => {
  const m = new Map<FacId, Set<FacId>>();
  for (const c of st.counties) {
    let s = m.get(c.owner);
    if (!s) m.set(c.owner, (s = new Set()));
    for (const n of neighbors(c.id)) s.add(county(st, n).owner);
  }
  return m;
});
export const borders = (st: GameState, a: FacId, b: FacId): boolean => !!touching(st).get(a)?.has(b);
/** 山川悬隔：和远方外国既不接壤、又没有通过使者，什么都谈不上 */
export const apart = (st: GameState, a: FacId, b: FacId): boolean => strange(a, b) && st.rels[rk(a, b)]?.envoy === undefined && !borders(st, a, b);
export const APART = '相距过远，尚未通使';
export function power(st: GameState, f: FacId): number {
  return armiesOf(st, f).reduce((s, a) => s + size(a) * (0.5 + a.morale / 200), 0) + countOf(st, f) * 0.8;
}
const seatsOf = memoLand((st) => {
  const n: Record<string, number> = {};
  for (const c of st.counties) if (c.kind === 'seat') n[c.owner] = (n[c.owner] ?? 0) + 1;
  return n;
});
/** 各家郡数 */
export const seatCount = (st: GameState, f: string): number => seatsOf(st)[f] ?? 0;
/** 天下最强的一家（至少 24 郡、且是第二名的 1.5 倍）：各家畏其强盛，容易合纵相抗 */
export const hegemon = memo((st): string | null => {
  const list = Object.entries(seatsOf(st)).filter(([f]) => st.facs[f]?.alive && !st.facs[f].court && !TRIBE[f]).sort((a, b) => b[1] - a[1]);
  if (!list.length || list[0][1] < 24 || list[0][1] < 1.5 * (list[1]?.[1] ?? 0)) return null;
  return list[0][0];
});
export const total = (l: Ledger[]) => l.reduce((s, x) => s + x.v, 0);
export function canResearch(f: Faction, id: string) { const t = TECH[id]; const r = techReq(t); return !f.techs.includes(id) && (!r || f.techs.includes(r.id)); }
/** 每季进项（只算收入、不计开支）：赏赐、政令的花费按它算 */
export function incomeFrom(rep: FacReport) {
  const pos = (l: Ledger[]) => l.reduce((a, x) => a + Math.max(0, x.v), 0);
  return { coin: pos(rep.coin), grain: pos(rep.grain), sci: total(rep.sci) };
}
export const RANK_NAME = ['州牧', '公', '王', '帝'];
/** 某家的位号叫什么：汉地称公称王，罗马称奥古斯都，安息称万王之王 */
export const rankTitle = (f: FacId, r: number) => (TRIBE[f]?.titles ?? (TRIBE[f]?.cult ? CULTS[TRIBE[f].cult!].rank : RANK_NAME))[r];
export const seats = (st: GameState, f: FacId) => seatCount(st, f);
export const FAR_IDS = TRIBE_DEFS.filter((d) => d.far).map((d) => d.id);
/** 和这一家隔着天下的各国（玩海外之国时，汉地诸侯就是外国） */
const abroadOf = (st: GameState, f: FacId) => Object.keys(st.facs).filter((t) => t !== f && strange(f, t));
/** 已通使的外国 */
export const metList = (st: GameState, f: FacId) => abroadOf(st, f).filter((t) => st.facs[t].alive && st.rels[rk(f, t)]?.envoy !== undefined);
export const fiefOf = (st: GameState, t: FacId): FacId | undefined => { const f = st.flags[`feng_${t}`]; return typeof f === 'string' && f && st.facs[f]?.alive ? f : undefined; };
/** 184 年开局里，190 年要割据一方的人物在那之前不会阵亡（史实骨架） */
let DESTINED: Set<string> | null = null;
export function destined(st: GameState, id: string) {
  if (st.scenario !== '184' || st.turn >= turnOf(190, 0)) return false;
  DESTINED ??= new Set(scenarioById('190').facs.map((f) => f.ruler).concat(['caocao', 'liubei', 'sunjian', 'sunce', 'guanyu', 'zhangfei', 'lvbu', 'dongzhuo', 'yuanshao', 'yuanshu']));
  return DESTINED.has(id);
}
export const DEFAULT_TEMPLATES: Template[] = [
  { id: 't1', name: '中军', inf: 6, arc: 3, cav: 1 },
  { id: 't2', name: '先锋', inf: 2, arc: 0, cav: 4 },
  { id: 't3', name: '守军', inf: 3, arc: 3, cav: 0 },
];
