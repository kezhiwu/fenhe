// 种田：每一样营建修成后每月多得多少、还要几天、哪样最值得先修；城的等第；把一座城托付给太守。
// 电脑挑营建也用这里的 rankBuilds，界面和电脑算的是同一笔账。
import { IMPS } from '../core/content';
import type { BldId, BuildTarget, Built, County, FacId, GameState } from '../core/types';
import { dqm, qm } from '../core/units';
import { atWar, countiesOf, county } from '../core/util';
import { whyNoWorks } from '../world/hold';
import { neighbors } from '../world/map';
import { mod } from '../world/mods';
import { buildOptions, enqueue } from './build';
import { WONDER_HELP } from './trade';
import { countyOut, type CountyOut, housingOf } from './yields';

/** 托付太守时交代的偏重 */
export type Want = 'even' | 'grain' | 'coin' | 'war' | 'learn';
export const WANT: Record<Want, { name: string; note: string }> = {
  even: { name: '均衡', note: '优先补足当前所缺' },
  grain: { name: '重农', note: '优先开垦农田、修建粮仓' },
  coin: { name: '重商', note: '优先兴建市镇、渔盐' },
  war: { name: '备战', note: '优先筑城、扎营、冶铁、养马' },
  learn: { name: '兴学', note: '优先兴建学宫、官署' },
};
const LEAN: Record<Want, Partial<Record<string, number>>> = {
  even: {},
  grain: { F: 2, granary: 2.2 },
  coin: { C: 2, market: 2.2 },
  war: { iron: 2, horse: 2, man: 2.5, P: 1.3, walls: 3, barracks: 3 },
  learn: { academy: 3, office: 2, P: 1.2 },
};

/** 挨着无主之地或交战之国 */
const atFront = (st: GameState, c: County) => neighbors(c.id).some((n) => { const o = county(st, n).owner; return o !== c.owner && (o === 'none' || atWar(st, c.owner, o)); });
/** 给一座城能修的东西排个先后（奇观不在内）。v 是每一分工换来的好处 */
export function rankBuilds(st: GameState, c: County, want: Want = 'even'): { t: BuildTarget; v: number; cost: number }[] {
  if (whyNoWorks(st, c)) return [];
  const f = st.facs[c.owner], W = LEAN[want];
  const o = countyOut(st, c);
  const front = atFront(st, c);
  const out: { t: BuildTarget; v: number; cost: number }[] = [];
  const consider = (t: BuildTarget, cost: number, value: number) => { out.push({ t, v: value / cost, cost }); };
  const needFood = o.surplus < 2 || c.pop >= housingOf(st, c) - 1;
  for (let i = 1; i < 7; i++) {
    for (const opt of buildOptions(st, c, i)) {
      if (!opt.ok || opt.target.kind !== 'imp') continue;
      const d = IMPS[opt.target.imp].per;
      const worked = o.worked.includes(i) ? 1 : 0.6;
      let v = ((d.F ?? 0) * (needFood ? 1.6 : 1.1) * (W.F ?? 1) + (d.P ?? 0) * 0.9 * (W.P ?? 1) + (d.C ?? 0) * 1.0 * (W.C ?? 1) + (d.iron ?? 0) * (f.iron < 6 ? 2 : 0.8) * (W.iron ?? 1) + (d.horse ?? 0) * (f.horse < 6 ? 2 : 0.8) * (W.horse ?? 1) + (d.man ?? 0) * 6 * (W.man ?? 1)) * worked;
      if (opt.lvl > 1) v *= 1.1;
      consider(opt.target, opt.cost, v);
    }
  }
  for (const opt of buildOptions(st, c, 0)) {
    if (!opt.ok || opt.target.kind !== 'bld') continue;
    const b = opt.target.b;
    let v = 0;
    if (b === 'walls') { if (!front && c.id !== f.capital && want !== 'war') continue; v = (c.id === f.capital ? 9 : c.kind === 'pass' || c.kind === 'fort' ? 6 : 4) / opt.lvl / opt.lvl; }
    if (b === 'market') v = 4.2 + (c.good ? 1.5 : 0) + (opt.lvl === 1 && !countiesOf(st, c.owner).some((x) => x.blds.market) ? 3 : 0); // 有市坊才能开商路
    if (b === 'granary') v = (c.pop >= housingOf(st, c) - 1 ? 6 : 2.5) + (front && c.kind === 'seat' ? 3 : 0); // 前线郡治修仓城屯粮
    if (b === 'academy') v = 3.2;
    if (b === 'barracks') v = front ? 3 : 1.2;
    if (b === 'office') v = c.order < 50 ? 6 : 2;
    consider(opt.target, opt.cost, v * (W[b] ?? 1));
  }
  return out.sort((a, b) => b.v - a.v);
}

// —— 修成之后多得多少 ——
const KEYS = ['F', 'P', 'C', 'S', 'iron', 'horse', 'man'] as const;
interface Gain { y: Record<(typeof KEYS)[number], number>; room: number; order: number; guard: number; idle: boolean }
function after(c: County, ts: BuildTarget[]): County {
  const n: County = { ...c, tiles: c.tiles.map((t) => ({ ...t })), blds: { ...c.blds }, queue: [] };
  for (const t of ts) {
    if (t.kind === 'bld') n.blds[t.b] = (n.blds[t.b] ?? 0) + 1;
    else if (t.kind === 'imp') { const x = n.tiles[t.tile]; if (x.imp !== t.imp) { x.imp = t.imp; x.lvl = 0; } x.lvl += 1; }
  }
  return n;
}
/** 这一样修成（前面排着的先修成），每季净多多少。idle：这块地眼下没有人耕 */
export function gainOf(st: GameState, c: County, t: BuildTarget): Gain {
  const same = JSON.stringify(t);
  const ahead = c.queue.map((q) => q.target).filter((x) => x.kind !== 'wonder');
  const at = ahead.findIndex((x) => JSON.stringify(x) === same);
  const done = at >= 0 ? ahead.slice(0, at) : ahead;
  const a = after(c, done), b = after(c, [...done, t]);
  const oa = countyOut(st, a), ob = countyOut(st, b);
  const y = Object.fromEntries(KEYS.map((k) => [k, k === 'F' ? ob.surplus - oa.surplus : ob[k] - oa[k]])) as Gain['y'];
  const isB = (x: BldId) => t.kind === 'bld' && t.b === x;
  return { y, room: housingOf(st, b) - housingOf(st, a), order: isB('office') ? 10 : isB('academy') ? 3 : 0, guard: isB('walls') ? 1 : 0, idle: t.kind === 'imp' && !ob.worked.includes(t.tile) };
}

// —— 还要几天 ——
/** 队列里每一项还要几天修成（逢月底验工） */
export function queueDays(st: GameState, c: County, extra?: { t: BuildTarget; cost: number }): number[] {
  const f = st.facs[c.owner], o: CountyOut = countyOut(st, c), k = 1 + (f ? mod(st, f, 'build') : 0);
  let help = -1;
  const hands = () => (help < 0 ? (help = WONDER_HELP * Math.max(0, countiesOf(st, c.owner).reduce((s, x) => s + (x === c ? 0 : countyOut(st, x).P), 0))) : help);
  const day = st.day % 30;
  let need = 0;
  return [...c.queue.map((q) => ({ t: q.target, left: q.cost - q.done })), ...(extra ? [{ t: extra.t, left: extra.cost }] : [])].map((q) => {
    const p = ((o.P + (q.t.kind === 'wonder' ? hands() : 0)) * k) / 3;
    if (p <= 0) return Infinity;
    need += q.left / p;
    return Math.max(1, Math.ceil(need - 1e-6) * 30 - day);
  });
}
/** 头一项修到几成；月中也往前走，不等月底才跳一下 */
export function headway(st: GameState, c: County): number {
  const q = c.queue[0];
  if (!q) return 0;
  const f = st.facs[c.owner], help = q.target.kind === 'wonder' ? WONDER_HELP * Math.max(0, countiesOf(st, c.owner).reduce((s, x) => s + (x === c ? 0 : countyOut(st, x).P), 0)) : 0;
  const p = ((countyOut(st, c).P + help) * (1 + (f ? mod(st, f, 'build') : 0))) / 3;
  return Math.min(0.99, (q.done + p * ((st.day % 30) / 30)) / q.cost);
}

// —— 托付太守 ——
/** 托付了的城，手头一空就自己排下一项（不动用府库的钱） */
export function tendCities(st: GameState, f: FacId) {
  for (const c of countiesOf(st, f)) {
    const w = c.tend ?? (st.auto ? 'even' : undefined);
    if (w && !c.queue.length) { const b = rankBuilds(st, c, w)[0]; if (b) enqueue(st, c, b.t); }
  }
}
const GAIN_NAME = [['F', 'grain', '粮'], ['C', 'coin', '钱'], ['P', 'prod', '工'], ['S', 'sci', '学'], ['iron', 'iron', '铁'], ['horse', 'horse', '马'], ['man', 'manpower', '兵源']] as const;
/** “每月多粮 6700、钱 3300” */
export function gainText(g: Built['gain']): string {
  const L = GAIN_NAME.map(([k, u, n]) => [n, g?.[k] ?? 0, u] as const).filter(([, v, u]) => v > 0 && !dqm(u, v).startsWith('±')).map(([n, v, u]) => `${n} ${qm(u, v)}`);
  return L.length ? `每月多${L.join('、')}` : '';
}
/** 还有没有可修的。答案和 rankBuilds(st, c).length > 0 一样，只是不必逐样估价 */
export function canBuild(st: GameState, c: County): boolean {
  if (whyNoWorks(st, c)) return false;
  for (let i = 1; i < 7; i++) if (buildOptions(st, c, i).some((o) => o.ok && o.target.kind === 'imp')) return true;
  return buildOptions(st, c, 0).some((o) => o.ok && o.target.kind === 'bld' && (o.target.b !== 'walls' || c.id === st.facs[c.owner].capital || atFront(st, c)));
}
/** 还闲着、又没托付出去的城 */
export const idleCities = (st: GameState, f: FacId) => countiesOf(st, f).filter((c) => !c.queue.length && !c.tend && canBuild(st, c));
