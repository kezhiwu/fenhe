// 戒心：一家占了城，近处的各家就记一笔；记得多了，几家会结成包围网（realm/league.ts）来挡它。
// 记在 F.wary[o]，是 o 对 F 的戒心，0 到 100，增减只在这个文件里：别处得了城，叫一声 alarm。
// 来路有二：一是得地太快，每得一城记一笔，过后慢慢淡去；二是家业太大、占着人家的故土，这是底子（footing），
// 光等是淡不掉的，要把地还回去，或者与那一家成了至交。
import type { Sphere } from '../../data/abroad/kit';
import { SITE_SPHERE } from '../../data/sites';
import { sphereOf, strange } from '../../data/tribes';
import { levelOf } from '../core/level';
import { memo, memoLand } from '../core/memo';
import { HOLD, WARY as W } from '../core/rules';
import type { County, FacId, GameState, Net } from '../core/types';
import { atWar, claimed, county, rk, worth } from '../core/util';
import { borders, isTribe } from './facts';
import { glutOf } from './hold';
import { neighbors } from './map';
import { mod } from './mods';
import { gloat } from './rival';
import { realmy } from './spheres';

export type How = keyof typeof W.how;
/** 得来的一处地方，原先归谁 */
export interface Gain { c: County; from: FacId }

const relOf = (st: GameState, a: FacId, b: FacId) => st.rels[rk(a, b)];
/** 有盟约，或是主从 */
export const bound = (st: GameState, a: FacId, b: FacId) => !!relOf(st, a, b)?.ally || st.facs[a]?.overlord === b || st.facs[b]?.overlord === a || (!!st.facs[a]?.overlord && st.facs[a].overlord === st.facs[b]?.overlord);
/** o 会不会对 f 存戒心：朝廷、叛军、寄人篱下的、给人作附庸的、塞外部族都不算；讨伐叛军、朝廷行事也没有人忌 */
export function heeds(st: GameState, o: FacId, f: FacId): boolean {
  const O = st.facs[o], F = st.facs[f];
  if (o === f || !O?.alive || !F?.alive || O.court || O.rebel || O.guest || O.overlord || F.court || F.rebel || F.overlord) return false;
  return !(isTribe(o) && !realmy(o));
}

// ———————— 家业多大 ————————
const roll = memoLand((st) => {
  const all = new Map<Sphere, number>(), n = new Map<Sphere, number>(), of = new Map<FacId, number>();
  for (const c of st.counties) {
    const s: Sphere = SITE_SPHERE[c.id] ?? 'han', w = worth(c);
    all.set(s, (all.get(s) ?? 0) + w); n.set(s, (n.get(s) ?? 0) + 1);
    of.set(c.owner, (of.get(c.owner) ?? 0) + w);
  }
  return { all, n, of };
});
/** 各家连同附庸占自己那片天下的几成 */
const extents = memo((st) => {
  const { all, of } = roll(st), sum = new Map<FacId, number>();
  for (const F of Object.values(st.facs)) if (F.alive) { const f = F.overlord ?? F.id; sum.set(f, (sum.get(f) ?? 0) + (of.get(F.id) ?? 0)); }
  for (const [f, n] of sum) sum.set(f, Math.min(1, n / Math.max(1, all.get(sphereOf(f)) ?? 1)));
  return sum;
});
export const extent = (st: GameState, f: FacId) => extents(st).get(f) ?? 0;
/** 立国时就有的家业占几成：四邻早已习惯，自己也管得过来（罗马、贵霜一开局就占着大半） */
export const birthShare = (st: GameState, f: FacId) => Math.max(st.facs[f]?.birth ?? 0, (st.facs[f]?.startCounties ?? 0) / Math.max(1, roll(st).n.get(sphereOf(f)) ?? 1));
/** 开局时记一笔：谁一立国就占着三成以上 */
export function noteBirth(st: GameState) { for (const F of Object.values(st.facs)) { const x = F.alive ? extent(st, F.id) : 0; if (x >= 0.3) F.birth = Math.round(x * 1000) / 1000; } }
/** 家业比 from（或立国时，取其大者）又多出几成 */
export const swell = (st: GameState, f: FacId, from: number = W.big) => Math.max(0, extent(st, f) - Math.max(from, birthShare(st, f) + W.used));
/** f 手里（连同附庸）有几处是 o 的故土 */
const taken = memo((st) => {
  const m = new Map<string, { seat: number; site: number }>();
  for (const c of st.counties) {
    if (c.core === c.owner || c.core === 'none' || c.owner === 'none') continue;
    const k = `${st.facs[c.owner]?.overlord ?? c.owner}|${c.core}`, x = m.get(k) ?? { seat: 0, site: 0 };
    if (c.kind === 'seat') x.seat++; else x.site++;
    m.set(k, x);
  }
  return m;
});
export const homesHeld = (st: GameState, f: FacId, o: FacId) => { const x = taken(st).get(`${f}|${o}`); return x ? x.seat + x.site : 0; };

/** 淡不掉的那一部分：家业过大、占着人家的故土。至交不计较，盟友只计家业的一半 */
export function footing(st: GameState, f: FacId, o: FacId): { big: number; home: number } {
  const r = relOf(st, f, o);
  if (!heeds(st, o, f) || (r?.opinion ?? 0) >= W.friendly && !r?.ally) return { big: 0, home: 0 };
  const near = borders(st, f, o) ? 1 : strange(f, o) || sphereOf(f) !== sphereOf(o) ? 0 : W.apart, x = taken(st).get(`${f}|${o}`);
  if (r?.ally) return { big: swell(st, f) * W.bigK * near * W.allyBig, home: 0 };
  return { big: swell(st, f) * W.bigK * near, home: x ? Math.min(W.homeMax, x.seat * W.homeSeat + x.site * W.homeSite) : 0 };
}
const floorOf = (st: GameState, f: FacId, o: FacId) => { const x = footing(st, f, o); return Math.min(W.floorMax, x.big + x.home); };

// ———————— 得一处地，各家记几笔 ————————
/** 从这座城往外走，头一回碰到各家的地界是第几程 */
function reach(st: GameState, id: string): Map<FacId, number> {
  const out = new Map<FacId, number>(), seen = new Set([id]);
  for (let q = [id], h = 1; q.length && h <= W.farthest; h++) {
    const next: string[] = [];
    for (const x of q) for (const n of neighbors(x)) {
      if (seen.has(n)) continue;
      seen.add(n); next.push(n);
      const o = county(st, n).owner;
      if (!out.has(o)) out.set(o, h);
    }
    q = next;
  }
  return out;
}
/** 名分：收复故地、宣称之地、奉天子之命的，别人少计较；师出无名的，多计较 */
export function right(st: GameState, f: FacId, { c, from }: Gain): { k: number; why?: string } {
  if (c.core === f) return { k: W.core, why: '收复故地' };
  if (claimed(st, f, c.jun)) return { k: W.claim, why: '宣称之地' };
  if (from !== 'none' && relOf(st, f, from)?.bare === f) return { k: W.bare, why: '师出无名' };
  return st.flags.emperor === f ? { k: W.edict, why: '奉天子之命' } : { k: 1 };
}
/** 丢城的是谁：自己、盟友、对头，还是无主之地 */
function victim(st: GameState, o: FacId, from: FacId) {
  if (from === 'none') return W.empty;
  if (from === o) return W.lost;
  if (st.facs[from]?.rebel) return 0;
  if (bound(st, o, from)) return W.friend;
  if (atWar(st, o, from) || (relOf(st, o, from)?.opinion ?? 0) <= -30) return W.rival;
  return isTribe(from) && !realmy(from) ? W.wild : 1;
}
/** 这一家得了这几处，各家的戒心各添多少（只算，不记） */
export function dreadOf(st: GameState, f: FacId, gains: Gain[], how: How): Map<FacId, number> {
  const F = st.facs[f], out = new Map<FacId, number>();
  if (!F?.alive || F.court || F.rebel) return out;
  const boss = F.overlord ?? f; // 附庸得地，记在宗主账上
  for (const g of gains) {
    const base = (g.c.kind === 'seat' ? W.seat : g.c.kind === 'tribe' ? W.tribe : W.site) * right(st, f, g).k;
    const near = reach(st, g.c.id);
    if (g.from !== 'none') near.set(g.from, 1);
    for (const [o, h] of near) if (heeds(st, o, boss) && (h <= W.abroad || sphereOf(o) === sphereOf(boss))) { const v = base * (W.near[h - 1] ?? W.far) * victim(st, o, g.from); if (v) out.set(o, (out.get(o) ?? 0) + v); }
  }
  const k = W.how[how] * (W.small + W.grown * extent(st, boss)) * (boss === st.player ? levelOf(st).wary : 1) * Math.max(0.3, 1 + mod(st, st.facs[boss], 'wary')) * (1 + HOLD.wary * Math.min(2, glutOf(st, boss).k));
  for (const [o, v] of out) {
    const r = relOf(st, boss, o);
    out.set(o, Math.min(W.once, v * k * (r?.ally ? W.ally : 1) * (r?.kin ? W.kin : 1) * ((r?.opinion ?? 0) >= 40 ? W.warm : (r?.opinion ?? 0) <= -30 ? W.cold : 1)));
  }
  return out;
}
/** 记一笔戒心（负数是消去） */
export function sway(st: GameState, f: FacId, o: FacId, v: number) {
  const F = st.facs[f];
  if (!F || (v > 0 && !heeds(st, o, f))) return;
  const w = (F.wary ??= {}), x = Math.max(0, Math.min(100, (w[o] ?? 0) + v));
  if (x < 0.5) delete w[o]; else w[o] = x;
}
/** 得了城，叫一声：四邻记戒心，宿敌之间算声势。要赶在改“故土”之前叫 */
export function alarm(st: GameState, f: FacId, gains: Gain[], how: How) {
  if (how !== 'annex') gloat(st, f, gains);
  const boss = st.facs[f]?.overlord ?? f;
  for (const [o, v] of dreadOf(st, f, gains, how)) sway(st, boss, o, v);
}
/** 动手之前先看一眼：谁会记恨、现在多少、之后多少 */
export function foretell(st: GameState, f: FacId, gains: Gain[], how: How): { o: FacId; now: number; add: number }[] {
  const boss = st.facs[f]?.overlord ?? f;
  return [...dreadOf(st, f, gains, how)].map(([o, add]) => ({ o, now: waryOf(st, boss, o), add })).filter((x) => x.add >= 0.5).sort((a, b) => b.now + b.add - a.now - a.add);
}

// ———————— 查问 ————————
/** o 对 f 的戒心 */
export const waryOf = (st: GameState, f: FacId, o: FacId) => st.facs[f]?.wary?.[o] ?? 0;
/** 对 f 存着戒心的各家，重的在前 */
export const warySet = (st: GameState, f: FacId, min = 1) => Object.entries(st.facs[f]?.wary ?? {}).filter(([o, v]) => v >= min && heeds(st, o, f)).map(([o, v]) => ({ o, v })).sort((a, b) => b.v - a.v);
/** 防着 f 的那张网 */
export const netOn = (st: GameState, f: FacId): Net | undefined => st.nets?.find((n) => n.on === f);
/** o 身在哪张网里 */
export const netWith = (st: GameState, o: FacId): Net | undefined => st.nets?.find((n) => n.by.includes(o));
/** a 是不是在防 b 的那张网里 */
export const nettedBy = (st: GameState, a: FacId, b: FacId) => !!netOn(st, b)?.by.includes(a);
/** 两家正打的这一仗，是不是各家约好的共讨 */
export const jointWar = (st: GameState, a: FacId, b: FacId) => [netOn(st, a), netOn(st, b)].some((n) => n?.war !== undefined && n.by.includes(n.on === a ? b : a));
/** o 眼下不能入网防 f 的缘故；能则返回 null */
export function whyNotJoin(st: GameState, o: FacId, f: FacId, min: number = W.join): string | null {
  if (!heeds(st, o, f)) return '不与其事';
  if (bound(st, o, f)) return '与对方有盟约';
  const r = relOf(st, o, f);
  if (sphereOf(o) !== sphereOf(f) && !borders(st, o, f)) return '相距过远';
  if ((r?.truce ?? 0) > 0) return `停战协议尚余 ${r!.truce} 季`;
  if (r?.hostage && r.hostage.by === f) return '有质子在对方手中';
  if (Number(st.flags[`aloof_${o}_${f}`] ?? 0) > st.turn) return '不愿再预其事';
  const n = netWith(st, o);
  if (n && n.on !== f) return '已入他网';
  return waryOf(st, f, o) < min ? '戒心未深' : null;
}
/** 一季淡去多少：太平时快，用兵时慢；交好、联姻、互市的更快 */
export function fadeOf(st: GameState, f: FacId, o: FacId): number {
  const r = relOf(st, f, o), war = Object.values(st.facs).some((x) => x.alive && !x.rebel && atWar(st, f, x.id));
  return (war ? W.fadeWar : W.fade) + ((r?.opinion ?? 0) >= 60 ? 1 : (r?.opinion ?? 0) >= 30 ? 0.5 : 0) + (r?.kin ? 0.5 : 0) + (r?.mart !== undefined ? 0.25 : 0);
}
/** 每季：旧账慢慢淡去，淡到底子为止；底子高过眼下的，一点点补上来 */
export function waryTick(st: GameState) {
  for (const F of Object.values(st.facs)) {
    if (!F.alive) { F.wary = undefined; continue; }
    const big = !F.overlord && !F.court && !F.rebel && swell(st, F.id) > 0;
    for (const o of new Set([...Object.keys(F.wary ?? {}), ...(big ? Object.keys(st.facs) : [])])) {
      if (!heeds(st, o, F.id)) { if (F.wary) delete F.wary[o]; continue; }
      const now = waryOf(st, F.id, o), base = floorOf(st, F.id, o);
      sway(st, F.id, o, now > base ? -Math.min(now - base, fadeOf(st, F.id, o)) : Math.min(base - now, W.creep));
    }
  }
}
