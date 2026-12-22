// 地图上的势力大字（P 社式国名）：按地盘的形状定位置、角度和字号，字号是地图上的固定尺寸，
// 随地图缩放；互相压字的先挪、再缩，最后放不下就不写（点地块仍能看到归属）。
import { P, neighbors } from '../engine/map';
import { isFar } from '../data/tribes';
import type { County, GameState } from '../engine/types';
import { EN } from '../i18n/lang';
import { tr } from '../i18n/tr';
/** 每个字占几个 em：汉字 1，英文字母平均约一半 */
const GW = EN ? 0.5 : 1;

export interface RealmLabel {
  id: string; // 势力 id + 第几块地盘
  fac: string;
  name: string;
  x: number;
  y: number;
  fs: number; // 字号（地图单位）
  ang: number; // 角度（度）
  sp: number; // 字距（em）
  w: number; // 整行长度（地图单位）
  hide: number[]; // 在哪几档缩放下不显示（见 RZ_EDGES）
}

/** 缩放分档：[下限, 上限)。第 4 档是近景，不写势力名 */
export const RZ_EDGES: [number, number][] = [[0.27, 0.5], [0.5, 0.75], [0.75, 1.1], [1.1, 1.5], [1.5, 3.6]];
export const rzOf = (z: number) => { const i = RZ_EDGES.findIndex(([, b]) => z < b); return i === -1 ? 4 : i; };
const MIN_PX = 6.5, MAX_PX = 50, FAR_PX = 70; // 屏幕上字太小看不清、太大挡视线
const FS_MIN = 4, FS_MAX = 62;
/** 小地盘（一两座城的部族、小诸侯）先按这个字号试，中景就能看到名字；压着别人再缩 */
const FS_SMALL = 13.2;
/** 标签占的矩形（测试用） */
export const boxOf = (l: RealmLabel): Box => {
  const c = Math.cos((l.ang * Math.PI) / 180), s = Math.sin((l.ang * Math.PI) / 180);
  let vis = 0; for (let i = 0; i < 5; i++) if (!l.hide.includes(i)) vis |= 1 << i;
  return { x: l.x, y: l.y, hw: l.w / 2, hh: l.fs * 0.55, c, s, vis };
};
const MAX_ANG = 32;

let UNIT = 0;
/** 相邻两处地点的典型距离（地图单位），用来给小地盘留出格子的宽度 */
function unit(cs: County[]): number {
  if (UNIT) return UNIT;
  const byId = new Map(cs.map((c) => [c.id, c]));
  const d: number[] = [];
  for (const c of cs) {
    const [x, y] = P(c.lon, c.lat);
    for (const n of neighbors(c.id)) { const o = byId.get(n); if (o && c.id < n) { const [u, v] = P(o.lon, o.lat); d.push(Math.hypot(u - x, v - y)); } }
  }
  d.sort((a, b) => a - b);
  UNIT = d[Math.floor(d.length / 2)] || 24;
  return UNIT;
}

/** 按缩放档决定显示与否 */
function hiddenIn(fs: number, max = MAX_PX): number[] {
  const out: number[] = [];
  RZ_EDGES.forEach(([lo, hi], i) => { if (i === 4 || fs * lo < MIN_PX || fs * hi > max) out.push(i); });
  return out;
}

export interface Box { x: number; y: number; hw: number; hh: number; c: number; s: number; vis: number }
export function overlap(a: Box, b: Box): boolean {
  if ((a.vis & b.vis) === 0) return false; // 从不同时出现
  if (Math.hypot(a.x - b.x, a.y - b.y) > Math.hypot(a.hw, a.hh) + Math.hypot(b.hw, b.hh)) return false;
  // 分离轴：两个矩形各两条轴
  const axes = [[a.c, a.s], [-a.s, a.c], [b.c, b.s], [-b.s, b.c]];
  const dx = b.x - a.x, dy = b.y - a.y;
  for (const [ux, uy] of axes) {
    const ra = a.hw * Math.abs(a.c * ux + a.s * uy) + a.hh * Math.abs(-a.s * ux + a.c * uy);
    const rb = b.hw * Math.abs(b.c * ux + b.s * uy) + b.hh * Math.abs(-b.s * ux + b.c * uy);
    if (Math.abs(dx * ux + dy * uy) > ra + rb) return false; // 找到分离轴，不重叠
  }
  return true;
}

/** 地盘连成片的几块（大的在前） */
function parts(own: County[]): County[][] {
  const left = new Map(own.map((c) => [c.id, c]));
  const out: County[][] = [];
  while (left.size) {
    const first = left.values().next().value!;
    left.delete(first.id);
    const comp = [first];
    for (let i = 0; i < comp.length; i++) for (const n of neighbors(comp[i].id)) { const c = left.get(n); if (c) { left.delete(n); comp.push(c); } }
    out.push(comp);
  }
  return out.sort((a, b) => b.length - a.length);
}

export function layoutRealms(st: GameState): RealmLabel[] {
  const u = unit(st.counties);
  const cand: (Omit<RealmLabel, 'hide'> & { L: number; Wp: number; n: number; pri: number })[] = [];
  for (const F of Object.values(st.facs)) {
    if (!F.alive) continue;
    const own = st.counties.filter((c) => c.owner === F.id);
    if (!own.length) continue;
    const ps = parts(own);
    ps.forEach((comp, k) => {
      if (k > 0 && (comp.length < 5 || comp.length < ps[0].length * 0.3)) return;
      const pts = comp.map((c) => P(c.lon, c.lat));
      const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length, my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      // 离边界最远的“腹地”
      const inC = new Set(comp.map((c) => c.id));
      const depth = new Map<string, number>();
      const q: string[] = [];
      for (const c of comp) if (neighbors(c.id).some((n) => !inC.has(n)) || neighbors(c.id).length < 3) { depth.set(c.id, 0); q.push(c.id); }
      for (let i = 0; i < q.length; i++) for (const n of neighbors(q[i])) if (inC.has(n) && !depth.has(n)) { depth.set(n, depth.get(q[i])! + 1); q.push(n); }
      const maxD = Math.max(0, ...comp.map((c) => depth.get(c.id) ?? 0));
      const core = comp.filter((c) => (depth.get(c.id) ?? 0) >= maxD).map((c) => P(c.lon, c.lat));
      const cx = core.reduce((s, p) => s + p[0], 0) / core.length, cy = core.reduce((s, p) => s + p[1], 0) / core.length;
      // 主轴（主成分）
      let sxx = 0, syy = 0, sxy = 0;
      for (const [x, y] of pts) { sxx += (x - mx) ** 2; syy += (y - my) ** 2; sxy += (x - mx) * (y - my); }
      const th = 0.5 * Math.atan2(2 * sxy, sxx - syy);
      const l1 = (sxx + syy) / 2 + Math.sqrt(((sxx - syy) / 2) ** 2 + sxy ** 2), l2 = (sxx + syy) / 2 - Math.sqrt(((sxx - syy) / 2) ** 2 + sxy ** 2);
      let ang = (th * 180) / Math.PI;
      if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
      if (pts.length < 3 || l1 < 1.6 * Math.max(l2, 1e-6)) ang = 0; // 圆滚滚的地盘就横着写
      ang = Math.max(-MAX_ANG, Math.min(MAX_ANG, ang));
      const c = Math.cos((ang * Math.PI) / 180), s = Math.sin((ang * Math.PI) / 180);
      // 中心：腹地和几何中心各取一半，再沿主轴挪到两端中间
      let x0 = (cx + mx) / 2, y0 = (cy + my) / 2;
      const along = pts.map(([x, y]) => (x - x0) * c + (y - y0) * s), perp = pts.map(([x, y]) => -(x - x0) * s + (y - y0) * c);
      const amin = Math.min(...along), amax = Math.max(...along);
      const shift = ((amin + amax) / 2) * 0.5;
      x0 += c * shift; y0 += s * shift;
      const L = 2 * Math.min(-amin + shift, amax - shift) + u * 0.9;
      const Wp = Math.max(...perp) - Math.min(...perp) + u * 0.9;
      const name = EN ? tr(F.name) : F.name;
      const n = [...name].length;
      let fs: number, sp: number;
      if (EN) {
        // 英文：字距固定很小，靠字号撑满
        sp = 0.06;
        fs = Math.max(FS_MIN, Math.min(L * 0.9 / (n * GW + sp * (n - 1)), Wp * 0.72, FS_MAX * 0.8));
      } else {
        fs = Math.max(FS_MIN, Math.min(L * 0.86 / (n + 0.25 * (n - 1)), Wp * 0.72, FS_MAX));
        sp = n > 1 ? Math.max(0.2, Math.min(n === 2 ? 0.7 : 1.1, (L * 0.8 / fs - n) / (n - 1))) : 0;
      }
      // 只有一两座城时，名字往下让一点，别被首府的军旗压住
      if (comp.length <= 3) y0 += u * 0.55;
      if (fs < FS_SMALL) { fs = FS_SMALL; sp = EN ? 0.06 : 0.2; }
      const w = fs * (n * GW + sp * (n - 1));
      cand.push({ id: F.id + (k ? '-' + k : ''), fac: F.id, name, x: x0, y: y0, fs, ang, sp, w, L, Wp, n, pri: fs * (F.id === st.player ? 1.5 : 1) * (k ? 0.8 : 1) });
    });
  }
  cand.sort((a, b) => b.pri - a.pri);
  const placed: Box[] = [];
  const out: RealmLabel[] = [];
  const maxPx = (f: string) => (isFar(f) ? FAR_PX : MAX_PX); // 外国地盘大、城少，走近一点还要看得到国名
  const mask = (fs: number, f: string) => { const h = hiddenIn(fs, maxPx(f)); let m = 0; for (let i = 0; i < 5; i++) if (!h.includes(i)) m |= 1 << i; return m; };
  // 每个字该落在自家地盘里：看离这个字最近的那座城归谁
  const spots = st.counties.map((c) => { const [x, y] = P(c.lon, c.lat); return { x, y, o: c.owner }; });
  const ownAt = (x: number, y: number) => { let d = Infinity, o: string | null = null; for (const q of spots) { const e = (q.x - x) ** 2 + (q.y - y) ** 2; if (e < d) { d = e; o = q.o; } } return o; };
  for (const L of cand) {
    const c = Math.cos((L.ang * Math.PI) / 180), s = Math.sin((L.ang * Math.PI) / 180);
    let best: { score: number; b: Box; fs: number; sp: number; w: number } | null = null;
    find: for (const k of [1, 0.86, 0.74, 0.62, 0.52, 0.42]) {
      const fs = L.fs * k;
      if (fs < FS_MIN * 0.9) break;
      const sp = EN ? L.sp : Math.max(0.25, L.sp * (k < 1 ? 0.8 : 1));
      const w = fs * (L.n * GW + sp * (L.n - 1));
      const vis = mask(fs, L.fac);
      if (!vis) break;
      const room = Math.max(0, (L.Wp - fs * 1.1) / 2), slide = Math.max(0, (L.L - w) / 2);
      const tries: [number, number][] = [[0, 0], [0, -room * 0.6], [0, room * 0.6], [-slide * 0.6, 0], [slide * 0.6, 0], [0, -room], [0, room], [-slide, 0], [slide, 0]];
      for (const [da, dp] of tries) {
        const b: Box = { x: L.x + c * da - s * dp, y: L.y + s * da + c * dp, hw: w / 2 + fs * 0.15, hh: fs * 0.62, c, s, vis };
        if (placed.some((p) => overlap(p, b))) continue;
        const N = EN ? 5 : Math.max(2, L.n);
        let hit = 0;
        for (let i = 0; i < N; i++) { const t = (i / (N - 1) - 0.5) * (w - fs * GW); if (ownAt(b.x + c * t, b.y + s * t) === L.fac) hit++; }
        // 出界一个字，和缩小一两号差不多难看；小到中景看不见更不划算
        const score = hit / N - (1 - k) * 0.7 - (fs < FS_SMALL ? 0.4 : 0);
        if (!best || score > best.score + 1e-6) best = { score, b, fs, sp, w };
        if (hit === N) break find;
      }
    }
    if (!best) continue;
    placed.push(best.b);
    out.push({ id: L.id, fac: L.fac, name: L.name, x: best.b.x, y: best.b.y, fs: best.fs, ang: L.ang, sp: best.sp, w: best.w, hide: hiddenIn(best.fs, maxPx(L.fac)) });
  }
  return out;
}
