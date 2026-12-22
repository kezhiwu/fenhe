import { layoutRealms, rzOf } from './realm';
import { armyVisible, visibleSet } from '../engine/fog';
import { Fragment, type ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { FAR_MOUNTAINS } from '../data/lands';
import { FAR_SITE } from '../data/sites';
import { isFar } from '../data/tribes';
import { tripAt } from '../engine/foreign';
import { roadTo } from '../engine/roads';
import { MOUNTAINS, ZHOU_LABELS } from '../data/world';
import { countyOut } from '../engine/econ';
import { demandAt, supplyMap } from '../engine/supply';
import { routeRaided } from '../engine/trade';
import { GOODS, WONDER } from '../engine/tradedata';
import type { Army, GameState } from '../engine/types';
import { allied, atWar, char, county, rel, size, surnameOf } from '../engine/util';
import { chunk, f1, geo, mix, NS, P, paperTexture, steep, SW, tint, wash, WORLD_H, WORLD_W } from './geo';
import { I, IconPath } from './icons';
import { EN } from '../i18n/lang';
import { initial } from '../i18n/tr';

export type MapMode = 'owner' | 'dev' | 'order' | 'pop' | 'diplo' | 'supply' | 'trade';
type Pt = [number, number];
export type Sel = { kind: 'county' | 'army' | 'fac'; id: string } | null;

const ZMIN = 0.27, ZMAX = 3.6;
const SEASON_TINT = [['#CFE2B4', 0.16], ['#EAD9A0', 0.1], ['#E2B57A', 0.18], ['#C6D3DD', 0.26]] as const;
const SEAS: [string, number, number][] = [['渤海', 120.0, 38.9], ['东海', 123.2, 33.5], ['南海', 114.5, 20.2], ['大海', 151, 27], ['北海', 107.4, 53.0], ['西海', 60, 17.5]];

const shortName = (n: string) => n === '河南尹' ? '河南' : n.length > 2 && n.endsWith('郡') ? n.slice(0, -1) : n;

/** 地图军旗上的兵数，写得短：800、1500、1万2、9万8、12万 */
function menShort(ying: number): string {
  const m = Math.round(ying * 1000);
  if (EN) return m < 10000 ? String(Math.max(100, Math.round(m / 100) * 100)) : `${Math.round(m / 1000)}k`;
  if (m < 10000) return String(Math.max(100, Math.round(m / 100) * 100));
  const w = Math.floor(m / 10000), k = Math.round((m % 10000) / 1000);
  return w >= 10 || k === 0 ? `${Math.round(m / 10000)}万` : k === 10 ? `${w + 1}万` : `${w}万${k}`;
}

/** 一组画在同一圈里的东西：left/right 是它在图上的左右边界。apply() 按视野把它挪到最近的一圈，看不见就藏起来 */
function Seg(p: { x0: number; x1: number; children: ComponentChildren; class?: string; events?: boolean }) {
  return <g data-x0={f1(p.x0)} data-x1={f1(p.x1)} class={p.class} pointer-events={p.events ? undefined : 'none'}>{p.children}</g>;
}
type SegEl = SVGGElement & { _s?: { x0: number; x1: number; off: number; vis: boolean } };

export function MapView(p: {
  st: GameState;
  mode: MapMode;
  sel: Sel;
  targets: Map<string, 'move' | 'attack'>;
  path: string[] | null; // 选中军团的远行路线（含起点）
  focus: { id: string; n: number } | null;
  inset: { l: number; r: number };
  onCounty: (id: string) => void;
  onArmy: (id: string) => void;
  onBlank: () => void;
}) {
  const { st } = p;
  const me = st.player;
  const G = useMemo(geo, []);
  const paper = useMemo(paperTexture, []);
  const wrap = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const layer = useRef<SVGGElement>(null);
  const view = useRef({ x: 0, y: 0, z: 1.6 });
  const ptrs = useRef(new Map<number, Pt>());
  const g = useRef({ moved: false, sx: 0, sy: 0, vx: 0, vy: 0, d0: 0, z0: 1, wx: 0, wy: 0 });
  const anim = useRef(0);

  const segs = useRef<SegEl[]>([]);
  const wide = useRef<SVGGElement[]>([]); // 海面、纸纹、上下淡出：跟着视野走的横幅
  const wideAt = useRef(NaN);
  const apply = () => {
    const v = view.current;
    layer.current?.setAttribute('transform', `translate(${f1(v.x)} ${f1(v.y)}) scale(${v.z.toFixed(4)})`);
    const s = svg.current;
    if (s) {
      s.style.setProperty('--ls', Math.pow(v.z, -0.7).toFixed(3));
      s.setAttribute('data-lod', v.z < 0.75 ? 'far' : v.z < 1.5 ? 'mid' : 'near');
      s.setAttribute('data-rz', String(rzOf(v.z)));
    }
    // 左右循环：天下是一个圈，每一段都放到离视野最近的那一圈
    const { w } = size2();
    const L = -v.x / v.z, Rr = (w - v.x) / v.z, c = (L + Rr) / 2;
    for (const el of segs.current) {
      const d = (el._s ??= { x0: Number(el.dataset.x0), x1: Number(el.dataset.x1), off: 0, vis: true });
      const off = Math.round((c - (d.x0 + d.x1) / 2) / WORLD_W) * WORLD_W;
      const vis = d.x1 + off > L - 4 && d.x0 + off < Rr + 4;
      if (vis && off !== d.off) { el.setAttribute('transform', `translate(${off.toFixed(1)} 0)`); d.off = off; }
      if (vis !== d.vis) { el.style.display = vis ? '' : 'none'; d.vis = vis; }
    }
    if (!(Math.abs(c - wideAt.current) < WORLD_W / 6)) {
      wideAt.current = c;
      for (const el of wide.current) el.setAttribute('x', (c - WORLD_W).toFixed(1));
    }
  };
  // 每次重画后重新收集（新出现的段要补上位置）
  useLayoutEffect(() => {
    const root = layer.current;
    if (!root) return;
    segs.current = [...root.querySelectorAll<SegEl>('g[data-x0]')];
    for (const el of segs.current) if (el._s) { el._s.x0 = Number(el.dataset.x0); el._s.x1 = Number(el.dataset.x1); }
    wide.current = [...root.querySelectorAll<SVGGElement>('rect.wide')];
    wideAt.current = NaN;
    apply();
  });
  const size2 = () => ({ w: wrap.current?.offsetWidth ?? 844, h: wrap.current?.offsetHeight ?? 350 });
  const clamp = () => {
    const v = view.current, { w, h } = size2();
    v.z = Math.max(zmin(), Math.min(ZMAX, v.z));
    v.y = Math.min(36, Math.max(h - WORLD_H * v.z, v.y)); // 左右没有边，上下到头为止
    void w;
  };
  /** 最远能缩到多小：上下不露白，左右不看见第二个自己 */
  const zmin = () => { const { w, h } = size2(); return Math.max(ZMIN, h / WORLD_H, w / (WORLD_W * 0.72)); };
  const visCenter = (): Pt => { const { w, h } = size2(); return [(p.inset.l + w - p.inset.r) / 2, h * 0.47]; };
  const animateTo = (wx: number, wy: number, z: number) => {
    cancelAnimationFrame(anim.current);
    const v0 = { ...view.current };
    const [cx, cy] = visCenter();
    const zt = Math.max(zmin(), Math.min(ZMAX, z));
    // 走近的那一边：从倭国回大秦不必横穿中原
    const c0 = (cx - v0.x) / v0.z;
    wx += Math.round((c0 - wx) / WORLD_W) * WORLD_W;
    const target = { x: cx - wx * zt, y: cy - wy * zt, z: zt };
    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / 300), e = 1 - Math.pow(1 - t, 3);
      view.current = { x: v0.x + (target.x - v0.x) * e, y: v0.y + (target.y - v0.y) * e, z: v0.z + (target.z - v0.z) * e };
      clamp(); apply();
      if (t < 1) anim.current = requestAnimationFrame(step);
    };
    anim.current = requestAnimationFrame(step);
  };
  const zoomAt = (sx: number, sy: number, factor: number) => {
    const v = view.current;
    const z = Math.max(zmin(), Math.min(ZMAX, v.z * factor));
    const wx = (sx - v.x) / v.z, wy = (sy - v.y) / v.z;
    view.current = { x: sx - wx * z, y: sy - wy * z, z };
    clamp(); apply();
  };
  const homePt = (): Pt => { const c = county(st, st.facs[me].capital); return P(c.lon + 0.6, c.lat + 0.9); };
  useLayoutEffect(() => {
    const [x, y] = homePt();
    const [cx, cy] = visCenter();
    view.current = { x: cx - x * 1.6, y: cy - y * 1.6, z: 1.6 };
    clamp(); apply();
  }, []);
  useEffect(() => {
    if (!p.focus) return;
    const c = county(st, p.focus.id);
    if (!c) return;
    const [x, y] = P(c.lon, c.lat);
    animateTo(x, y, Math.max(view.current.z, 1.5));
  }, [p.focus?.n]);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => { e.preventDefault(); const [x, y] = local(e); zoomAt(x, y, Math.exp(-e.deltaY * 0.0016)); };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);
  const local = (e: { clientX: number; clientY: number }): Pt => {
    const el = wrap.current!;
    const r = el.getBoundingClientRect();
    const k = r.width / el.offsetWidth || 1;
    return [(e.clientX - r.left) / k, (e.clientY - r.top) / k];
  };
  const onDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((e.target as Element).closest('.map-ui')) return;
    cancelAnimationFrame(anim.current);
    const pt = local(e);
    ptrs.current.set(e.pointerId, pt);
    const Gs = g.current, v = view.current;
    if (ptrs.current.size === 1) Object.assign(Gs, { moved: false, sx: pt[0], sy: pt[1], vx: v.x, vy: v.y });
    else if (ptrs.current.size === 2) {
      const [a, b] = [...ptrs.current.values()];
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      Object.assign(Gs, { moved: true, d0: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, z0: v.z, wx: (mx - v.x) / v.z, wy: (my - v.y) / v.z });
      for (const id of ptrs.current.keys()) try { wrap.current!.setPointerCapture(id); } catch { /* 忽略 */ }
    }
  };
  const onMove = (e: PointerEvent) => {
    if (!ptrs.current.has(e.pointerId)) return;
    const pt = local(e);
    ptrs.current.set(e.pointerId, pt);
    const Gs = g.current;
    if (ptrs.current.size === 1) {
      const dx = pt[0] - Gs.sx, dy = pt[1] - Gs.sy;
      if (!Gs.moved && Math.hypot(dx, dy) > 6) { Gs.moved = true; try { wrap.current!.setPointerCapture(e.pointerId); } catch { /* 忽略 */ } }
      if (Gs.moved) { view.current.x = Gs.vx + dx; view.current.y = Gs.vy + dy; clamp(); apply(); }
    } else if (ptrs.current.size === 2) {
      const [a, b] = [...ptrs.current.values()];
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      const z = Math.max(zmin(), Math.min(ZMAX, (Gs.z0 * Math.hypot(a[0] - b[0], a[1] - b[1])) / Gs.d0));
      view.current = { x: mx - Gs.wx * z, y: my - Gs.wy * z, z };
      clamp(); apply();
    }
  };
  const onUp = (e: PointerEvent) => {
    if (!ptrs.current.delete(e.pointerId)) return;
    if (ptrs.current.size === 1) {
      const [pt] = [...ptrs.current.values()];
      Object.assign(g.current, { sx: pt[0], sy: pt[1], vx: view.current.x, vy: view.current.y });
    }
  };
  const tap = (f: () => void) => (e: Event) => { e.stopPropagation(); if (!g.current.moved) f(); };

  // —— 着色 ——
  const facColor = (f: string) => (f === 'none' ? '#D8CDB2' : st.facs[f]?.color ?? '#999');
  const sup = useMemo(() => (p.mode === 'supply' ? supplyMap(st, me) : null), [st, p.mode]);
  // 商路：本方的（粗金线）和别家通到本方的（细线）
  const tradeLines = useMemo(() => {
    if (p.mode !== 'trade') return [];
    const out: { key: string; d: string; x0: number; x1: number; ex: number; ey: number; mine: boolean; raided: boolean }[] = [];
    for (const F of Object.values(st.facs)) {
      if (!F.alive || !F.routes) continue;
      for (const r of F.routes) {
        const a = county(st, r.from), b = county(st, r.to);
        if (!a || !b || (F.id !== me && b.owner !== me)) continue;
        const [x1, y1] = P(a.lon, a.lat), [x2, y2] = P(b.lon, b.lat);
        const mx = (x1 + x2) / 2 - (y2 - y1) * 0.18, my = (y1 + y2) / 2 + (x2 - x1) * 0.18;
        out.push({ key: F.id + r.from + r.to, d: `M${f1(x1)},${f1(y1)}Q${f1(mx)},${f1(my)} ${f1(x2)},${f1(y2)}`, ex: x2, ey: y2, x0: Math.min(x1, x2, mx), x1: Math.max(x1, x2, mx), mine: F.id === me, raided: routeRaided(st, F.id, r) });
      }
    }
    return out;
  }, [st, p.mode]);
  const fillOf = (i: number): string => {
    const s = G.sites[i];
    if (s.kind === 'wild') return p.mode === 'owner' ? '#E2D9C2' : '#DDD4BD';
    const c = county(st, s.id);
    switch (p.mode) {
      case 'owner': return c.owner === 'none' ? '#E8E0CB' : wash(facColor(c.owner), c.owner === me ? 0.5 : 0.58, 0.85);
      case 'dev': {
        const lv = c.tiles.reduce((a, t) => a + t.lvl, 0) + Object.values(c.blds).reduce((a, b) => a + (b ?? 0), 0);
        return mix('#F1E8D2', '#5E7A3A', lv / 22);
      }
      case 'order': return c.owner === 'none' ? '#E0D6BE' : c.order >= 50 ? mix('#E8DFC5', '#6F9A5A', (c.order - 50) / 45) : mix('#E8DFC5', '#B8483A', (50 - c.order) / 40);
      case 'pop': return mix('#F1E8D2', '#7E5A3A', (c.pop - 1) / 10);
      case 'supply': {
        const x = sup?.get(c.id);
        if (!x) return '#DDD3BC';
        if (c.raided && c.raided > st.turn) return '#9A7A52';
        const d = demandAt(st, me, c.id);
        if (d > 0 && x.cap < d) return mix('#E8C9B0', '#B8483A', Math.min(1, (d - x.cap) / Math.max(4, d * 0.6)));
        return mix('#EFE6CC', '#4F7A3E', Math.min(1, x.cap / 40));
      }
      case 'trade': {
        if (c.good) return tint(GOODS[c.good].color, c.owner === me ? 0.25 : 0.55);
        return c.owner === me ? '#D8CCAE' : '#E6DDC6';
      }
      case 'diplo': {
        if (c.owner === me) return tint(facColor(me), 0.35);
        if (c.owner === 'none') return '#E0D6BE';
        if (atWar(st, me, c.owner)) return '#D88B7C';
        if (allied(st, me, c.owner)) return '#9DBB86';
        const r = rel(st, me, c.owner);
        if (r.truce > 0) return '#C9C2B0';
        return r.opinion >= 0 ? mix('#E6DCC4', '#86A86E', r.opinion / 80) : mix('#E6DCC4', '#C86E5E', -r.opinion / 80);
      }
    }
  };
  const cellSegs = G.strips;
  const ownerOf = (i: number) => (G.sites[i].kind === 'wild' ? 'wild' : county(st, G.sites[i].id).owner);
  const junOf = (i: number) => (G.sites[i].kind === 'wild' ? '' : county(st, G.sites[i].id).jun);
  const [tc, ta] = SEASON_TINT[(st.turn - 1) % 4];
  const lbl = (x: number, y: number, k = 1) => `transform:translate(${f1(x)}px,${f1(y)}px) scale(${k === 1 ? 'var(--ls,1)' : `calc(var(--ls,1)*${k})`})`;
  const selCounty = p.sel?.kind === 'county' ? p.sel.id : p.sel?.kind === 'army' ? st.armies.find((a) => a.id === p.sel!.id)?.loc : undefined;
  const selFac = p.sel?.kind === 'fac' ? p.sel.id : undefined;

  // 使团走的路：一段一段画，左右循环时各归各的一份天下
  const roads = useMemo(() => {
    const legs = (path: string[]) => path.slice(1).map((id, i) => {
      const [a, b] = [G.sites[G.index.get(path[i])!], G.sites[G.index.get(id)!]];
      return { x0: Math.min(a.x, b.x) - 3, x1: Math.max(a.x, b.x) + 3, d: `M${f1(a.x)},${f1(a.y)}L${f1(b.x)},${f1(b.y)}` };
    });
    const out: { key: string; plan?: boolean; legs: { x0: number; x1: number; d: string }[]; at?: [number, number] }[] = [];
    for (const x of st.facs[me]?.trips ?? []) { const s = G.sites[G.index.get(tripAt(st, x).id)!]; out.push({ key: x.to, legs: legs(x.path), at: [s.x, s.y] }); }
    if (selFac && isFar(selFac) && st.facs[selFac]?.alive && !out.some((o) => o.key === selFac)) { const r = roadTo(st, me, st.facs[me].capital, st.facs[selFac].capital); if (r) out.push({ key: selFac, plan: true, legs: legs(r.path) }); }
    return out;
  }, [st, selFac]);

  // 势力名（P 社式的大字国名）：按地盘形状排布，互相不压字，见 realm.ts
  const realmLabels = useMemo(() => layoutRealms(st), [st]);

  // 军团：同郡同势力合成一个棋子。战争迷雾：别家的兵只有在视野里才画出来
  const stacks = useMemo(() => {
    const vis = visibleSet(st, me);
    const m = new Map<string, Army[]>();
    for (const a of st.armies) { if (!armyVisible(st, me, a, vis)) continue; const k = a.loc + '|' + a.fac; m.set(k, [...(m.get(k) ?? []), a]); }
    const out: { key: string; fac: string; loc: string; armies: Army[]; n: number; x: number; y: number; k: string; gch: string; lab: string }[] = [];
    const perLoc = new Map<string, number>();
    for (const [k, arr] of m) {
      const [loc, fac] = k.split('|');
      const c = county(st, loc);
      const [x, y] = P(c.lon, c.lat);
      const idx = perLoc.get(loc) ?? 0;
      perLoc.set(loc, idx + 1);
      const n = arr.reduce((s, a) => s + size(a), 0);
      const inf = arr.reduce((s, a) => s + a.inf, 0), cav = arr.reduce((s, a) => s + a.cav, 0), arc = arr.reduce((s, a) => s + a.arc, 0);
      const kk = cav >= inf && cav >= arc ? 'cav' : arc > inf ? 'arc' : 'inf';
      const top = [...arr].sort((a, b) => size(b) - size(a))[0];
      const gname = char(st, top.gen)?.name;
      const gch = gname ? (EN ? initial(gname) : surnameOf(gname).slice(0, 1)) : initial(kk === 'cav' ? '骑' : kk === 'arc' ? '弓' : '步');
      const lab = menShort(n);
      out.push({ key: k, fac, loc, armies: arr, n, x: x + 3 + (idx % 2 ? 11 : 0), y: y - 4 - Math.floor(idx / 2) * 12, k: kk, gch, lab });
    }
    return out.sort((a, b) => (a.fac === me ? 1 : 0) - (b.fac === me ? 1 : 0));
  }, [st]);

  const arrows = st.armies.filter((a) => a.order.k !== 'hold' && (a.fac === me || ('to' in a.order && county(st, a.order.to).owner === me))).map((a) => {
    const to = (a.order as { to: string }).to;
    const A = county(st, a.loc), B = county(st, to);
    const [x1, y1] = P(A.lon, A.lat), [x2, y2] = P(B.lon, B.lat);
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
    const sx = x1 + (dx / L) * 5, sy = y1 + (dy / L) * 5, ex = x2 - (dx / L) * 6, ey = y2 - (dy / L) * 6;
    const mx = (sx + ex) / 2 - (dy / L) * L * 0.15, my = (sy + ey) / 2 + (dx / L) * L * 0.15;
    return { id: a.id, d: `M${f1(sx)},${f1(sy)}Q${f1(mx)},${f1(my)} ${f1(ex)},${f1(ey)}`, atk: a.order.k === 'attack', mine: a.fac === me, x0: Math.min(x1, x2) - 20, x1: Math.max(x1, x2) + 20, ex, ey, ang: Math.atan2(ey - my, ex - mx) * 180 / Math.PI };
  });
  const battles = st.report?.battles ?? [];
  const countySegs = useMemo(() => chunk(st.counties, (c) => P(c.lon, c.lat)[0], 60), [st]);

  // 山河：不随局势变
  const scenery = useMemo(() => {
    const land = '#2A241E';
    const seg = <T,>(name: string, items: T[], x0: (t: T) => number, x1: (t: T) => number, draw: (it: T[]) => ComponentChildren) => {
      const by: T[][] = [];
      for (const t of items) (by[Math.max(0, Math.min(NS - 1, Math.floor((x0(t) + x1(t)) / 2 / SW)))] ??= []).push(t);
      return by.map((it, k) => it && <Seg key={name + k} x0={Math.min(...it.map(x0)) - 12} x1={Math.max(...it.map(x1)) + 12}>{draw(it)}</Seg>);
    };
    return (
      <g pointer-events="none">
        {seg('r', G.rivers, (r) => r.x0, (r) => r.x1, (it) => <>
          {it.map((r, i) => <path key={'h' + i} d={r.d} fill="none" stroke="#F1E9D6" stroke-width={r.w + 2.4} stroke-linecap="round" opacity=".55" />)}
          {it.map((r, i) => <path key={'r' + i} d={r.d} fill="none" stroke="#5B7A82" stroke-width={r.w + 0.7} stroke-linecap="round" opacity=".85" />)}
          {it.map((r, i) => r.w > 0.9 ? <path key={'c' + i} d={r.d} fill="none" stroke="#C5D4D0" stroke-width={r.w - 0.35} stroke-linecap="round" /> : null)}
        </>)}
        {seg('l', G.lakes, (l) => l.x - 60, (l) => l.x + 60, (it) => it.map((l, i) => <path key={i} d={l.d} fill="#C5D4D0" stroke="#5B7A82" stroke-width=".6" />))}
        {seg('o', G.oldLakes, (l) => l.x - l.rx, (l) => l.x + l.rx, (it) => it.map((l) => <ellipse key={l.name} cx={l.x} cy={l.y} rx={l.rx} ry={l.ry} fill="#C5D4D0" stroke="#5B7A82" stroke-width=".6" />))}
        {G.coast.map((c) => <Seg key={'c' + c.k} x0={c.x0} x1={c.x1}><path d={c.d} fill="none" stroke={land} stroke-width=".9" stroke-linejoin="round" opacity=".85" /></Seg>)}
        <g class="peaks">
          {seg('p', G.peaks, (k) => k.x, (k) => k.x, (it) => it.map((k, i) => (
            <g key={i}>
              <path d={k.c + 'Z'} fill="#EEE6D2" opacity=".6" />
              <path d={k.c + 'Z'} fill="url(#mtnWash)" />
              <path d={k.cs} fill="#3E4446" opacity=".26" />
              <path d={k.cun} fill="none" stroke="#3A3530" stroke-width=".35" stroke-linecap="round" opacity=".55" />
              <path d={k.c} fill="none" stroke="#2A2622" stroke-width={k.h > 6.5 ? 0.62 : 0.5} stroke-linecap="round" stroke-linejoin="round" opacity=".85" />
            </g>
          )))}
        </g>
      </g>
    );
  }, []);
  // 州名、海名、山名、河名、远荒之名
  const placeNames = useMemo(() => {
    const it: { x: number; el: ComponentChildren }[] = [];
    for (const [n, lo, la] of ZHOU_LABELS) { const [x, y] = P(lo, la); it.push({ x, el: <text key={'z' + n} x={x} y={y} class="m-zhou" text-anchor="middle">{n}</text> }); }
    for (const [n, lo, la] of SEAS) { const [x, y] = P(lo, la); it.push({ x, el: <text key={'s' + n} x={x} y={y} class="m-sea" text-anchor="middle">{n}</text> }); }
    for (const m of [...MOUNTAINS, ...FAR_MOUNTAINS]) if (m.name && m.label) { const [x, y] = P(...m.label); it.push({ x, el: <g key={'m' + m.name} class="m-lod-mid" style={lbl(x, y)}><text class="m-mtn" text-anchor="middle">{m.name}</text></g> }); }
    for (const [i, r] of G.rivers.entries()) if (r.label) it.push({ x: r.label[0], el: <g key={'r' + i} class="m-lod-mid" style={lbl(r.label[0], r.label[1])}><text class="m-river" text-anchor="middle">{r.name}</text></g> });
    for (const s of G.sites) if (s.kind === 'wild' && s.name) it.push({ x: s.x, el: <g key={s.id} class="m-lod-mid" style={lbl(s.x, s.y)}><text class="m-wild" text-anchor="middle">{s.name}</text></g> });
    return chunk(it, (t) => t.x, 120).map((sg) => <Seg key={'n' + sg.k} x0={sg.x0} x1={sg.x1}>{sg.it.map((t) => t.el)}</Seg>);
  }, []);

  return (
    <div class="mapwrap" ref={wrap} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      <svg class="map" ref={svg} width="100%" height="100%" onClick={tap(p.onBlank)}>
        <defs>
          <pattern id="waves" width="14" height="9" patternUnits="userSpaceOnUse">
            <path d="M0,6 Q3.5,2.5 7,6 M7,1.5 Q10.5,-2 14,1.5" fill="none" stroke="#A9BAB4" stroke-width=".45" />
          </pattern>
          <pattern id="hatchShade" width="2.2" height="2.2" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
            <line x1="0" y1="0" x2="0" y2="2.2" stroke="#1E1A16" stroke-width=".8" />
          </pattern>
          <pattern id="wildHatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
            <line x1="0" y1="0" x2="0" y2="5" stroke="#9C8E72" stroke-width=".6" opacity=".6" />
          </pattern>
          <pattern id="tgtAtk" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="5" stroke="#A8322A" stroke-width="1.6" opacity=".55" />
          </pattern>
          <pattern id="tgtMove" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="5" stroke="#2F6B3A" stroke-width="1.4" opacity=".45" />
          </pattern>
          {paper && <pattern id="paperTex" width="220" height="220" patternUnits="userSpaceOnUse"><image href={paper} width="220" height="220" /></pattern>}
          {cellSegs.map((s) => <clipPath key={s.k} id={'land' + s.k}><path d={s.land} /></clipPath>)}
          <linearGradient id="fadeN" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#EFE7D3" /><stop offset=".3" stop-color="#EFE7D3" stop-opacity=".9" /><stop offset="1" stop-color="#EFE7D3" stop-opacity="0" /></linearGradient>
          <linearGradient id="fadeS" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#EFE7D3" /><stop offset=".3" stop-color="#EFE7D3" stop-opacity=".9" /><stop offset="1" stop-color="#EFE7D3" stop-opacity="0" /></linearGradient>
          <linearGradient id="mtnWash" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3E4648" stop-opacity=".78" /><stop offset=".45" stop-color="#6E7874" stop-opacity=".3" /><stop offset="1" stop-color="#A9AFA4" stop-opacity="0" /></linearGradient>
        </defs>
        <g ref={layer}>
          <rect class="wide" y={-400} width={WORLD_W * 2} height={WORLD_H + 800} fill="#D6DDD5" />
          <rect class="wide" y={-400} width={WORLD_W * 2} height={WORLD_H + 800} fill="url(#waves)" opacity=".8" />
          {G.coast.map((c) => (
            <Seg key={c.k} x0={c.x0} x1={c.x1}>
              <path d={c.d} fill="none" stroke="#A6B9B3" stroke-width="10" opacity=".35" />
              <path d={c.d} fill="none" stroke="#B9C9C2" stroke-width="5" opacity=".7" />
              <path d={c.d} fill="none" stroke="#C8D3CC" stroke-width="2.2" />
            </Seg>
          ))}
          {cellSegs.map((sg) => (
            <Seg key={sg.k} x0={sg.x0} x1={sg.x1} events>
              <g clip-path={`url(#land${sg.k})`}>
                {sg.cells.map((i) => {
                  const s = G.sites[i];
                  const isC = s.kind === 'county';
                  const t = isC ? p.targets.get(s.id) : undefined;
                  return (
                    <g key={s.id}>
                      <path d={G.cells[i]} fill={steep(fillOf(i), tc, ta * 0.45)} class={isC ? 'cell' : ''} data-id={s.id} onClick={isC ? tap(() => p.onCounty(s.id)) : tap(p.onBlank)} />
                      {!isC && <path d={G.cells[i]} fill="url(#wildHatch)" pointer-events="none" />}
                      {t && <path d={G.cells[i]} fill={t === 'attack' ? 'url(#tgtAtk)' : 'url(#tgtMove)'} pointer-events="none" />}
                      {isC && selFac && county(st, s.id).owner === selFac && <path d={G.cells[i]} fill="#1E1A16" opacity=".08" pointer-events="none" />}
                    </g>
                  );
                })}
              </g>
            </Seg>
          ))}
          {cellSegs.map((sg) => (
            <Seg key={sg.k} x0={sg.x0} x1={sg.x1}>
              <g clip-path={`url(#land${sg.k})`}>
                {sg.edges.map((i) => {
                  const e = G.edges[i];
                  const oa = ownerOf(e.a), ob = ownerOf(e.b);
                  if (oa === ob) {
                    if (oa === 'wild') return null;
                    // 同一郡内的县界很淡，郡界用虚线
                    return junOf(e.a) === junOf(e.b)
                      ? <path key={i} d={e.d} fill="none" stroke="#4A4038" stroke-width=".3" stroke-dasharray="1 1.6" opacity=".4" />
                      : <path key={i} d={e.d} fill="none" stroke="#4A4038" stroke-width=".55" stroke-dasharray="2.4 1.6" opacity=".75" />;
                  }
                  const war = oa !== 'wild' && ob !== 'wild' && (oa === me || ob === me) && atWar(st, oa, ob);
                  const wild = oa === 'wild' || ob === 'wild';
                  return (
                    <g key={i}>
                      {!wild && <path d={e.d} fill="none" stroke={war ? '#A8322A' : '#3A3129'} stroke-width={war ? 4.2 : 3.4} stroke-linejoin="round" stroke-linecap="round" opacity={war ? 0.22 : 0.1} />}
                      <path d={e.d} fill="none" stroke="#2A241E" stroke-width={war ? 1.1 : wild ? 0.6 : 0.85} stroke-linejoin="round" opacity={wild ? 0.45 : 0.9} />
                      {war && <path d={e.d} fill="none" stroke="#A8322A" stroke-width="1.1" stroke-dasharray="3.5 2.2" />}
                    </g>
                  );
                })}
              </g>
            </Seg>
          ))}
          {/* 河流湖泽、海岸、群山：不随局势变，只画一次 */}
          {scenery}
          {paper && <rect class="wide" y="0" width={WORLD_W * 2} height={WORLD_H} fill="url(#paperTex)" style="mix-blend-mode:multiply" opacity=".85" pointer-events="none" />}
          {/* 选中 */}
          {selCounty && (() => { const i = G.index.get(selCounty)!; const sg = G.strips.find((x) => x.cells.includes(i)); return sg && <Seg x0={sg.x0} x1={sg.x1}><path d={G.cells[i]} fill="none" stroke="#A8322A" stroke-width="2.2" clip-path={`url(#land${sg.k})`} /></Seg>; })()}

          {/* 文字 */}
          {placeNames}
          {chunk(realmLabels, (r) => r.x).map((sg) => (
            <Seg key={'rl' + sg.k} x0={Math.min(...sg.it.map((r) => r.x - r.w / 2))} x1={Math.max(...sg.it.map((r) => r.x + r.w / 2))}>
              {sg.it.map((r) => (
                <g key={r.id} class={'m-rl ' + r.hide.map((i) => 'rz' + i).join(' ')} transform={`translate(${f1(r.x)} ${f1(r.y)}) rotate(${r.ang.toFixed(1)})`}>
                  <text class="m-realm" text-anchor="middle" dy=".36em" x={f1((r.sp * r.fs) / 2)} style={`font-size:${f1(r.fs)}px;letter-spacing:${r.sp.toFixed(2)}em;stroke-width:${f1(Math.max(0.6, r.fs * 0.09))}px`}>{r.name}</text>
                </g>
              ))}
            </Seg>
          ))}
          {/* 郡名、治所 */}
          {countySegs.map((sg) => <Seg key={'c' + sg.k} x0={sg.x0} x1={sg.x1}>
            {sg.it.map((c) => {
              const [x, y] = P(c.lon, c.lat);
              const cap = st.facs[c.owner]?.capital === c.id;
              const sg = c.siege && c.siege.p > 0 ? c.siege.p : 0;
              return (
                <g key={c.id} style={lbl(x, y, FAR_SITE.has(c.id) ? 1.6 : 1)}>
                  {cap ? <g><path d="M-3.4,2.2V-1.2H-2.6V-2.4H-1.5V-1.2H-.55V-2.4H.55V-1.2H1.5V-2.4H2.6V-1.2H3.4V2.2Z" fill="#A8322A" stroke="#1E1A16" stroke-width=".45" /><path d="M-.9,2.2V.6Q0,-.4 .9,.6V2.2" fill="#F4ECDA" /></g>
                    : c.kind === 'seat' ? <g><path d="M-2.5,1.7V-.9H-1.9V-1.8H-1.1V-.9H-.4V-1.8H.4V-.9H1.1V-1.8H1.9V-.9H2.5V1.7Z" fill={c.blds.walls ? '#3A332B' : '#F4ECDA'} stroke="#1E1A16" stroke-width=".45" /><path d="M-.6,1.7V.5Q0,-.2 .6,.5V1.7" fill={c.blds.walls ? '#F4ECDA' : '#1E1A16'} opacity=".8" /></g>
                    : c.kind === 'pass' ? <path d="M-2.6,1.8V-1.2H2.6V1.8M-1,1.8V.2H1V1.8M-3,-1.2H3" fill="#F4ECDA" stroke="#1E1A16" stroke-width=".6" />
                    : c.kind === 'fort' ? <path d="M-2.2,1.6L0,-2L2.2,1.6Z" fill={c.blds.walls ? '#1E1A16' : '#F4ECDA'} stroke="#1E1A16" stroke-width=".6" />
                    : FAR_SITE.has(c.id) ? <path d="M-2,1.6V-.8L0,-2.4L2,-.8V1.6Z" fill="#F4ECDA" stroke="#6E6252" stroke-width=".6" />
                    : c.kind === 'tribe' ? <path d="M-2.4,1.6L0,-2.2L2.4,1.6ZM0,-2.2V-3.4L1.2,-2.9" fill="#E9DFC8" stroke="#6E6252" stroke-width=".6" />
                    : <circle r="1.3" fill={c.blds.walls ? '#1E1A16' : '#F4ECDA'} stroke="#1E1A16" stroke-width=".55" />}
                  {sg > 0 && <circle r="4.6" fill="none" stroke="#A8322A" stroke-width="1.4" stroke-dasharray={`${(sg * 28.9).toFixed(1)} 30`} transform="rotate(-90)" />}
                  <text class={(c.kind === 'tribe' ? 'm-tribe m-lod-mid' : c.kind === 'seat' || cap ? 'm-county m-lod-mid' : 'm-county m-xian m-lod-near') + (c.owner === me ? ' mine' : '')} y={c.kind === 'seat' ? 8.5 : 7.2} text-anchor="middle">{shortName(c.name)}</text>
                </g>
              );
            })}
          </Seg>)}
          {/* 商路、特产、奇观 */}
          {p.mode === 'trade' && (
            <g pointer-events="none">
              {tradeLines.map((r) => (
                <Seg key={r.key} x0={r.x0} x1={r.x1} class={'m-route' + (r.mine ? ' mine' : '') + (r.raided ? ' raided' : '')}>
                  <path d={r.d} fill="none" />
                  <circle cx={r.ex} cy={r.ey} r={r.mine ? 1.8 : 1.3} />
                </Seg>
              ))}
              {countySegs.map((sg) => <Seg key={'gd' + sg.k} x0={sg.x0} x1={sg.x1}>{sg.it.filter((c) => c.good).map((c) => { const [x, y] = P(c.lon, c.lat); return <g key={'g' + c.id} class="m-lod-mid" style={lbl(x - 6.5, y - 6.5)}><circle r="3.6" fill="#F4ECDA" stroke={GOODS[c.good!].color} stroke-width=".9" /><svg x="-2.6" y="-2.6" width="5.2" height="5.2" viewBox="0 0 24 24" fill="none" stroke={GOODS[c.good!].color} stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><IconPath n={GOODS[c.good!].icon} /></svg></g>; })}</Seg>)}
            </g>
          )}
          <g pointer-events="none">
            {countySegs.map((sg) => <Seg key={'wd' + sg.k} x0={sg.x0} x1={sg.x1}>{sg.it.filter((c) => c.wonders).flatMap((c) => Object.entries(c.wonders!).filter(([w, lv]) => lv > 0 && WONDER[w]).map(([w, lv], k) => {
              const [x, y] = P(c.lon, c.lat);
              const W = WONDER[w];
              return <g key={'w' + w} class={'m-wonder' + (p.mode === 'trade' ? '' : ' m-lod-mid')} style={lbl(x + 5.5, y - 2 - k * 7.5)}><rect x="-3.3" y="-3.3" width="6.6" height="6.6" rx="1" fill={W.ancient ? (lv > 1 ? '#7A5230' : '#B8A27A') : '#A8322A'} stroke="#1E1A16" stroke-width=".5" /><svg x="-2.6" y="-2.6" width="5.2" height="5.2" viewBox="0 0 24 24" fill="none" stroke="#F4ECDA" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><IconPath n="wonder" /></svg>{p.mode === 'trade' && <text x="4.4" y="1.8" class="m-wonder-n">{W.name}</text>}</g>;
            }))}</Seg>)}
          </g>
          {/* 进军箭头 */}
          <g pointer-events="none">
            {arrows.map((a) => (
              <Seg key={a.id} x0={a.x0} x1={a.x1} class={'m-arrow' + (a.atk ? ' atk' : '') + (a.mine ? ' mine' : ' foe')}>
                <path d={a.d} fill="none" stroke-width={a.atk ? 2.4 : 1.6} stroke-dasharray={a.atk ? undefined : '3 2'} />
                <path d="M0,0L-5,-2.6L-5,2.6Z" transform={`translate(${f1(a.ex)} ${f1(a.ey)}) rotate(${a.ang.toFixed(0)})`} />
              </Seg>
            ))}
          </g>
          {/* 上季的战斗 */}
          <g pointer-events="none">
            {battles.map((b, i) => {
              const c = county(st, b.county);
              const [x, y] = P(c.lon, c.lat);
              return <Seg key={i} x0={x - 10} x1={x + 24}><g class="m-lod-mid" style={lbl(x + 7, y - 2)}><circle r="4.4" fill={b.d > 0 ? '#A8322A' : '#2E4A62'} stroke="#1E1A16" stroke-width=".6" /><g transform="translate(-3.2 -3.2) scale(.27)" stroke="#F4ECDA" stroke-width="2.6" fill="none"><path d="M4 4l12 12M20 4L8 16M14 18l4-4M10 18l-4-4" /></g></g></Seg>;
            })}
          </g>
          {/* 远行：选中军团的路线，和各军的去处 */}
          <g pointer-events="none">
            {p.path && p.path.slice(1).map((id, i) => {
              const [a, b] = [county(st, p.path![i]), county(st, id)].map((c) => P(c.lon, c.lat));
              return <Seg key={'leg' + i} x0={Math.min(a[0], b[0]) - 4} x1={Math.max(a[0], b[0]) + 4}><path class="m-route" d={`M${f1(a[0])},${f1(a[1])}L${f1(b[0])},${f1(b[1])}`} /></Seg>;
            })}
            {[...new Set([...st.armies.filter((a) => a.fac === me && a.dest).map((a) => a.dest!), ...(p.path ? [p.path[p.path.length - 1]] : [])])].map((id) => {
              const c = county(st, id);
              const [fx, fy] = P(c.lon, c.lat);
              return <Seg key={'far' + id} x0={fx - 20} x1={fx + 24}><g style={lbl(fx - 6, fy - 6)}><path d="M0,6V-9" stroke="#1E1A16" stroke-width="1" /><path d="M0,-9h10l-2.6,2.8L10,-3.4H0Z" fill="#A8322A" stroke="#1E1A16" stroke-width=".6" /></g></Seg>;
            })}
          </g>
          {/* 出使：走过的路和使团此刻的所在；看着某个外国时，先画出要走的路 */}
          <g pointer-events="none">
            {roads.map((r) => (
              <Fragment key={r.key}>
                {r.legs.map((d, i) => <Seg key={i} x0={d.x0} x1={d.x1}><path class={'m-envoy' + (r.plan ? ' plan' : '')} d={d.d} /></Seg>)}
                {r.at && <Seg x0={r.at[0] - 12} x1={r.at[0] + 12}><g style={lbl(r.at[0], r.at[1])}><ellipse cy="5.6" rx="3" ry=".9" fill="#1E1A16" opacity=".2" /><path d="M0,5.6V-10" stroke="#5A3A22" stroke-width="1" stroke-linecap="round" /><path d="M0,-10q4.4,.6 4.8,3.6q-2.6,-1.4 -4.8,-1.2M0,-7q3.8,.8 4,3.4q-2.2,-1.2 -4,-1M0,-4q3.2,.7 3.4,3q-2,-1 -3.4,-.9" fill="#A8322A" stroke="#1E1A16" stroke-width=".35" /></g></Seg>}
              </Fragment>
            ))}
          </g>
          {/* 军团棋子 */}
          {chunk(stacks, (s) => s.x, 40).map((sg) => <Seg key={'u' + sg.k} x0={sg.x0} x1={sg.x1} events>
            {sg.it.map((s) => {
              const sel = p.sel?.kind === 'army' && s.armies.some((a) => a.id === p.sel!.id);
              const foe = s.fac !== me && atWar(st, me, s.fac);
              return (
                <g key={s.key} data-tut={s.fac === me ? 'my-army' : undefined} class={'m-unit' + (s.fac === me ? ' mine' : '') + (sel ? ' sel' : '') + (foe ? ' foe' : '')} style={lbl(s.x, s.y)} onClick={tap(() => p.onArmy(s.armies.sort((a, b) => size(b) - size(a))[0].id))}>
                  <ellipse cx="-4.6" cy="6.4" rx="4.2" ry="1.1" fill="#1E1A16" opacity=".18" />
                  <path d="M-4.6,6.4V-9.6" stroke="#1E1A16" stroke-width=".85" stroke-linecap="round" />
                  <circle cx="-4.6" cy="-10.2" r=".75" fill="#1E1A16" />
                  <path class="flag" d="M-4.2,-9.4H6.4L4.4,-5.6L6.4,-1.8H-4.2Z" fill={mix(facColor(s.fac), '#1E1A16', 0.12)} />
                  <text x="1" y="-3.1" class="m-unit-c" text-anchor="middle">{s.gch}</text>
                  <rect x="-3.8" y="0" width={[...s.lab].reduce((w, ch) => w + (ch > '~' ? 6.2 : 3.7), 3)} height="5.4" rx=".8" class="tag" />
                  <text x={-2.3} y="4.1" class="m-unit-n">{s.lab}</text>
                </g>
              );
            })}
          </Seg>)}
          {/* 可去的郡 */}
          <g pointer-events="none">
            {[...p.targets.entries()].map(([id, t]) => {
              const c = county(st, id);
              const [x, y] = P(c.lon, c.lat);
              return <Seg key={'t' + id} x0={x - 14} x1={x + 14}><g style={lbl(x, y + 14)}><circle r="5.2" fill={t === 'attack' ? '#A8322A' : '#2F6B3A'} stroke="#F4ECDA" stroke-width=".8" /><g transform="translate(-3.6 -3.6) scale(.3)" fill="none" stroke="#F4ECDA" stroke-width="2.6" stroke-linecap="round">{t === 'attack' ? <path d="M4 4l12 12M20 4L8 16" /> : <path d="M4 12h15M14 6l6 6-6 6" />}</g></g></Seg>;
            })}
          </g>
          {/* 上到大漠以北、下到南海尽头，渐渐隐去 */}
          <rect class="wide" y={-60} width={WORLD_W * 2} height={190} fill="url(#fadeN)" pointer-events="none" />
          <rect class="wide" y={WORLD_H - 120} width={WORLD_W * 2} height={180} fill="url(#fadeS)" pointer-events="none" />
        </g>
      </svg>
      <div class="map-vignette" />
      <div class="map-ui zoom" style={{ right: `${p.inset.r + 8}px` }}>
        <button onClick={() => { const { w, h } = size2(); zoomAt(w / 2, h / 2, 1.3); }} aria-label="放大"><I n="plus" /></button>
        <button onClick={() => { const { w, h } = size2(); zoomAt(w / 2, h / 2, 1 / 1.3); }} aria-label="缩小"><I n="minus" /></button>
        <button onClick={() => { const [x, y] = homePt(); animateTo(x, y, 1.6); }} aria-label="回到治所"><I n="home" /></button>
      </div>
    </div>
  );
}

export function useCountyOut(st: GameState, id: string) { return countyOut(st, county(st, id)); }
