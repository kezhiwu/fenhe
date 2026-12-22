// 往远方去的路：不必占着沿途，只要不与路上的人家打仗。海上另有商舶往来的航路。
import { crossing, neighbors, P } from './map';
import { SITES } from '../data/sites';
import type { FacId, GameState } from './types';
import { atWar, county } from './util';

/** 商舶走的航路（军队走不了） */
const SEA: [string, string][] = [
  ['kuaiji', 'yidu'], ['donglai', 'lelang'], ['kuaiji', 'dongye'], ['donglai', 'wujun'], ['wujun', 'kuaiji'], ['dongye', 'nanhai'], ['nanhai', 'hepu'], ['hepu', 'jiaozhi'],
  ['jiaozhi', 'rinan'], ['rinan', 'linyi'], ['dianchong', 'funan'], ['nanhai', 'funan'], ['huangzhi', 'tiaozhi'], ['huangzhi', 'haidong'],
];
const FOE = 900, NOBODY = 30;
interface Road { path: string[]; len: number; sea: number; foes: FacId[] }
/** 路网：每处通往哪里、多远（地图不变，只算一次） */
let NET: { at: Map<string, number>; out: { to: number; d: number }[][] } | null = null;
let XY: Map<string, [number, number]> | null = null;
let LANE: Map<string, string[]> | null = null;
const memo = new WeakMap<GameState, Map<string, Road | null>>();

function net() {
  if (NET) return NET;
  XY = new Map(SITES.map((s) => [s.id, P(s.lon, s.lat)]));
  LANE = new Map();
  for (const [a, b] of SEA) { LANE.set(a, [...(LANE.get(a) ?? []), b]); LANE.set(b, [...(LANE.get(b) ?? []), a]); }
  const at = new Map(SITES.map((s, i) => [s.id, i]));
  const out = SITES.map((s) => [...neighbors(s.id), ...(LANE!.get(s.id) ?? [])].map((n) => {
    const [ax, ay] = XY!.get(s.id)!, [bx, by] = XY!.get(n)!;
    return { to: at.get(n)!, d: Math.hypot(ax - bx, ay - by) };
  }));
  return (NET = { at, out });
}

/** 从一地到另一地最稳妥的路：绕开敌境，绕不开才硬闯 */
export function roadTo(st: GameState, f: FacId, from: string, to: string): Road | null {
  let m = memo.get(st);
  if (!m) memo.set(st, (m = new Map()));
  const key = `${st.turn}|${f}|${from}|${to}`;
  const hit = m.get(key);
  if (hit !== undefined) return hit;
  const { at, out } = net(), N = SITES.length, A = at.get(from)!, B = at.get(to)!;
  const dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N);
  const toll = new Map<FacId, number>(); // 过谁家的地要多绕多少
  const cost = (n: number) => {
    const o = county(st, SITES[n].id).owner;
    if (o === 'none') return NOBODY;
    if (n === B) return 0;
    let t = toll.get(o);
    if (t === undefined) toll.set(o, (t = atWar(st, f, o) ? FOE : 0));
    return t;
  };
  // 小顶堆
  const heap: [number, number][] = [[0, A]];
  const push = (e: [number, number]) => { let i = heap.push(e) - 1; while (i) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } };
  const pop = () => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) { let k = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[k][0]) k = c; if (k === i) break; [heap[k], heap[i]] = [heap[i], heap[k]]; i = k; }
    }
    return top;
  };
  dist[A] = 0;
  while (heap.length) {
    const [d, x] = pop();
    if (done[x]) continue;
    if (x === B) break;
    done[x] = 1;
    for (const e of out[x]) {
      if (done[e.to] || d + e.d >= dist[e.to]) continue;
      const v = d + e.d + cost(e.to);
      if (v < dist[e.to]) { dist[e.to] = v; prev[e.to] = x; push([v, e.to]); }
    }
  }
  let r: Road | null = null;
  if (dist[B] < Infinity) {
    const path = [to];
    for (let i = B; i !== A;) { i = prev[i]; path.unshift(SITES[i].id); }
    let len = 0, sea = 0;
    for (let i = 1; i < path.length; i++) {
      const [ax, ay] = XY!.get(path[i - 1])!, [bx, by] = XY!.get(path[i])!;
      len += Math.hypot(ax - bx, ay - by);
      if (crossing(path[i - 1], path[i]) === '海' || LANE!.get(path[i - 1])?.includes(path[i])) sea++;
    }
    const foes = path.slice(1, -1).map((id) => county(st, id).owner).filter((o) => atWar(st, f, o));
    r = { path, len, sea, foes };
  }
  m.set(key, r);
  return r;
}
/** 路通不通：沿途没有敌境 */
export const roadOpen = (st: GameState, f: FacId, t: FacId): boolean => { const r = roadTo(st, f, st.facs[f].capital, st.facs[t].capital); return !!r && !r.foes.length; };
