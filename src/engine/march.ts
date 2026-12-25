// 远行：给一支军团指一处远方，此后每季自己走一程。
// 本方与盟友的地界直接穿过；挡路的敌城、空城要打下来才能过去，兵力不够就停在城外待援。
import { neighbors } from './map';
import type { Army, FacId, GameState } from './types';
import { atWar, canPass, char, county, log, size } from './util';
import { attackEstimate, defenseEstimate } from './war';

/** 停下来的缘由（界面显示） */
export const HALT: Record<NonNullable<Army['halt']>, string> = {
  weak: '前方守军较强，停止前进待援', tired: '士气低落，停止前进休整', hungry: '粮草不继，停止前进就地补给',
};
const ODDS = 1.1; // 沿途攻城，战力要占一成优势
const passable = (st: GameState, f: FacId, id: string) => canPass(st, f, county(st, id).owner);
const attackable = (st: GameState, f: FacId, id: string) => { const o = county(st, id).owner; return o === 'none' || atWar(st, f, o); };

/** 从 from 到 to 的走法：友方地界一程算一步，要打的城按守军强弱折成几步；走不到返回 null */
export function route(st: GameState, a: Army, to: string): string[] | null {
  const f = a.fac;
  if (a.loc === to || !(passable(st, f, to) || attackable(st, f, to))) return null;
  const power = Math.max(0.5, attackEstimate(st, [a], county(st, to)));
  const cost = (id: string) => {
    if (passable(st, f, id)) return 1;
    const c = county(st, id);
    // 部族、空城不顺手去打，除非就是要去那里
    const extra = id !== to && c.owner === 'none' ? 3 : 0;
    return 2 + extra + Math.min(8, (defenseEstimate(st, c, f) / power) * 2);
  };
  const dist = new Map<string, number>([[a.loc, 0]]);
  const prev = new Map<string, string>();
  const open = new Set([a.loc]);
  while (open.size) {
    let x = '', dx = Infinity;
    for (const o of open) { const d = dist.get(o)!; if (d < dx) { dx = d; x = o; } }
    open.delete(x);
    if (x === to) break;
    for (const n of neighbors(x)) {
      if (!passable(st, f, n) && !attackable(st, f, n)) continue;
      const d = dx + cost(n);
      if (d < (dist.get(n) ?? Infinity) - 1e-9) { dist.set(n, d); prev.set(n, x); open.add(n); }
    }
  }
  if (!prev.has(to)) return null;
  const path: string[] = [];
  for (let x = to; x !== a.loc; x = prev.get(x)!) path.unshift(x);
  return path;
}

/** 一条走法里要打下来的城 */
export const toStorm = (st: GameState, f: FacId, path: string[]) => path.filter((id) => !passable(st, f, id));

export function setDest(st: GameState, armyId: string, to: string | undefined) {
  const a = st.armies.find((x) => x.id === armyId);
  if (!a) return;
  a.halt = undefined;
  if (!to) { a.dest = undefined; a.order = { k: 'hold' }; return; }
  if (!route(st, a, to)) return;
  a.dest = to;
  step(st, [a]);
}

/** 替同去一处的几支军团下本季军令 */
function step(st: GameState, group: Army[]) {
  const next = new Map<string, Army[]>();
  for (const a of group) {
    const p = route(st, a, a.dest!);
    if (!p) { // 前路断了：就地驻扎
      if (a.fac === st.player) log(st, `${char(st, a.gen)?.name ?? '一支军团'}前往${county(st, a.dest!).name}的道路不通，就地驻扎`);
      a.dest = undefined; a.halt = undefined; a.order = { k: 'hold' };
      continue;
    }
    next.set(p[0], [...(next.get(p[0]) ?? []), a]);
  }
  for (const [to, as] of next) {
    const f = as[0].fac;
    if (passable(st, f, to)) { for (const a of as) { a.halt = undefined; a.order = { k: 'move', to }; } continue; }
    const fit = as.filter((a) => a.morale > 35 && size(a) >= 0.3);
    const c = county(st, to);
    // 别的军团也在攻这座城的，一并算进来
    const help = st.armies.filter((x) => x.fac === f && !as.includes(x) && x.order.k === 'attack' && x.order.to === to);
    const sieging = c.siege?.by === f && c.siege.p > 0;
    const odds = fit.length ? attackEstimate(st, [...fit, ...help], c) / Math.max(0.3, defenseEstimate(st, c, f)) : 0;
    const go = odds >= ODDS * (sieging ? 0.8 : 1);
    for (const a of as) {
      const hungry = (a.supply ?? 1) < 0.4 && !sieging;
      if (!fit.includes(a)) { a.halt = 'tired'; a.order = { k: 'hold' }; }
      else if (hungry && odds < 2) { a.halt = 'hungry'; a.order = { k: 'hold' }; }
      else if (go) { a.halt = undefined; a.order = { k: 'attack', to }; }
      else { a.halt = 'weak'; a.order = { k: 'hold' }; }
    }
  }
}

/** 日历制：城里没动身的几支，各走各的下一程 */
export function nextLegs(st: GameState, f: FacId) {
  const by = new Map<string, Army[]>();
  for (const a of st.armies) if (a.fac === f && a.dest && !a.leg && a.loc !== a.dest && a.order.k === 'hold') by.set(a.loc + '>' + a.dest, [...(by.get(a.loc + '>' + a.dest) ?? []), a]);
  for (const g of by.values()) step(st, g);
}

/** 每季末替某家正在远行的军团下令；到了地方就停 */
export function marchOrders(st: GameState, f: FacId) {
  const by = new Map<string, Army[]>();
  for (const a of st.armies) {
    if (a.fac !== f || !a.dest) continue;
    if (a.loc === a.dest) { a.dest = undefined; a.halt = undefined; continue; }
    by.set(a.dest, [...(by.get(a.dest) ?? []), a]);
  }
  for (const g of by.values()) step(st, g);
}
/** 季末结算后：到了的报一声 */
export function arriveNotes(st: GameState, f: FacId) {
  for (const a of st.armies) {
    if (a.fac !== f || !a.dest || a.loc !== a.dest) continue;
    if (f === st.player) log(st, `${char(st, a.gen)?.name ?? '一支军团'}抵达${county(st, a.dest).name}`);
    a.dest = undefined; a.halt = undefined;
  }
}
