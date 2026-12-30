// 任务目标的写法：一句话说明，怎样算达成，进度多少
import { LADIES } from '../../data/ladies';
import { NEW_CHARS } from '../../data/people';
import { EARLY_CHARS } from '../../data/people_early';
import { SITE_BY_ID } from '../../data/sites';
import { isFar, strange, TRIBE, TRIBE_CHARS } from '../../data/tribes';
import { CHARS } from '../../data/world';
import { armiesOf } from '../core/armies';
import type { FacId, GameState } from '../core/types';
import type { Qty } from '../core/units';
import { allied, char, countiesOf, county, rel, rk, size } from '../core/util';
import { auxOf, FAR_IDS, fiefOf, martsOf, metList, rankTitle, seats } from './facts';
import { neighbors } from './map';
import { grandHave, grandOf } from './spheres';

/** test：现在是否达成；prog：做到了几成（unit 说明是哪样东西的数目）；fail：是否已不可能达成（如所需人物已死），推行中遇到就取消任务；land：要的是哪几处地方，轮到这一项时就对那里有了名分；parts：几样都要的，拆开各是哪几样 */
export interface Goal {
  text: string;
  test: (st: GameState, f: FacId) => boolean;
  prog?: (st: GameState, f: FacId) => [number, number];
  unit?: Qty;
  fail?: (st: GameState, f: FacId) => boolean;
  land?: (st: GameState, f: FacId) => string[];
  parts?: Goal[];
}
// —— 目标的写法 ——
export const cname = (id: string) => SITE_BY_ID.get(id)?.name ?? id;
const own1 = (st: GameState, f: FacId, id: string) => st.counties.find((c) => c.id === id)?.owner === f;
const lands = (gs: Goal[]) => (st: GameState, f: FacId) => [...new Set(gs.flatMap((g) => g.land?.(st, f) ?? []))];
/** 只说要多少城、没说要哪几座的：名分落在接壤的那几郡 */
const nextDoor = (st: GameState, f: FacId) => [...new Set(countiesOf(st, f).flatMap((c) => neighbors(c.id)))].map((x) => st.counties.find((c) => c.id === x)!).filter((c) => c && c.owner !== f && c.owner !== 'none' && !allied(st, f, c.owner)).sort((a, b) => (b.kind === 'seat' ? 1 : 0) - (a.kind === 'seat' ? 1 : 0) || b.pop - a.pop).slice(0, 4).map((c) => c.id);
export const G = {
  seats: (n: number): Goal => ({ land: (st, f) => (seats(st, f) >= n ? [] : nextDoor(st, f)), text: `据有 ${n} 郡`, test: (st, f) => seats(st, f) >= n, prog: (st, f) => [seats(st, f), n] }),
  own: (...ids: string[]): Goal => ({ land: () => ids, get text() { return `据有${ids.map(cname).join('、')}`; }, test: (st, f) => ids.every((id) => own1(st, f, id)), prog: (st, f) => [ids.filter((id) => own1(st, f, id)).length, ids.length] }),
  ownN: (n: number, ...ids: string[]): Goal => ({ land: () => ids, get text() { return `${ids.map(cname).join('、')}中据有 ${n} 处`; }, test: (st, f) => ids.filter((id) => own1(st, f, id)).length >= n, prog: (st, f) => [ids.filter((id) => own1(st, f, id)).length, n] }),
  zhou: (zhou: string): Goal => ({
    land: (st) => st.counties.filter((c) => c.kind === 'seat' && c.zhou === zhou).map((c) => c.id),
    text: `${zhou}全境归一`,
    test: (st, f) => st.counties.filter((c) => c.kind === 'seat' && c.zhou === zhou).every((c) => c.owner === f),
    prog: (st, f) => { const all = st.counties.filter((c) => c.kind === 'seat' && c.zhou === zhou); return [all.filter((c) => c.owner === f).length, all.length]; },
  }),
  anyZhou: (): Goal => ({
    land: nextDoor,
    text: '完整据有一州（至少 3 郡）',
    test: (st, f) => { const [m, a] = bestZhou(st, f); return m === a; },
    prog: bestZhou,
  }),
  ally: (n = 1): Goal => ({ text: n === 1 ? '拥有一个盟友' : `有 ${n} 个盟友`, test: (st, f) => Object.keys(st.facs).filter((o) => o !== f && st.facs[o].alive && allied(st, f, o) && st.facs[o].overlord !== f && st.facs[f].overlord !== o).length >= n, prog: n === 1 ? undefined : (st, f) => [Object.keys(st.facs).filter((o) => o !== f && st.facs[o].alive && allied(st, f, o) && st.facs[o].overlord !== f && st.facs[f].overlord !== o).length, n] }),
  patron: (): Goal => ({ text: '依附一方诸侯，或与之结盟', test: (st, f) => !!st.facs[f].overlord || Object.keys(st.facs).some((o) => o !== f && st.facs[o].alive && allied(st, f, o)) }),
  vassals: (n: number): Goal => ({ text: `有 ${n} 个附庸`, test: (st, f) => vassalN(st, f) >= n, prog: (st, f) => [vassalN(st, f), n] }),
  /** 指名的一家：为我附庸、与我结盟、与我交情到了多少 */
  lordOver: (fac: string): Goal => ({ get text() { return `${realmName(fac)}为本方附庸`; }, test: (st, f) => !!st.facs[fac]?.alive && st.facs[fac].overlord === f }),
  allyOf: (fac: string): Goal => ({ get text() { return `与${realmName(fac)}结盟`; }, test: (st, f) => !!st.facs[fac]?.alive && allied(st, f, fac) }),
  /** fac 写成 @城 时，指那座城眼下的主人，换了主人就跟着换 */
  warm: (n: number, fac: string): Goal => {
    const at = fac[0] === '@' ? fac.slice(1) : '', who = (st: GameState) => (at ? county(st, at)?.owner ?? 'none' : fac);
    return { get text() { return `与${at ? `${cname(at)}之主` : realmName(fac)}关系达到 ${n}`; }, test: (st, f) => { const t = who(st); return t !== f && !!st.facs[t]?.alive && rel(st, f, t).opinion >= n; } };
  },
  rank: (r: number): Goal => ({ text: ['', '进位为公', '进位为王', '即皇帝位'][r], test: (st, f) => st.facs[f].rank >= r }),
  emperor: (): Goal => ({ text: '天子在本方控制之下', test: (st, f) => st.flags.emperor === f }),
  people: (n: number): Goal => ({ text: `麾下人物达到 ${n} 位`, test: (st, f) => people(st, f) >= n, prog: (st, f) => [people(st, f), n] }),
  has: (...ids: string[]): Goal => ({ text: `${ids.map((id) => nameOf(id)).join('、')}在麾下`, test: (st, f) => ids.every((id) => { const c = char(st, id); return !!c && c.status === 'active' && c.fac === f; }), fail: (st) => ids.some((id) => dead(st, id)) }),
  hasN: (n: number, ...ids: string[]): Goal => ({ text: `${ids.map((id) => nameOf(id)).join('、')}中有 ${n} 位在本方麾下`, test: (st, f) => ids.filter((id) => { const c = char(st, id); return !!c && c.status === 'active' && c.fac === f; }).length >= n, fail: (st) => ids.filter((id) => !dead(st, id)).length < n }),
  /** 某人尚在人世，且没有为别家所用（在野、未出仕或已在本方） */
  unclaimed: (id: string): Goal => ({ text: `${nameOf(id)}在世，且未仕他方`, test: (st, f) => { const c = char(st, id); return !!c && c.status !== 'dead' && (c.fac === f || c.fac === 'none' || c.status === 'free' || c.status === 'unborn'); } }),
  wins: (n: number): Goal => ({ text: `累计获胜 ${n} 场`, test: (st, f) => st.facs[f].wins >= n, prog: (st, f) => [st.facs[f].wins, n] }),
  batt: (n: number): Goal => ({ text: `兵力达到 ${n} 营`, test: (st, f) => batt(st, f) >= n, prog: (st, f) => [batt(st, f), n], unit: 'men' }),
  grain: (n: number): Goal => ({ text: `存粮 ${n}`, test: (st, f) => st.facs[f].grain >= n, prog: (st, f) => [st.facs[f].grain, n], unit: 'grain' }),
  imps: (n: number, ...imps: string[]): Goal => ({ text: `拥有 ${n} 处${imps.map((i) => ({ farm: '农田', colony: '军屯', pasture: '牧场', town: '市镇', mine: '矿冶' } as Record<string, string>)[i]).join('或')}`, test: (st, f) => impN(st, f, imps) >= n, prog: (st, f) => [impN(st, f, imps), n] }),
  bld: (n: number, b: 'academy' | 'granary' | 'walls'): Goal => ({ text: `建成 ${n} 座${{ academy: '学宫', granary: '粮仓', walls: '城墙' }[b]}`, test: (st, f) => bldN(st, f, b) >= n, prog: (st, f) => [bldN(st, f, b), n] }),
  order: (n: number): Goal => ({ text: `各郡民心平均 ${n}`, test: (st, f) => avgOrder(st, f) >= n, prog: (st, f) => [Math.round(avgOrder(st, f)), n] }),
  gone: (fac: string, name?: string): Goal => ({ land: (st) => (st.facs[fac]?.alive ? countiesOf(st, fac).map((c) => c.id) : []), get text() { return `${name ?? realmName(fac)}覆灭或称臣`; }, test: (st, f) => !st.facs[fac]?.alive || st.facs[fac]?.overlord === f }),
  ruler: (id: string): Goal => ({ text: `${nameOf(id)}仍为主公`, test: (st, f) => st.facs[f].ruler === id && !dead(st, id), fail: (st, f) => st.facs[f].ruler !== id || dead(st, id) }),
  techs: (n: number): Goal => ({ text: `学成方略 ${n} 项`, test: (st, f) => st.facs[f].techs.length >= n, prog: (st, f) => [st.facs[f].techs.length, n] }),
  inZhou: (n: number, zhou: string): Goal => ({ land: (st) => st.counties.filter((c) => c.zhou === zhou).map((c) => c.id), text: `${zhou}据有 ${n} 处`, test: (st, f) => countiesOf(st, f).filter((c) => c.zhou === zhou).length >= n, prog: (st, f) => [countiesOf(st, f).filter((c) => c.zhou === zhou).length, n] }),
  store: (n: number, k: 'iron' | 'horse'): Goal => ({ text: `存${k === 'iron' ? '铁' : '马'} ${n}`, test: (st, f) => st.facs[f][k] >= n, prog: (st, f) => [st.facs[f][k], n], unit: k }),
  zhouN: (n: number): Goal => ({ text: `在 ${n} 个州据有郡城`, test: (st, f) => zhous(st, f) >= n, prog: (st, f) => [zhous(st, f), n] }),
  peace: (): Goal => ({ text: '未处于战争状态', test: (st, f) => !Object.keys(st.facs).some((o) => st.rels[rk(f, o)]?.war) }),
  // —— 异域之志用的 ——
  metAny: (n: number): Goal => ({ text: `与 ${n} 个外国通使`, test: (st, f) => metList(st, f).length >= n, prog: (st, f) => [metList(st, f).length, n] }),
  met: (n: number, ...ids: string[]): Goal => ({ get text() { return !ids.length ? `与 ${n} 个远方之国通使` : ids.length === 1 ? `与${realmName(ids[0])}通使` : `${ids.map(realmName).join('、')}中与 ${n} 国通使`; }, test: (st, f) => metOf(st, f, ids) >= n, prog: (st, f) => [metOf(st, f, ids), n] }),
  marts: (n: number, ...ids: string[]): Goal => ({
    text: ids.length ? `与${realmName(ids[0])}或${realmName(ids[1])}互市` : `与 ${n} 个外国互市`,
    test: (st, f) => farMarts(st, f, ids) >= n, prog: (st, f) => [farMarts(st, f, ids), n],
  }),
  fiefs: (n: number): Goal => ({ text: `册封 ${n} 个外国`, test: (st, f) => fiefs(st, f) >= n, prog: (st, f) => [fiefs(st, f), n] }),
  // —— 海外之国的任务用 ——
  sites: (n: number): Goal => ({ land: (st, f) => (countiesOf(st, f).length >= n ? [] : nextDoor(st, f)), text: `据有 ${n} 处城邑`, test: (st, f) => countiesOf(st, f).length >= n, prog: (st, f) => [countiesOf(st, f).length, n] }),
  grand: (n: number): Goal => ({ land: (st, f) => (grandHave(st, f) >= n ? [] : nextDoor(st, f).filter((x) => grandOf(f).has(x))), text: `大业之地据有 ${n} 处`, test: (st, f) => grandHave(st, f) >= n, prog: (st, f) => [grandHave(st, f), n] }),
  title: (r: number, f0: string): Goal => ({ get text() { return `进称${rankTitle(f0, r)}`; }, test: (st, f) => st.facs[f].rank >= r }),
  coin: (n: number): Goal => ({ text: `存钱 ${n}`, test: (st, f) => st.facs[f].coin >= n, prog: (st, f) => [st.facs[f].coin, n], unit: 'coin' }),
  fame: (n: number): Goal => ({ text: `名望 ${n}`, test: (st, f) => st.facs[f].prestige >= n, prog: (st, f) => [st.facs[f].prestige, n], unit: 'prestige' }),
  just: (n: number): Goal => ({ text: `大义 ${n}`, test: (st, f) => st.facs[f].legit >= n, prog: (st, f) => [st.facs[f].legit, n], unit: 'legit' }),
  tradeN: (n: number): Goal => ({ text: `与 ${n} 家互市`, test: (st, f) => martsOf(st, f).length >= n, prog: (st, f) => [martsOf(st, f).length, n] }),
  han: (): Goal => ({ text: '与汉地任意一方通使，或好感达到 25', test: (st, f) => Object.keys(st.facs).some((o) => !TRIBE[o] && st.facs[o].alive && ((r) => r?.envoy !== undefined || (!strange(f, o) && (r?.opinion ?? 0) >= 25))(relOf(st, f, o))) }),
  /** 同在一片天下的邻国，不用派使团，好感到了就算 */
  friend: (t: string): Goal => ({ get text() { return `与${realmName(t)}交好（好感 20）`; }, test: (st, f) => !!st.facs[t]?.alive && (st.facs[t].overlord === f || (relOf(st, f, t)?.opinion ?? 0) >= 20), prog: (st, f) => [Math.max(0, Math.round(relOf(st, f, t)?.opinion ?? 0)), 20], fail: (st) => !st.facs[t]?.alive }),
  farAux: (): Goal => ({ text: '军中有外国援兵', test: (st, f) => auxOf(st, f).some((a) => isFar(a.aux!.of)) }),
  and: (...gs: Goal[]): Goal => ({ parts: gs, land: lands(gs), get text() { return gs.map((g) => g.text).join('，且'); }, test: (st, f) => gs.every((g) => g.test(st, f)), fail: (st, f) => gs.some((g) => !!g.fail?.(st, f)) }),
  or: (...gs: Goal[]): Goal => ({ land: lands(gs), get text() { return gs.map((g) => g.text).join('，或'); }, test: (st, f) => gs.some((g) => g.test(st, f)), fail: (st, f) => gs.every((g) => !!g.fail?.(st, f)) }),
};
/** 人物的名字：没登场的人也叫得出。同一个人写了两处的，以先写的为准 */
export const NAMES: Record<string, string> = {};
for (const [id, name] of [...CHARS, ...NEW_CHARS, ...EARLY_CHARS, ...TRIBE_CHARS]) NAMES[id] ??= name;
for (const c of LADIES) NAMES[c.id] ??= c.name;
export const nameOf = (id: string) => NAMES[id] ?? id;
/** 国名：玩海外之国时用本国人自己的叫法（换装时由 ui/kit/dress.ts 切换） */
let nativeNames = false;
export const setNativeNames = (on: boolean) => { nativeNames = on; };
export const realmName = (id: string) => (nativeNames && TRIBE[id]?.native) || TRIBE[id]?.name || id;
const vassalN = (st: GameState, f: FacId) => Object.values(st.facs).filter((o) => o.alive && o.overlord === f).length;
const bldN = (st: GameState, f: FacId, b: 'academy' | 'granary' | 'walls') => countiesOf(st, f).filter((c) => (c.blds[b] ?? 0) > 0).length;
/** 三郡以上的州里，离占全最近的那一州：已有几郡、共几郡 */
function bestZhou(st: GameState, f: FacId): [number, number] {
  const by = new Map<string, [number, number]>();
  for (const c of st.counties) if (c.kind === 'seat') { const x = by.get(c.zhou) ?? [0, 0]; x[1]++; if (c.owner === f) x[0]++; by.set(c.zhou, x); }
  return [...by.values()].filter(([, a]) => a >= 3).sort((p, q) => p[1] - p[0] - (q[1] - q[0]) || q[0] - p[0])[0] ?? [0, 1];
}
const relOf = (st: GameState, a: FacId, b: FacId) => st.rels[rk(a, b)];
const metOf = (st: GameState, f: FacId, ids: string[]) => metList(st, f).filter((t) => !ids.length || ids.includes(t)).length;
const farMarts = (st: GameState, f: FacId, ids: string[]) => martsOf(st, f).filter((t) => isFar(t) && (!ids.length || ids.includes(t))).length;
const fiefs = (st: GameState, f: FacId) => FAR_IDS.filter((t) => fiefOf(st, t) === f).length;
const dead = (st: GameState, id: string) => { const c = char(st, id); return !c || c.status === 'dead'; };
const people = (st: GameState, f: FacId) => st.chars.filter((c) => c.fac === f && c.status === 'active').length;
const batt = (st: GameState, f: FacId) => armiesOf(st, f).reduce((s, a) => s + size(a), 0);
const impN = (st: GameState, f: FacId, imps: string[]) => countiesOf(st, f).reduce((s, c) => s + c.tiles.filter((t) => t.imp && imps.includes(t.imp) && t.lvl > 0).length, 0);
const zhous = (st: GameState, f: FacId) => new Set(countiesOf(st, f).filter((c) => c.kind === 'seat').map((c) => c.zhou)).size;
const avgOrder = (st: GameState, f: FacId) => { const cs = countiesOf(st, f); return cs.length ? cs.reduce((s, c) => s + c.order, 0) / cs.length : 0; };

// —— 目标的简写：任务和事件的数据里写代号，这里翻成上面的目标 ——
const ids = (s: string) => s.split(',').filter(Boolean);
/**
 * 目标：& 是都要，/ 是有一样就行，! 是反过来。
 * n8 据有八处；g10 大业之地十处；o:甲,乙 都据有；k2:甲,乙,丙 其中两处；x:某国 覆灭或称臣；v2 附庸两家，v:某国 那一家为我附庸；a1 盟友，a:某国 与那一家结盟；y40:某国 与那一家关系达到 40；r2 位号；
 * P 名望 L 大义 C 钱 G 粮 B 兵 W 胜仗 H 人物 O 民心；F 田 T 市镇 M 矿 S 牧场；A 学宫 N 粮仓 Q 城墙；m:某国 通使；mh 通汉；t2 互市；E12 方略；peace；c:某人在麾下；R:某人在位；z3:凉州 那一州据有三处；i10 存铁 h10 存马
 */
export function goalOf(src: string, f: FacId): Goal {
  if (src.includes('&')) return G.and(...src.split('&').map((x) => goalOf(x, f)));
  if (src.includes('/')) return G.or(...src.split('/').map((x) => goalOf(x, f)));
  if (src === 'peace') return G.peace();
  if (src === 'mh') return G.han();
  const m = /^([a-zA-Z])(\d*):?(.*)$/.exec(src)!, n = Number(m[2]), arg = ids(m[3]);
  switch (m[1]) {
    case 'n': return G.sites(n);
    case 'g': return G.grand(n);
    case 'o': return G.own(...arg);
    case 'k': return G.ownN(n, ...arg);
    case 'x': return arg.length > 1 ? G.and(...arg.map((a) => G.gone(a))) : G.gone(arg[0]);
    case 'v': return arg.length ? G.lordOver(arg[0]) : G.vassals(n || 1);
    case 'a': return arg.length ? G.allyOf(arg[0]) : G.ally(n || 1);
    case 'y': return G.warm(n, arg[0]);
    case 'r': return G.title(n, f);
    case 'P': return G.fame(n);
    case 'L': return G.just(n);
    case 'C': return G.coin(n);
    case 'G': return G.grain(n);
    case 'B': return G.batt(n);
    case 'W': return G.wins(n);
    case 'H': return G.people(n);
    case 'O': return G.order(n);
    case 'F': return G.imps(n, 'farm', 'colony');
    case 'T': return G.imps(n, 'town');
    case 'M': return G.imps(n, 'mine');
    case 'S': return G.imps(n, 'pasture');
    case 'A': return G.bld(n, 'academy');
    case 'N': return G.bld(n, 'granary');
    case 'Q': return G.bld(n, 'walls');
    case 'm': return !arg.length || strange(f, arg[0]) ? G.met(arg.length ? 1 : n, ...arg.slice(0, 1)) : G.friend(arg[0]);
    case 't': return G.tradeN(n);
    case 'E': return G.techs(n);
    case 'c': return G.has(...arg);
    case 'R': return G.ruler(arg[0]);
    case 'z': return G.inZhou(n, arg[0]);
    case 'i': return G.store(n, 'iron');
    case 'h': return G.store(n, 'horse');
  }
  throw new Error('不认得的目标：' + src);
}
