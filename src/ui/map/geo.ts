// 地图几何：郡的维诺图格子（裁到陆地上）、海岸线、河流、湖泽、山峰。只算一次。
import { Delaunay } from 'd3-delaunay';
import { FAR_MOUNTAINS, FAR_WILDS } from '../../data/lands';
import { SITES } from '../../data/sites';
import { MOUNTAINS, OLD_LAKES } from '../../data/world';
import { LAND, NE_LAKES, P, type Pt, RIVERS, WORLD_H, WORLD_W } from '../../engine/world/map';

/** 全图竖着切成几条：左右循环时，每条各自挪到离视野最近的那一圈；看不见的不画 */
const NS = 8, SW = WORLD_W / NS;
export const stripOf = (x: number) => Math.max(0, Math.min(NS - 1, Math.floor(x / SW)));
/** 一条里的东西和它的左右边界（地图单位） */
export interface Chunk<T> { k: number; x0: number; x1: number; it: T[] }
/** 按横坐标分条；pad 是文字、箭头这类伸出去的宽度 */
export function chunk<T>(items: T[], xOf: (t: T) => number, pad = 0): Chunk<T>[] {
  const out: Chunk<T>[] = [];
  for (const t of items) { const x = xOf(t), k = stripOf(x); const c = (out[k] ??= { k, x0: x, x1: x, it: [] }); c.it.push(t); if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; }
  return out.filter(Boolean).map((c) => ({ ...c, x0: c.x0 - pad, x1: c.x1 + pad }));
}
/** 留一位小数。toFixed 慢好几倍，全图的线条要写几万个数 */
export const f1 = (v: number) => String(Math.round(v * 10) / 10);
const fp = (p: Pt) => `${f1(p[0])},${f1(p[1])}`;
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
function hash(k: string) {
  let h = 2166136261;
  for (let i = 0; i < k.length; i++) { h ^= k.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function jitter(a: Pt, b: Pt, amp: number, depth: number, rand: () => number): Pt[] {
  if (depth === 0) return [];
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (len < 2.5) return [];
  const off = (rand() * 2 - 1) * amp * len;
  const m: Pt = [(a[0] + b[0]) / 2 - (dy / len) * off, (a[1] + b[1]) / 2 + (dx / len) * off];
  return [...jitter(a, m, amp, depth - 1, rand), m, ...jitter(m, b, amp, depth - 1, rand)];
}
function smooth(pts: Pt[]): string {
  let d = `M${fp(pts[0])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${fp(c1)} ${fp(c2)} ${fp(p2)}`;
  }
  return d;
}

/** 用两条竖线裁多边形 */
function clipX(r: Pt[], x0: number, x1: number): Pt[] {
  const cut = (ps: Pt[], x: number, keep: (v: number) => boolean) => {
    const out: Pt[] = [];
    for (let i = 0; i < ps.length; i++) {
      const a = ps[i], b = ps[(i + 1) % ps.length], ia = keep(a[0]), ib = keep(b[0]);
      if (ia) out.push(a);
      if (ia !== ib) out.push([x, a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])]);
    }
    return out;
  };
  return cut(cut(r, x0, (v) => v >= x0), x1, (v) => v <= x1);
}

const ridge = (x: number, y: number, w: number, h: number, tip: number) => `M${f1(x - w)},${f1(y)}Q${f1(x - w * 0.62)},${f1(y - h * 0.3)} ${f1(x - w * 0.36)},${f1(y - h * 0.62)}Q${f1(x - w * 0.12)},${f1(y - h * 0.97)} ${f1(x + tip)},${f1(y - h)}Q${f1(x + w * 0.2)},${f1(y - h * 0.86)} ${f1(x + w * 0.42)},${f1(y - h * 0.52)}Q${f1(x + w * 0.7)},${f1(y - h * 0.18)} ${f1(x + w)},${f1(y)}`;

interface Site { kind: 'county' | 'wild'; id: string; name: string; x: number; y: number }
export interface Geo {
  sites: Site[];
  index: Map<string, number>;
  cells: string[];
  centroid: Pt[];
  edges: { d: string; a: number; b: number }[];
  /** 每条里的格子范围，和裁这几格用的陆地 */
  strips: { k: number; x0: number; x1: number; land: string; cells: number[]; edges: number[] }[];
  coast: { d: string; k: number; x0: number; x1: number }[];
  lakes: { d: string; x: number }[];
  oldLakes: { name: string; x: number; y: number; rx: number; ry: number }[];
  rivers: { d: string; w: number; name: string; label?: Pt; x0: number; x1: number }[];
  /** 墨线山：c 山脊，cs 阴面，cun 皴笔，cap(k) 从山尖往下 k 成的一块 */
  peaks: { x: number; y: number; h: number; c: string; cs: string; cun: string; cap: (k: number) => string }[];
}
let GEO: Geo | null = null;
export function geo(): Geo {
  if (GEO) return GEO;
  const sites: Site[] = [
    ...SITES.map((c) => { const [x, y] = P(c.lon, c.lat); return { kind: 'county' as const, id: c.id, name: c.name, x, y }; }),
    ...FAR_WILDS.map((w, i) => { const [x, y] = P(w[1], w[2]); return { kind: 'wild' as const, id: 'w' + i, name: w[0], x, y }; }),
  ];
  // 外圈加几个看不见的点，让边缘的格子不要拉得太长
  const ghosts: Pt[] = [];
  for (let x = -60; x <= WORLD_W + 60; x += 70) { ghosts.push([x, -60], [x, WORLD_H + 60]); }
  for (let y = 0; y <= WORLD_H; y += 70) { ghosts.push([-60, y], [WORLD_W + 60, y]); }
  const pts: Pt[] = [...sites.map((s) => [s.x, s.y] as Pt), ...ghosts];
  const vor = Delaunay.from(pts).voronoi([-80, -80, WORLD_W + 80, WORLD_H + 80]);
  const key = (p: Pt) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
  const box: [number, number][] = []; // 每格的左右边界
  const emap = new Map<string, { pts: Pt[]; cells: number[] }>();
  const cells: string[] = [];
  const centroid: Pt[] = [];
  sites.forEach((s, i) => {
    const poly = vor.cellPolygon(i) as Pt[] | null;
    if (!poly) { cells.push(''); centroid.push([s.x, s.y]); box.push([s.x, s.x]); return; }
    const seq: Pt[] = [];
    let cx = 0, cy = 0;
    for (let j = 0; j < poly.length - 1; j++) {
      const a = poly[j], b = poly[j + 1];
      cx += a[0]; cy += a[1];
      const ka = key(a), kb = key(b);
      if (ka === kb) continue;
      const fwd = ka < kb;
      const ek = fwd ? `${ka}|${kb}` : `${kb}|${ka}`;
      let e = emap.get(ek);
      if (!e) {
        const [p, q] = fwd ? [a, b] : [b, a];
        e = { pts: [p, ...jitter(p, q, 0.16, 3, rng(hash(ek))), q], cells: [] };
        emap.set(ek, e);
      }
      e.cells.push(i);
      const ps = fwd ? e.pts : [...e.pts].reverse();
      seq.push(...ps.slice(0, -1));
    }
    cells.push('M' + seq.map(fp).join('L') + 'Z');
    box.push([Math.min(...seq.map((q) => q[0])), Math.max(...seq.map((q) => q[0]))]);
    centroid.push([cx / (poly.length - 1), cy / (poly.length - 1)]);
  });
  const edges = [...emap.values()].filter((e) => e.cells.length === 2 && e.cells.every((c) => c < sites.length)).map((e) => ({ d: 'M' + e.pts.map(fp).join('L'), a: e.cells[0], b: e.cells[1] }));
  const rings = LAND.map((ring) => ring.map(([lo, la]) => P(lo, la)));
  // 分条：格子按城的位置归条，每条用自己那一段陆地来裁
  const strips = Array.from({ length: NS }, (_, k) => {
    const own = sites.map((_, i) => i).filter((i) => cells[i] && stripOf(sites[i].x) === k);
    const x0 = Math.max(-40, Math.min(...own.map((i) => box[i][0]))), x1 = Math.min(WORLD_W + 40, Math.max(...own.map((i) => box[i][1])));
    if (!own.length) return null;
    return { k, x0, x1, cells: own, edges: edges.map((_, i) => i).filter((i) => stripOf(sites[edges[i].a].x) === k), land: rings.map((r) => clipX(r, x0 - 2, x1 + 2)).filter((r) => r.length > 2).map((r) => 'M' + r.map(fp).join('L') + 'Z').join('') };
  }).filter((x) => x !== null);
  // 海岸线也分条，免得远在天边的海岸也跟着描
  const coastBy: string[][] = Array.from({ length: NS }, () => []);
  for (const r of rings) {
    let run: Pt[] = [], rk = -1;
    const flush = () => { if (run.length > 1) coastBy[rk].push('M' + run.map(fp).join('L')); };
    for (let i = 0; i < r.length - 1; i++) {
      const k = stripOf((r[i][0] + r[i + 1][0]) / 2);
      if (k !== rk) { flush(); run = [r[i]]; rk = k; }
      run.push(r[i + 1]);
    }
    flush();
  }
  const coast = coastBy.map((d, k) => ({ d: d.join(''), k, x0: k * SW - 60, x1: (k + 1) * SW + 60 })).filter((c) => c.d);
  const lakes = NE_LAKES.map((l) => ({ d: 'M' + l.pts.map(([lo, la]) => fp(P(lo, la))).join('L') + 'Z', x: P(...l.pts[0])[0] }));
  const oldLakes = OLD_LAKES.map((l) => { const [x, y] = P(l.lon, l.lat); return { name: l.name, x, y, rx: l.rx * 40 * 0.857, ry: l.ry * 40 }; });
  const rivers = RIVERS.map((r, i) => {
    const p = r.pts.map(([lo, la]) => P(lo, la));
    const wig: Pt[] = [];
    p.forEach((q, j) => { wig.push(q); if (j < p.length - 1) wig.push(...jitter(q, p[j + 1], 0.1, 1, rng(hash('r' + i + '-' + j)))); });
    return { x0: Math.min(...p.map((q) => q[0])), x1: Math.max(...p.map((q) => q[0])), d: smooth(wig), w: r.w * 0.55, name: r.name, label: r.label ? P(...r.label) : undefined };
  });
  const peaks: Geo['peaks'] = [];
  [...MOUNTAINS, ...FAR_MOUNTAINS].forEach((m, mi) => {
    const rand = rng(hash('m' + mi));
    const ps = m.pts.map(([lo, la]) => P(lo, la));
    for (let j = 0; j < ps.length - 1; j++) {
      const [a, b] = [ps[j], ps[j + 1]];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.max(1, Math.round(len / 7));
      for (let k = 0; k < n; k++) {
        const t = (k + rand() * 0.6) / n;
        const rows = rand() < 0.4 ? 2 : 1;
        for (let r = 0; r < rows; r++) {
          const s = 0.55 + rand() * 0.4 - r * 0.1;
          const x = a[0] + (b[0] - a[0]) * t + (rand() - 0.5) * 6 + (r ? 4 : 0);
          const y = a[1] + (b[1] - a[1]) * t + (rand() - 0.5) * 4 + (r ? 3.5 : 0);
          const h = 9 * s, w = 6.5 * s, tip = (rand() - 0.5) * 2 * s;
          peaks.push({
            x, y,
            c: ridge(x, y, w, h, tip),
            cap: (k) => ridge(x + tip * (1 - k), y - h * (1 - k), w * k, h * k, tip * k) + 'Z',
            cs: `M${f1(x + tip)},${f1(y - h)}Q${f1(x + w * 0.2)},${f1(y - h * 0.86)} ${f1(x + w * 0.42)},${f1(y - h * 0.52)}Q${f1(x + w * 0.7)},${f1(y - h * 0.18)} ${f1(x + w)},${f1(y)}L${f1(x + w * 0.05)},${f1(y)}Q${f1(x + tip * 0.4)},${f1(y - h * 0.5)} ${f1(x + tip)},${f1(y - h)}Z`,
            cun: `M${f1(x + w * 0.12)},${f1(y - h * 0.62)}q${f1(w * 0.12)},${f1(h * 0.18)} ${f1(w * 0.06)},${f1(h * 0.4)}M${f1(x + w * 0.42)},${f1(y - h * 0.32)}q${f1(w * 0.1)},${f1(h * 0.12)} ${f1(w * 0.02)},${f1(h * 0.28)}M${f1(x - w * 0.42)},${f1(y - h * 0.4)}q${f1(-w * 0.08)},${f1(h * 0.14)} ${f1(-w * 0.18)},${f1(h * 0.26)}`,
            h,
          });
        }
      }
    }
  });
  peaks.sort((p, q) => p.y - q.y);
  const index = new Map(sites.map((s, i) => [s.id, i]));
  GEO = { sites, index, cells, centroid, edges, strips, coast, lakes, oldLakes, rivers, peaks };
  return GEO;
}

let PAPER: string | null = null;
export function paperTexture(): string {
  if (PAPER !== null) return PAPER;
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 220;
    const g = c.getContext('2d');
    if (!g) return (PAPER = '');
    const rand = rng(7);
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = `rgba(90,70,40,${0.03 + rand() * 0.07})`;
      g.fillRect(rand() * 220, rand() * 220, 1 + rand() * 1.5, 1 + rand() * 1.5);
    }
    g.lineCap = 'round';
    for (let i = 0; i < 140; i++) {
      const x = rand() * 220, y = rand() * 220, a = rand() * Math.PI, l = 4 + rand() * 14;
      g.strokeStyle = `rgba(110,85,50,${0.05 + rand() * 0.08})`;
      g.lineWidth = 0.4 + rand() * 0.6;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (rand() - 0.5) * 4, y + Math.sin(a) * l * 0.5 + (rand() - 0.5) * 4, x + Math.cos(a) * l, y + Math.sin(a) * l);
      g.stroke();
    }
    PAPER = c.toDataURL('image/png');
  } catch { PAPER = ''; }
  return PAPER;
}

export const mix = (a: string, b: string, t: number) => {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((x, i) => Math.round(x + (pb[i] - x) * Math.max(0, Math.min(1, t)))).join(',')})`;
};
/** 按 a 的浓淡叠一层正片叠底的颜色（季节色） */
export const steep = (c: string, by: string, a: number) => {
  const n = c[0] === '#' ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) : c.slice(4, -1).split(',').map(Number);
  const m = [1, 3, 5].map((i) => parseInt(by.slice(i, i + 2), 16));
  return `rgb(${n.map((x, i) => Math.round(x * (1 - a + (a * m[i]) / 255))).join(',')})`;
};
/** 势力色先褪掉一些饱和度，再兑上纸色：淡彩铺底 */
export const wash = (hex: string, k = 0.55, sat = 0.6) => {
  const p = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const l = p[0] * 0.3 + p[1] * 0.59 + p[2] * 0.11;
  const paper = [0xf2, 0xea, 0xd6];
  return `rgb(${p.map((x, i) => { const d = l + (x - l) * sat; return Math.round(d + (paper[i] - d) * k); }).join(',')})`;
};
/** 势力色调成适合铺底的浅色 */
export const tint = (hex: string, k = 0.55) => mix(hex, '#EFE6D0', k);
