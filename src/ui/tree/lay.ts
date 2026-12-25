// 任务树摆在哪里：各卷一段，卡片按格子排，前后相连的折线绕开卡片。每棵树只算一次。
import type { Tree } from '../../engine/tree/model';

/** 卡片宽高、格距、左边留给卷名的地方、每卷顶上留的空 */
export const W = 122, H = 110, PX = 136, PY = 144, LEFT = 74, ROOM = 30;
export interface Edge { from: string; to: string; any: boolean; secret: boolean; /** 隔得太远，平时不画，选中时才画 */ far: boolean; d: string }
export interface Fork { a: string; b: string; x1: number; x2: number; y: number }
export interface Box { w: number; h: number; at: Record<string, { x: number; y: number }>; bands: { top: number; h: number; x: number; x0: number; x1: number }[]; edges: Edge[]; forks: Fork[] }

const got = new WeakMap<Tree, Box>();
type Pt = [number, number];
/** 折线，拐角磨圆 */
function bend(p: Pt[]): string {
  let d = `M${p[0][0]} ${p[0][1]}`;
  for (let i = 1; i < p.length - 1; i++) {
    const a = p[i - 1], b = p[i], c = p[i + 1], l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
    if (l1 < 1 || l2 < 1) continue;
    const q = Math.min(8, l1 / 2, l2 / 2);
    d += `L${b[0] - ((b[0] - a[0]) / l1) * q} ${b[1] - ((b[1] - a[1]) / l1) * q}Q${b[0]} ${b[1]} ${b[0] + ((c[0] - b[0]) / l2) * q} ${b[1] + ((c[1] - b[1]) / l2) * q}`;
  }
  const e = p[p.length - 1];
  return `${d}L${e[0]} ${e[1]}`;
}

export function layout(T: Tree): Box {
  const hit = got.get(T);
  if (hit) return hit;
  let top = 0;
  const lows: number[] = [], bands = T.vols.map((_, i) => {
    const ns = T.nodes.filter((n) => n.vol === i), ys = ns.map((n) => n.y), xs = ns.map((n) => n.x), lo = Math.min(...ys), rows = Math.max(...ys) - lo + 1;
    const x0 = LEFT + Math.min(...xs) * PX, b = { top, h: Math.max(rows * PY + ROOM, 200), x: x0 - 62, x0, x1: LEFT + Math.max(...xs) * PX + W };
    lows.push(lo);
    top += b.h;
    return b;
  });
  const at: Box['at'] = {}, cell = new Set<string>();
  for (const n of T.nodes) { at[n.id] = { x: LEFT + n.x * PX, y: bands[n.vol].top + ROOM + (n.y - lows[n.vol]) * PY }; cell.add(`${n.x},${n.y}`); }
  const ys = [...new Set(T.nodes.map((n) => n.y))].sort((a, b) => a - b);
  const free = (x: number, y0: number, y1: number) => { for (let y = y0; y <= y1; y++) if (cell.has(`${x},${y}`)) return false; return true; };
  const route = (from: string, to: string): string => {
    const p = T.by[from], n = T.by[to], a = at[from], b = at[to], x1 = a.x + W / 2, y1 = a.y + H, x2 = b.x + W / 2, y2 = b.y, low = y1 + 17, high = y2 - 14;
    const straight = (): Pt[] => (x1 === x2 ? [[x1, y1], [x2, y2]] : [[x1, y1], [x1, high], [x2, high], [x2, y2]]);
    if (!ys.some((y) => y > p.y && y < n.y) || y2 - y1 < PY || free(p.x, p.y + 1, n.y - 1)) return bend(straight());
    if (free(n.x, p.y + 1, n.y - 1)) return bend([[x1, y1], [x1, low], [x2, low], [x2, y2]]);
    const gx = p.x <= n.x ? b.x - (PX - W) / 2 : b.x + W + (PX - W) / 2;
    return bend([[x1, y1], [x1, low], [gx, low], [gx, high], [x2, high], [x2, y2]]);
  };
  const edges: Edge[] = [], forks: Fork[] = [];
  for (const n of T.nodes) {
    for (const g of n.req) for (const p of g) { const from = T.by[p]; edges.push({ from: p, to: n.id, any: g.length > 1, secret: false, far: n.vol - from.vol > 1 || ys.indexOf(n.y) - ys.indexOf(from.y) > 6, d: route(p, n.id) }); }
    for (const f of n.flags) for (const s of T.from[f] ?? []) if (T.by[s.id].y < n.y && !n.req.flat().includes(s.id)) edges.push({ from: s.id, to: n.id, any: false, secret: true, far: n.vol - T.by[s.id].vol > 1, d: route(s.id, n.id) });
    for (const e of n.excl) { const m = T.by[e]; if (m.x > n.x && !T.nodes.some((k) => k.y === n.y && k.x > n.x && k.x < m.x)) forks.push({ a: n.id, b: e, x1: at[n.id].x + W, x2: at[e].x, y: at[n.id].y + 32 }); }
  }
  const box = { w: LEFT + T.cols * PX + 20, h: top + 40, at, bands, edges, forks };
  got.set(T, box);
  return box;
}
