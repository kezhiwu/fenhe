// 地理：投影、陆地判断、河流、地形取样、郡与郡的相邻关系。只依赖数据，不碰 DOM。
import { Delaunay } from 'd3-delaunay';
import NE from '../../data/ne.json';
import { FAR_WILDS, LAND_ADJ, LAND_CUT } from '../../data/lands';
import { SITES } from '../../data/sites';
import { ADJ_ADD, ADJ_REMOVE, EXTRA_RIVERS, MOUNTAINS, OLD_LAKES } from '../../data/world';
import type { Terrain } from '../core/types';

export type Pt = [number, number];
// 天下全图：一张平铺的地图，处处同一比例，和中原一样；左右首尾相接，滑过东海就是大秦的西海。
const LONW = -19, LONE = 152, LATS = 4, LATN = 55;
const K = 40;
const CX = Math.cos((31 * Math.PI) / 180);
const U = K * CX;
const px = (lon: number) => (lon - LONW) * U;
const py = (lat: number) => (LATN - lat) * K;
export const WORLD_W = px(LONE);
export const WORLD_H = py(LATS);
export const P = (lon: number, lat: number): Pt => [px(lon), py(lat)];

const ne = NE as unknown as { land: Pt[][]; rivers: { name: string; w: number; pts: Pt[] }[]; lakes: { name: string; pts: Pt[] }[] };
export const LAND: Pt[][] = ne.land;
export const NE_LAKES = ne.lakes;

function inRing(lon: number, lat: number, ring: Pt[]): boolean {
  const row = rowsOf(ring).get(Math.floor(lat));
  if (!row) return false;
  let inside = false;
  for (const i of row) {
    const [xi, yi] = ring[i], [xj, yj] = ring[i ? i - 1 : ring.length - 1];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** 海岸线按纬度分行，判断一点在不在岸内时只看同一行的几段 */
const ROWS = new WeakMap<Pt[], Map<number, number[]>>();
function rowsOf(ring: Pt[]): Map<number, number[]> {
  let m = ROWS.get(ring);
  if (m) return m;
  m = new Map();
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i][1], b = ring[i ? i - 1 : ring.length - 1][1];
    for (let y = Math.floor(Math.min(a, b)); y <= Math.floor(Math.max(a, b)); y++) { const l = m.get(y); if (l) l.push(i); else m.set(y, [i]); }
  }
  ROWS.set(ring, m);
  return m;
}
const bounds = (r: Pt[]) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, y] of r) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; } return [a, b, c, d]; };
const LAND_BB = LAND.map(bounds), LAKE_BB = NE_LAKES.map((l) => bounds(l.pts));
const inBB = (lon: number, lat: number, b: number[]) => lon >= b[0] && lat >= b[1] && lon <= b[2] && lat <= b[3];
function onLand(lon: number, lat: number): boolean {
  if (!LAND.some((r, i) => inBB(lon, lat, LAND_BB[i]) && inRing(lon, lat, r))) return false;
  if (NE_LAKES.some((l, i) => inBB(lon, lat, LAKE_BB[i]) && inRing(lon, lat, l.pts))) return false;
  return true;
}

// 河流：Natural Earth 的“河”是今天的河道，东段（东经 113.6 以东）换成汉代故道
interface River { name: string; w: number; pts: Pt[]; label?: Pt }
function clipWest(pts: Pt[], lonMax: number): Pt[][] {
  const out: Pt[][] = [];
  let cur: Pt[] = [];
  for (const p of pts) {
    if (p[0] < lonMax) cur.push(p);
    else if (cur.length) { out.push(cur); cur = []; }
  }
  if (cur.length > 1) out.push(cur);
  return out.filter((s) => s.length > 1);
}
export const RIVERS: River[] = [
  ...ne.rivers.flatMap((r) => (r.name === '河' ? clipWest(r.pts, 113.62).map((pts) => ({ name: r.name, w: r.w, pts })) : [r])),
  ...EXTRA_RIVERS.map((r) => ({ ...r })),
];

// —— 距离工具（以“度”为单位，经度按纬度余弦压缩）——
function segDist(p: Pt, a: Pt, b: Pt): number {
  const ax = a[0] * CX, ay = a[1], bx = b[0] * CX, by = b[1], px = p[0] * CX, py = p[1];
  const dx = bx - ax, dy = by - ay;
  const L = dx * dx + dy * dy || 1e-9;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}
/** 离一组折线多远。先按一度见方分好格，问的时候只看近处那几段；比 reach 还远的一律答 Infinity */
function nearLines(lines: Pt[][], reach: number): (p: Pt) => number {
  const cells = new Map<number, [Pt, Pt][]>(), rx = reach / CX, key = (x: number, y: number) => Math.floor(x) * 1000 + Math.floor(y);
  for (const l of lines) for (let i = 0; i < l.length - 1; i++) {
    const [a, b] = [l[i], l[i + 1]];
    for (let x = Math.floor(Math.min(a[0], b[0]) - rx); x <= Math.max(a[0], b[0]) + rx; x++) {
      for (let y = Math.floor(Math.min(a[1], b[1]) - reach); y <= Math.max(a[1], b[1]) + reach; y++) { const k = key(x, y), L = cells.get(k); if (L) L.push([a, b]); else cells.set(k, [[a, b]]); }
    }
  }
  return (p) => {
    let d = Infinity;
    for (const [a, b] of cells.get(key(p[0], p[1])) ?? []) d = Math.min(d, segDist(p, a, b));
    return d <= reach ? d : Infinity;
  };
}
function segCross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const o = (p: Pt, q: Pt, r: Pt) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}
export function hash(k: string) {
  let h = 2166136261;
  for (let i = 0; i < k.length; i++) { h ^= k.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// —— 地形取样 ——
const RING_R = 0.3; // 度
const HEX_DIRS: Pt[] = [0, 60, 120, 180, 240, 300].map((a) => [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)]);
export function tilePos(lon: number, lat: number, i: number): Pt {
  if (i === 0) return [lon, lat];
  const [dx, dy] = HEX_DIRS[i - 1];
  return [lon + (dx * RING_R) / CX, lat + dy * RING_R];
}
/** 天下全图里新添的远方 */
function farTerrain(lon: number, lat: number, r: number, dr: number): Terrain {
  if (dr < 0.3) return 'river';
  if (lon > 125) return r < 0.3 ? 'plain' : r < 0.65 ? 'forest' : 'hills'; // 倭地山岛
  if (lat > 46.5) return r < 0.35 ? 'forest' : 'steppe'; // 漠北
  if (lat < 16 && lon > 92) return r < 0.45 ? 'forest' : r < 0.6 ? 'marsh' : 'plain'; // 扶南、顿逊
  if (lat < 31 && lon > 66) return r < 0.55 ? 'plain' : r < 0.8 ? 'forest' : 'hills'; // 天竺
  if (lon > 58) return lat > 42 ? (r < 0.8 ? 'steppe' : 'plain') : r < 0.35 ? 'desert' : r < 0.65 ? 'hills' : r < 0.85 ? 'steppe' : 'plain'; // 葱岭内外
  if (lon > 42) return r < 0.3 ? 'desert' : r < 0.6 ? 'hills' : 'plain'; // 安息
  if (lat < 33) return r < 0.5 ? 'desert' : 'plain'; // 海南岸
  return r < 0.5 ? 'plain' : r < 0.8 ? 'hills' : 'forest'; // 大秦
}
// 下面用到的门槛都在半度以内
const toMountain = nearLines(MOUNTAINS.map((m) => m.pts), 0.5), toRiver = nearLines(RIVERS.filter((r) => r.w >= 1.0).map((r) => r.pts), 0.5);
export function terrainAt(lon: number, lat: number, key: string): Terrain {
  if (!onLand(lon, lat)) return 'coast';
  const r = hash(key);
  const p: Pt = [lon, lat];
  for (const l of OLD_LAKES) {
    const dx = (lon - l.lon) / (l.rx * 1.35), dy = (lat - l.lat) / (l.ry * 1.35);
    if (dx * dx + dy * dy < 1) return 'marsh';
  }
  const dm = toMountain(p);
  if (dm < 0.2) return r < 0.25 ? 'forest' : 'mountain';
  const dr = toRiver(p);
  if (lon < 85.5 || lat < 15.5 || lat > 46.5 || lon > 131.5) return farTerrain(lon, lat, r, dr);
  if (lon < 101.6 && lat > 38.3) return dr < 0.15 ? 'river' : r < 0.6 ? 'desert' : 'steppe';
  // 东北林海：夫余、挹娄、高句丽
  if (lon > 123.3 && lat > 41.2) return dr < 0.15 ? 'river' : r < 0.45 ? 'forest' : r < 0.7 ? 'hills' : 'plain';
  // 漠南以北的戈壁
  if (lat > 43.3 && lon > 99 && lon < 117.5) return r < 0.5 ? 'desert' : 'steppe';
  // 青藏高原东缘：羌地
  if (lon < 99.8 && lat > 29.5 && lat < 36.5) return r < 0.5 ? 'mountain' : 'hills';
  if (lat > 40.4 || (lon < 104.8 && lat > 35.3) || (lon < 110.6 && lat > 37.9)) return dr < 0.15 ? 'river' : dm < 0.5 ? 'hills' : 'steppe';
  if (dm < 0.48) return r < 0.2 ? 'forest' : 'hills';
  if (dr < 0.16) return 'river';
  if (lat < 29.5 && lon < 106.5 && lon > 98) return r < 0.4 ? 'forest' : r < 0.75 ? 'hills' : 'plain';
  if (lat < 30.5) return r < 0.4 ? 'forest' : r < 0.55 ? 'hills' : r < 0.62 ? 'marsh' : 'plain';
  return r < 0.1 ? 'forest' : r < 0.17 ? 'hills' : 'plain';
}

// —— 相邻关系 ——
interface Edge { a: string; b: string; cross?: string }
interface MapGraph {
  adj: Map<string, string[]>;
  cross: Map<string, string | undefined>; // 键 'a|b'
  edges: Edge[];
}
let GRAPH: MapGraph | null = null;
/** 中原那一框以外 */
const afar = (s: { lon: number; lat: number }) => s.lon < 85.5 || s.lon > 131.5 || s.lat < 15.5 || s.lat > 46.5;
const ekey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const CROSS_RIVERS = RIVERS.filter((r) => r.name === '河' || r.name === '江' || r.name === '淮水' || r.name === '汉水');
export function graph(): MapGraph {
  if (GRAPH) return GRAPH;
  const sites: { id: string | null; lon: number; lat: number }[] = [
    ...SITES.map((c) => ({ id: c.id as string | null, lon: c.lon, lat: c.lat })),
    ...FAR_WILDS.map((w) => ({ id: null, lon: w[1], lat: w[2] })),
  ];
  const del = Delaunay.from(sites.map((s) => P(s.lon, s.lat)));
  const adj = new Map<string, string[]>(SITES.map((c) => [c.id, []]));
  const cross = new Map<string, string | undefined>();
  const edges: Edge[] = [];
  const seen = new Set<string>();
  const { halfedges, triangles } = del;
  for (let e = 0; e < triangles.length; e++) {
    const i = triangles[e], j = triangles[e % 3 === 2 ? e - 2 : e + 1];
    const A = sites[i], B = sites[j];
    if (!A.id || !B.id) continue;
    const k = ekey(A.id, B.id);
    if (seen.has(k)) continue;
    seen.add(k);
    void halfedges;
    const [ax, ay] = P(A.lon, A.lat), [bx, by] = P(B.lon, B.lat);
    if (Math.hypot(ax - bx, ay - by) > (afar(A) || afar(B) ? 470 : 175)) continue; // 远方地广城稀
    let land = 0;
    for (let s = 1; s < 10; s++) {
      const t = s / 10;
      if (onLand(A.lon + (B.lon - A.lon) * t, A.lat + (B.lat - A.lat) * t)) land++;
    }
    if (land < 7) continue;
    let cr: string | undefined;
    for (const r of CROSS_RIVERS) {
      for (let q = 0; q < r.pts.length - 1 && !cr; q++) if (segCross([A.lon, A.lat], [B.lon, B.lat], r.pts[q], r.pts[q + 1])) cr = r.name;
      if (cr === '河' || cr === '江') break;
    }
    adj.get(A.id)!.push(B.id);
    adj.get(B.id)!.push(A.id);
    cross.set(k, cr);
    edges.push({ a: A.id, b: B.id, cross: cr });
  }
  const drop = new Set([...ADJ_REMOVE, ...LAND_CUT].map(([a, b]) => ekey(a, b)));
  for (const k of drop) {
    if (!cross.has(k)) continue;
    const [a, b] = k.split('|');
    adj.set(a, adj.get(a)!.filter((x) => x !== b));
    adj.set(b, adj.get(b)!.filter((x) => x !== a));
    cross.delete(k);
  }
  const kept = edges.filter((e) => !drop.has(ekey(e.a, e.b)));
  for (const [a, b, cr] of [...ADJ_ADD, ...LAND_ADJ]) {
    const k = ekey(a, b);
    if (!cross.has(k)) { adj.get(a)!.push(b); adj.get(b)!.push(a); kept.push({ a, b, cross: cr }); }
    else { const e = kept.find((x) => ekey(x.a, x.b) === k); if (e && cr) e.cross = cr; }
    cross.set(k, cr ?? cross.get(k));
  }
  GRAPH = { adj, cross, edges: kept };
  return GRAPH;
}
export const neighbors = (id: string) => graph().adj.get(id) ?? [];
export const crossing = (a: string, b: string) => graph().cross.get(ekey(a, b));
