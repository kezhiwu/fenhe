import { layoutRealms, rzOf } from './realm';
import { armyVisible, visibleSet } from '../engine/fog';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { MOUNTAINS, ZHOU_LABELS } from '../data/world';
import { countyOut } from '../engine/econ';
import { demandAt, supplyMap } from '../engine/supply';
import { routeRaided } from '../engine/trade';
import { GOODS, WONDER } from '../engine/tradedata';
import type { Army, GameState } from '../engine/types';
import { allied, atWar, char, county, rel, size, surnameOf } from '../engine/util';
import { f1, geo, mix, P, paperTexture, tint, wash, WORLD_H, WORLD_W } from './geo';
import { I, IconPath } from './icons';
import { EN } from '../i18n/lang';
import { initial } from '../i18n/tr';

export type MapMode = 'owner' | 'dev' | 'order' | 'pop' | 'diplo' | 'supply' | 'trade';
type Pt = [number, number];
export type Sel = { kind: 'county' | 'army' | 'fac'; id: string } | null;

const ZMIN = 0.36, ZMAX = 3.6;
const SEASON_TINT = [['#CFE2B4', 0.16], ['#EAD9A0', 0.1], ['#E2B57A', 0.18], ['#C6D3DD', 0.26]] as const;
const SEAS: [string, number, number][] = [['渤海', 120.0, 38.9], ['东海', 123.2, 33.5], ['南海', 114.5, 20.6]];

const shortName = (n: string) => n === '河南尹' ? '河南' : n.length > 2 && n.endsWith('郡') ? n.slice(0, -1) : n;

/** 地图军旗上的兵数，写得短：800、1500、1万2、9万8、12万 */
function menShort(ying: number): string {
  const m = Math.round(ying * 1000);
  if (EN) return m < 10000 ? String(Math.max(100, Math.round(m / 100) * 100)) : `${Math.round(m / 1000)}k`;
  if (m < 10000) return String(Math.max(100, Math.round(m / 100) * 100));
  const w = Math.floor(m / 10000), k = Math.round((m % 10000) / 1000);
  return w >= 10 || k === 0 ? `${Math.round(m / 10000)}万` : k === 10 ? `${w + 1}万` : `${w}万${k}`;
}

export function MapView(p: {
  st: GameState;
  mode: MapMode;
  sel: Sel;
  targets: Map<string, 'move' | 'attack'>;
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

  const apply = () => {
    const v = view.current;
    layer.current?.setAttribute('transform', `translate(${f1(v.x)} ${f1(v.y)}) scale(${v.z.toFixed(4)})`);
    const s = svg.current;
    if (s) {
      s.style.setProperty('--ls', Math.pow(v.z, -0.7).toFixed(3));
      s.setAttribute('data-lod', v.z < 0.75 ? 'far' : v.z < 1.5 ? 'mid' : 'near');
      s.setAttribute('data-rz', String(rzOf(v.z)));
    }
  };
  const size2 = () => ({ w: wrap.current?.offsetWidth ?? 844, h: wrap.current?.offsetHeight ?? 350 });
  const clamp = () => {
    const v = view.current, { w, h } = size2();
    v.z = Math.max(ZMIN, Math.min(ZMAX, v.z));
    v.x = Math.min(w * 0.6, Math.max(w * 0.4 - WORLD_W * v.z, v.x));
    v.y = Math.min(h * 0.6, Math.max(h * 0.4 - WORLD_H * v.z, v.y));
  };
  const visCenter = (): Pt => { const { w, h } = size2(); return [(p.inset.l + w - p.inset.r) / 2, h * 0.47]; };
  const animateTo = (wx: number, wy: number, z: number) => {
    cancelAnimationFrame(anim.current);
    const v0 = { ...view.current };
    const [cx, cy] = visCenter();
    const zt = Math.max(ZMIN, Math.min(ZMAX, z));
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
    const z = Math.max(ZMIN, Math.min(ZMAX, v.z * factor));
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
      const z = Math.max(ZMIN, Math.min(ZMAX, (Gs.z0 * Math.hypot(a[0] - b[0], a[1] - b[1])) / Gs.d0));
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
    const out: { key: string; d: string; ex: number; ey: number; mine: boolean; raided: boolean }[] = [];
    for (const F of Object.values(st.facs)) {
      if (!F.alive || !F.routes) continue;
      for (const r of F.routes) {
        const a = county(st, r.from), b = county(st, r.to);
        if (!a || !b || (F.id !== me && b.owner !== me)) continue;
        const [x1, y1] = P(a.lon, a.lat), [x2, y2] = P(b.lon, b.lat);
        const mx = (x1 + x2) / 2 - (y2 - y1) * 0.18, my = (y1 + y2) / 2 + (x2 - x1) * 0.18;
        out.push({ key: F.id + r.from + r.to, d: `M${f1(x1)},${f1(y1)}Q${f1(mx)},${f1(my)} ${f1(x2)},${f1(y2)}`, ex: x2, ey: y2, mine: F.id === me, raided: routeRaided(st, F.id, r) });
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
  const ownerOf = (i: number) => (G.sites[i].kind === 'wild' ? 'wild' : county(st, G.sites[i].id).owner);
  const junOf = (i: number) => (G.sites[i].kind === 'wild' ? '' : county(st, G.sites[i].id).jun);
  const [tc, ta] = SEASON_TINT[(st.turn - 1) % 4];
  const lbl = (x: number, y: number) => `transform:translate(${f1(x)}px,${f1(y)}px) scale(var(--ls,1))`;
  const selCounty = p.sel?.kind === 'county' ? p.sel.id : p.sel?.kind === 'army' ? st.armies.find((a) => a.id === p.sel!.id)?.loc : undefined;
  const selFac = p.sel?.kind === 'fac' ? p.sel.id : undefined;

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
    return { id: a.id, d: `M${f1(sx)},${f1(sy)}Q${f1(mx)},${f1(my)} ${f1(ex)},${f1(ey)}`, atk: a.order.k === 'attack', mine: a.fac === me, ex, ey, ang: Math.atan2(ey - my, ex - mx) * 180 / Math.PI };
  });
  const battles = st.report?.battles ?? [];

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
          <clipPath id="landClip"><path d={G.land} /></clipPath>
          <linearGradient id="mtnWash" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3E4648" stop-opacity=".78" /><stop offset=".45" stop-color="#6E7874" stop-opacity=".3" /><stop offset="1" stop-color="#A9AFA4" stop-opacity="0" /></linearGradient>
        </defs>
        <g ref={layer}>
          <rect x={-400} y={-400} width={WORLD_W + 800} height={WORLD_H + 800} fill="#D6DDD5" />
          <rect x={-400} y={-400} width={WORLD_W + 800} height={WORLD_H + 800} fill="url(#waves)" opacity=".8" />
          <path d={G.land} fill="none" stroke="#A6B9B3" stroke-width="10" opacity=".35" />
          <path d={G.land} fill="none" stroke="#B9C9C2" stroke-width="5" opacity=".7" />
          <path d={G.land} fill="none" stroke="#C8D3CC" stroke-width="2.2" />
          <g clip-path="url(#landClip)">
            {G.sites.map((s, i) => {
              const isC = s.kind === 'county';
              const t = isC ? p.targets.get(s.id) : undefined;
              return (
                <g key={s.id}>
                  <path d={G.cells[i]} fill={fillOf(i)} class={isC ? 'cell' : ''} data-id={s.id} onClick={isC ? tap(() => p.onCounty(s.id)) : tap(p.onBlank)} />
                  {!isC && <path d={G.cells[i]} fill="url(#wildHatch)" pointer-events="none" />}
                  {t && <path d={G.cells[i]} fill={t === 'attack' ? 'url(#tgtAtk)' : 'url(#tgtMove)'} pointer-events="none" />}
                  {isC && selFac && county(st, s.id).owner === selFac && <path d={G.cells[i]} fill="#1E1A16" opacity=".08" pointer-events="none" />}
                </g>
              );
            })}
            <rect x="0" y="0" width={WORLD_W} height={WORLD_H} fill={tc} opacity={ta * 0.45} style="mix-blend-mode:multiply" pointer-events="none" />
            <g pointer-events="none">
              {G.edges.map((e, i) => {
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
          </g>
          {/* 河流湖泽 */}
          <g pointer-events="none">
            {G.rivers.map((r, i) => <path key={'h' + i} d={r.d} fill="none" stroke="#F1E9D6" stroke-width={r.w + 2.4} stroke-linecap="round" opacity=".55" />)}
            {G.rivers.map((r, i) => <path key={'r' + i} d={r.d} fill="none" stroke="#5B7A82" stroke-width={r.w + 0.7} stroke-linecap="round" opacity=".85" />)}
            {G.rivers.map((r, i) => r.w > 0.9 ? <path key={'c' + i} d={r.d} fill="none" stroke="#C5D4D0" stroke-width={r.w - 0.35} stroke-linecap="round" /> : null)}
            {G.lakes.map((d, i) => <path key={'l' + i} d={d} fill="#C5D4D0" stroke="#5B7A82" stroke-width=".6" />)}
            {G.oldLakes.map((l) => <ellipse key={l.name} cx={l.x} cy={l.y} rx={l.rx} ry={l.ry} fill="#C5D4D0" stroke="#5B7A82" stroke-width=".6" />)}
          </g>
          <path d={G.land} fill="none" stroke="#2A241E" stroke-width=".9" stroke-linejoin="round" pointer-events="none" opacity=".85" />
          <g pointer-events="none" class="peaks">
            {G.peaks.map((k, i) => (
              <g key={i}>
                <path d={k.c + 'Z'} fill="#EEE6D2" opacity=".6" />
                <path d={k.c + 'Z'} fill="url(#mtnWash)" />
                <path d={k.cs} fill="#3E4446" opacity=".26" />
                <path d={k.cun} fill="none" stroke="#3A3530" stroke-width=".35" stroke-linecap="round" opacity=".55" />
                <path d={k.c} fill="none" stroke="#2A2622" stroke-width={k.h > 6.5 ? 0.62 : 0.5} stroke-linecap="round" stroke-linejoin="round" opacity=".85" />
              </g>
            ))}
          </g>
          {paper && <rect x="0" y="0" width={WORLD_W} height={WORLD_H} fill="url(#paperTex)" style="mix-blend-mode:multiply" opacity=".85" pointer-events="none" />}
          {/* 选中 */}
          {selCounty && (() => { const i = G.index.get(selCounty)!; return <path d={G.cells[i]} fill="none" stroke="#A8322A" stroke-width="2.2" pointer-events="none" clip-path="url(#landClip)" />; })()}

          {/* 文字 */}
          <g pointer-events="none">
            {ZHOU_LABELS.map(([n, lo, la]) => { const [x, y] = P(lo, la); return <text key={n} x={x} y={y} class="m-zhou" text-anchor="middle">{n}</text>; })}
            {SEAS.map(([n, lo, la]) => { const [x, y] = P(lo, la); return <text key={n} x={x} y={y} class="m-sea" text-anchor="middle">{n}</text>; })}
            {MOUNTAINS.filter((m) => m.name && m.label).map((m) => <g key={m.name} class="m-lod-mid" style={lbl(...P(...m.label!))}><text class="m-mtn" text-anchor="middle">{m.name}</text></g>)}
            {G.rivers.filter((r) => r.label).map((r, i) => <g key={'rl' + i} class="m-lod-mid" style={lbl(r.label![0], r.label![1])}><text class="m-river" text-anchor="middle">{r.name}</text></g>)}
            {G.sites.filter((s) => s.kind === 'wild').map((s) => <g key={s.id} class="m-lod-mid" style={lbl(s.x, s.y)}><text class="m-wild" text-anchor="middle">{s.name}</text></g>)}
            {realmLabels.map((r) => (
              <g key={r.id} class={'m-rl ' + r.hide.map((i) => 'rz' + i).join(' ')} transform={`translate(${f1(r.x)} ${f1(r.y)}) rotate(${r.ang.toFixed(1)})`}>
                <text class="m-realm" text-anchor="middle" dy=".36em" x={f1((r.sp * r.fs) / 2)} style={`font-size:${f1(r.fs)}px;letter-spacing:${r.sp.toFixed(2)}em;stroke-width:${f1(Math.max(0.6, r.fs * 0.09))}px`}>{r.name}</text>
              </g>
            ))}
          </g>
          {/* 郡名、治所 */}
          <g pointer-events="none">
            {st.counties.map((c) => {
              const [x, y] = P(c.lon, c.lat);
              const cap = st.facs[c.owner]?.capital === c.id;
              const sg = c.siege && c.siege.p > 0 ? c.siege.p : 0;
              return (
                <g key={c.id} style={lbl(x, y)}>
                  {cap ? <g><path d="M-3.4,2.2V-1.2H-2.6V-2.4H-1.5V-1.2H-.55V-2.4H.55V-1.2H1.5V-2.4H2.6V-1.2H3.4V2.2Z" fill="#A8322A" stroke="#1E1A16" stroke-width=".45" /><path d="M-.9,2.2V.6Q0,-.4 .9,.6V2.2" fill="#F4ECDA" /></g>
                    : c.kind === 'seat' ? <g><path d="M-2.5,1.7V-.9H-1.9V-1.8H-1.1V-.9H-.4V-1.8H.4V-.9H1.1V-1.8H1.9V-.9H2.5V1.7Z" fill={c.blds.walls ? '#3A332B' : '#F4ECDA'} stroke="#1E1A16" stroke-width=".45" /><path d="M-.6,1.7V.5Q0,-.2 .6,.5V1.7" fill={c.blds.walls ? '#F4ECDA' : '#1E1A16'} opacity=".8" /></g>
                    : c.kind === 'pass' ? <path d="M-2.6,1.8V-1.2H2.6V1.8M-1,1.8V.2H1V1.8M-3,-1.2H3" fill="#F4ECDA" stroke="#1E1A16" stroke-width=".6" />
                    : c.kind === 'fort' ? <path d="M-2.2,1.6L0,-2L2.2,1.6Z" fill={c.blds.walls ? '#1E1A16' : '#F4ECDA'} stroke="#1E1A16" stroke-width=".6" />
                    : c.kind === 'tribe' ? <path d="M-2.4,1.6L0,-2.2L2.4,1.6ZM0,-2.2V-3.4L1.2,-2.9" fill="#E9DFC8" stroke="#6E6252" stroke-width=".6" />
                    : <circle r="1.3" fill={c.blds.walls ? '#1E1A16' : '#F4ECDA'} stroke="#1E1A16" stroke-width=".55" />}
                  {sg > 0 && <circle r="4.6" fill="none" stroke="#A8322A" stroke-width="1.4" stroke-dasharray={`${(sg * 28.9).toFixed(1)} 30`} transform="rotate(-90)" />}
                  <text class={(c.kind === 'tribe' ? 'm-tribe m-lod-mid' : c.kind === 'seat' || cap ? 'm-county m-lod-mid' : 'm-county m-xian m-lod-near') + (c.owner === me ? ' mine' : '')} y={c.kind === 'seat' ? 8.5 : 7.2} text-anchor="middle">{shortName(c.name)}</text>
                </g>
              );
            })}
          </g>
          {/* 商路、特产、奇观 */}
          {p.mode === 'trade' && (
            <g pointer-events="none">
              {tradeLines.map((r) => (
                <g key={r.key} class={'m-route' + (r.mine ? ' mine' : '') + (r.raided ? ' raided' : '')}>
                  <path d={r.d} fill="none" />
                  <circle cx={r.ex} cy={r.ey} r={r.mine ? 1.8 : 1.3} />
                </g>
              ))}
              {st.counties.filter((c) => c.good).map((c) => { const [x, y] = P(c.lon, c.lat); return <g key={'g' + c.id} class="m-lod-mid" style={lbl(x - 6.5, y - 6.5)}><circle r="3.6" fill="#F4ECDA" stroke={GOODS[c.good!].color} stroke-width=".9" /><svg x="-2.6" y="-2.6" width="5.2" height="5.2" viewBox="0 0 24 24" fill="none" stroke={GOODS[c.good!].color} stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><IconPath n={GOODS[c.good!].icon} /></svg></g>; })}
            </g>
          )}
          <g pointer-events="none">
            {st.counties.filter((c) => c.wonders).flatMap((c) => Object.entries(c.wonders!).filter(([w, lv]) => lv > 0 && WONDER[w]).map(([w, lv], k) => {
              const [x, y] = P(c.lon, c.lat);
              const W = WONDER[w];
              return <g key={'w' + w} class={'m-wonder' + (p.mode === 'trade' ? '' : ' m-lod-mid')} style={lbl(x + 5.5, y - 2 - k * 7.5)}><rect x="-3.3" y="-3.3" width="6.6" height="6.6" rx="1" fill={W.ancient ? (lv > 1 ? '#7A5230' : '#B8A27A') : '#A8322A'} stroke="#1E1A16" stroke-width=".5" /><svg x="-2.6" y="-2.6" width="5.2" height="5.2" viewBox="0 0 24 24" fill="none" stroke="#F4ECDA" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><IconPath n="wonder" /></svg>{p.mode === 'trade' && <text x="4.4" y="1.8" class="m-wonder-n">{W.name}</text>}</g>;
            }))}
          </g>
          {/* 进军箭头 */}
          <g pointer-events="none">
            {arrows.map((a) => (
              <g key={a.id} class={'m-arrow' + (a.atk ? ' atk' : '') + (a.mine ? ' mine' : ' foe')}>
                <path d={a.d} fill="none" stroke-width={a.atk ? 2.4 : 1.6} stroke-dasharray={a.atk ? undefined : '3 2'} />
                <path d="M0,0L-5,-2.6L-5,2.6Z" transform={`translate(${f1(a.ex)} ${f1(a.ey)}) rotate(${a.ang.toFixed(0)})`} />
              </g>
            ))}
          </g>
          {/* 上季的战斗 */}
          <g pointer-events="none">
            {battles.map((b, i) => {
              const c = county(st, b.county);
              const [x, y] = P(c.lon, c.lat);
              return <g key={i} class="m-lod-mid" style={lbl(x + 7, y - 2)}><circle r="4.4" fill={b.d > 0 ? '#A8322A' : '#2E4A62'} stroke="#1E1A16" stroke-width=".6" /><g transform="translate(-3.2 -3.2) scale(.27)" stroke="#F4ECDA" stroke-width="2.6" fill="none"><path d="M4 4l12 12M20 4L8 16M14 18l4-4M10 18l-4-4" /></g></g>;
            })}
          </g>
          {/* 方面军目标 */}
          <g pointer-events="none">
            {(st.facs[me]?.fronts ?? []).filter((x) => x.target).map((x) => {
              const c = county(st, x.target!);
              const [fx, fy] = P(c.lon, c.lat);
              return <g key={'fr' + x.id} class="m-front" style={lbl(fx - 6, fy - 6)}><path d="M0,6V-9" stroke="#1E1A16" stroke-width="1" /><path d="M0,-9h10l-2.6,2.8L10,-3.4H0Z" fill="#A8322A" stroke="#1E1A16" stroke-width=".6" /><text x="12" y="-4.6" class="m-front-n">{x.name}</text></g>;
            })}
          </g>
          {/* 军团棋子 */}
          <g>
            {stacks.map((s) => {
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
          </g>
          {/* 可去的郡 */}
          <g pointer-events="none">
            {[...p.targets.entries()].map(([id, t]) => {
              const c = county(st, id);
              const [x, y] = P(c.lon, c.lat);
              return <g key={'t' + id} style={lbl(x, y + 14)}><circle r="5.2" fill={t === 'attack' ? '#A8322A' : '#2F6B3A'} stroke="#F4ECDA" stroke-width=".8" /><g transform="translate(-3.6 -3.6) scale(.3)" fill="none" stroke="#F4ECDA" stroke-width="2.6" stroke-linecap="round">{t === 'attack' ? <path d="M4 4l12 12M20 4L8 16" /> : <path d="M4 12h15M14 6l6 6-6 6" />}</g></g>;
            })}
          </g>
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
