// 城池画面：右侧栏里一幅，点“入城”铺满一屏。底下是画布（贴图加动画），上面盖一层透明的 svg 管点选、圈注、标记。
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { IMPS, TERRAIN } from '../../engine/content';
import { impMax } from '../../engine/econ';
import { headway } from '../../engine/tend';
import { TIERS, tierOf } from '../../engine/tier';
import type { County, GameState } from '../../engine/types';
import { addStep, wake } from '../frame';
import { I, IconPath } from '../icons';
import { BIG, POS, WORLD, smooth, styleOf, type Pt } from './layout';
import { centerOf, draw, forget, populate, type Cam, type Life } from './life';
import { canvas, filesOf, load, lookOf, paint, type Look, type Plate } from './paint';

/** 角上的小圆：在修（转圈的进度）、能修（加号）、最值得修（金色“宜”） */
export interface Mark { k: 'busy' | 'can' | 'best'; p?: number }
export const monthOf = (st: GameState) => ((st.turn - 1) % 4) * 3 + Math.min(2, Math.floor((st.day ?? 45) / 30));

const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/** 一块地的轮廓：圆角的菱形；城是歪一点的方块 */
const DIAMOND = Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * Math.PI * 2, f = (v: number) => Math.sign(v) * Math.abs(v) ** 1.36; return `${(f(Math.cos(a)) * 0.485).toFixed(3)},${(f(Math.sin(a)) * 0.285).toFixed(3)}`; }).join(' ');
const WALL = (() => {
  const q = ([[0.03, 0.6], [0.2, 0.36], [0.38, 0.185], [0.68, 0.25], [0.965, 0.345], [0.9, 0.62], [0.73, 0.93], [0.6, 0.945], [0.3, 0.79], [0.04, 0.665], [0.03, 0.6], [0.2, 0.36]] as Pt[]).map(([u, v]) => [(u - 0.5) * 1.038 * BIG, (v - 0.527) * 0.692 * BIG] as Pt);
  return smooth(q).slice(6, 66).map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`).join(' ');
})();

/** 画布最多开多少像素、底图一块地最多画多宽：照屏幕真正的像素开，画面才清楚；手机内存紧，少给一点 */
const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const ROOM = touch ? { view: 3.3e6, plate: 1000 } : { view: 6.5e6, plate: 1240 };

/** 钟点：同一座城从侧栏点进全屏，天色接着走 */
let dawn = 0, dawnOf = '';

/** 点东边的地，卡片出在左边；点西边的，出在右边。总不压着那块地 */
const cardLeft = (i: number) => POS[i][0] > 0.2;
/** 全屏时画面往下让一点，好让题头不压着北边的地 */
const HOME_Y = -0.08;

interface P { st: GameState; c: County; sel: number | null; worked: number[]; marks: Record<number, Mark>; onSel: (i: number) => void; big?: boolean; pause?: boolean }
export function CityScene({ st, c, sel, worked, marks, onSel, big, pause }: P) {
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), svg = useRef<SVGSVGElement>(null);
  const month = monthOf(st), look = useMemo(() => lookOf(c, month, styleOf(c), tierOf(c), headway(st, c)), [st, c, month]);
  const siege = !!(c.siege && c.siege.p > 0), key = JSON.stringify(look), mood = `${key}|${worked.join()}|${siege}|${st.turn}`;
  const R = useRef<{ cam: Cam; to: Cam | null; w: number; h: number; k: number; plate?: Plate; old?: Plate; since: number; look: Look; life?: Life; drawn: number; scratch: ReturnType<typeof canvas>; burst?: { x: number; y: number; t: number }; tag: string; color: string; foe?: string; pause: boolean; stale: boolean; fit: number; soft: number; lag: number; frames: number; resize?: () => void; job?: { run: Generator<void, Plate>; done: (p: Plate) => void } }>(null!);
  R.current ??= { cam: { x: 0, y: 0, z: 100 }, to: null, w: 0, h: 0, k: 1, since: 0, look, drawn: 0, scratch: canvas(8, 8), tag: '', color: '#888', pause: false, stale: true, fit: 100, soft: 1, lag: 0.016, frames: 0 };
  const S = R.current;
  S.color = st.facs[c.owner]?.color ?? '#8A7F68'; S.foe = c.siege ? st.facs[c.siege.by]?.color : undefined; S.pause = !!pause;
  if (dawnOf !== c.id) { dawnOf = c.id; dawn = performance.now() - 5000; }
  const now = () => (performance.now() - dawn) / 1000;
  const frame = () => { const e = svg.current, m = S.cam; if (e && S.w) e.setAttribute('viewBox', `${m.x - S.w / 2 / m.z} ${m.y - S.h / 2 / m.z} ${S.w / m.z} ${S.h / m.z}`); };
  const clampCam = (m: Cam): Cam => { const z = Math.max(S.fit, Math.min(S.fit * 2.4, m.z)), mx = Math.max(0, WORLD.w / 2 - S.w / 2 / z), my = Math.max(0, WORLD.h / 2 - S.h / 2 / z); return { z, x: Math.max(-mx, Math.min(mx, m.x)), y: Math.max(-my, Math.min(my, m.y)) }; };

  // 量尺寸：舞台整个缩放过，画布按真正的像素开
  useLayoutEffect(() => {
    const measure = () => {
      const e = box.current, q = cv.current;
      if (!e || !q) return;
      const w = e.clientWidth, h = e.clientHeight, r = e.getBoundingClientRect();
      if (!w || !h) return;
      let k = (r.width / w) * Math.min(3, window.devicePixelRatio || 1);
      k = Math.min(k, Math.sqrt((big ? ROOM.view : 9e5) / (w * h))) * (big ? S.soft : 1);
      if (w === S.w && h === S.h && Math.abs(k - S.k) < 0.01) return;
      const same = w === S.w && h === S.h;
      S.w = w; S.h = h; S.k = k; S.fit = big ? Math.max(w / WORLD.w, h / WORLD.h) : Math.max(w / 3.12, h / 1.62);
      if (!same) S.cam = clampCam({ x: 0, y: big ? HOME_Y : 0.01, z: S.fit });
      q.width = Math.round(w * k); q.height = Math.round(h * k); S.scratch = canvas((w * k) / 2, (h * k) / 2); S.stale = true;
      frame(); wake();
    };
    measure(); S.resize = measure;
    const o = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (o && box.current) o.observe(box.current);
    window.addEventListener('resize', measure);
    return () => { o?.disconnect(); window.removeEventListener('resize', measure); };
  }, []);

  // 样子变了（换月、升级、工期往前走）就重画底图，和旧的交叠着换过去
  useEffect(() => {
    let live = true;
    const old = S.look, same = old.id === look.id;
    const grew = same && (look.land.findIndex((t, i) => i > 0 && (t.lvl > old.land[i].lvl || (t.imp !== old.land[i].imp && t.lvl > 0))));
    const b = same ? (Object.keys(look.blds) as (keyof typeof look.blds)[]).find((x) => (look.blds[x] ?? 0) > (old.blds[x] ?? 0)) : undefined;
    const go = () => {
      if (!live) return;
      const s = Math.min(ROOM.plate, Math.max(120, S.fit * S.k * (big ? 1.42 : 1))); // 按点进去推近时的大小画，推近了也不糊
      S.job = { run: paint(look, s), done: (next) => {
      S.old = same && S.plate ? S.plate : undefined; S.plate = next; S.since = performance.now(); S.look = look; S.stale = true;
      S.life = populate(look, worked, { siege, turn: st.turn }); S.tag = mood;
        if (typeof grew === 'number' && grew > 0) S.burst = { x: POS[grew][0], y: POS[grew][1], t: now() };
        else if (b) { const [x, y] = centerOf({ tile: 0, bld: b, p: 0 }); S.burst = { x, y, t: now() }; }
        cv.current?.classList.add('on');
      } };
      wake();
    };
    // 钟走得飞快时不必每个月都重画
    const wait = S.plate && same ? Math.max(0, 1400 - (performance.now() - S.since)) : 0;
    let id = 0;
    load(filesOf(look)).then(() => { if (live) id = window.setTimeout(go, wait); });
    return () => { live = false; clearTimeout(id); S.job = undefined; };
  }, [key]);
  useEffect(() => { if (S.plate && S.tag !== mood) { S.life = populate(S.look, worked, { siege, turn: st.turn }); S.tag = mood; S.stale = true; wake(); } }, [mood]);

  useEffect(() => {
    let acc = 0;
    const off = addStep((t, dt) => {
      if (S.pause) return true;
      // 机器吃力（平均不到二十帧）就把画布收小一档，宁可软一点也不卡
      if (big && !S.job && dt < 0.5) { S.lag += (dt - S.lag) * 0.05; if (++S.frames > 60 && S.lag > 0.05 && S.soft > 0.5) { S.soft *= 0.78; S.frames = 0; S.lag = 0.016; S.resize?.(); } }
      if (S.job) { // 画新底图：一帧只用几毫秒，分几帧画完
        const t0 = performance.now(), J = S.job;
        do { const r = J.run.next(); if (r.done) { S.job = undefined; J.done(r.value); break; } } while (performance.now() - t0 < 7);
      }
      const g = cv.current?.getContext('2d');
      if (!g || !S.plate || !S.life || !S.w) return !still || !!S.job;
      if (S.to) { const a = 1 - Math.exp(-dt * 7), m = S.cam, o = S.to; S.cam = { x: m.x + (o.x - m.x) * a, y: m.y + (o.y - m.y) * a, z: m.z + (o.z - m.z) * a }; if (Math.abs(o.z - S.cam.z) < 0.3 && Math.hypot(o.x - S.cam.x, o.y - S.cam.y) < 0.002) { S.cam = o; S.to = null; } frame(); S.stale = true; }
      acc += dt;
      const mix = Math.min(1, (performance.now() - S.since) / 900);
      if (acc < (S.stale ? 0.012 : 0.031) || (still && !S.stale && mix >= 1)) return true; // 一秒三十帧就够
      acc = 0; S.stale = false;
      if (mix >= 1) S.old = undefined;
      const k = S.k;
      draw({ g, w: S.w * k, h: S.h * k, cam: { x: S.cam.x, y: S.cam.y, z: S.cam.z * k }, t: still ? 12 : now(), color: S.color, foe: S.foe, plate: S.plate, old: S.old, mix, scratch: S.scratch, n: S.to || G.current.pts.size ? 0 : S.drawn++, burst: S.burst }, S.look, S.life);
      return true;
    });
    return () => { off(); forget(); for (const p of [S.plate, S.old]) if (p) p.base.width = p.water.width = 0; S.plate = S.old = undefined; }; // 手机上画布内存有上限，关了就还回去
  }, []);

  // 全屏时：点中哪块就推近哪块；手指拖着看、两指或滚轮放大
  useEffect(() => {
    if (!big || !S.w) return;
    const z = sel === null ? S.fit : S.fit * (sel ? 1.42 : 1.22), [x, y] = sel === null ? [0, HOME_Y] : POS[sel];
    S.to = clampCam({ z, x: sel === null ? 0 : x + (cardLeft(sel) ? -153 : 153) / z, y });
    if (still) { S.cam = S.to; S.to = null; frame(); S.stale = true; }
    wake();
  }, [sel, big]);
  const G = useRef({ pts: new Map<number, [number, number]>(), moved: 0, d: 0 });
  const local = (e: { clientX: number; clientY: number }): [number, number] => { const r = box.current!.getBoundingClientRect(), f = S.w / r.width; return [(e.clientX - r.left) * f, (e.clientY - r.top) * f]; };
  const zoomAt = (px: number, py: number, z1: number) => { const m = S.cam, wx = m.x + (px - S.w / 2) / m.z, wy = m.y + (py - S.h / 2) / m.z, z = Math.max(S.fit, Math.min(S.fit * 2.4, z1)); S.to = null; S.cam = clampCam({ z, x: wx - (px - S.w / 2) / z, y: wy - (py - S.h / 2) / z }); frame(); S.stale = true; wake(); };
  const drag = big ? {
    onPointerDown: (e: PointerEvent) => { G.current.pts.set(e.pointerId, local(e)); if (G.current.pts.size === 1) G.current.moved = 0; },
    onPointerMove: (e: PointerEvent) => {
      const g = G.current, a = g.pts.get(e.pointerId);
      if (!a) return;
      const b = local(e);
      if (g.pts.size === 2) { const o = [...g.pts.entries()].find(([id]) => id !== e.pointerId)![1], d0 = Math.hypot(a[0] - o[0], a[1] - o[1]), d1 = Math.hypot(b[0] - o[0], b[1] - o[1]); if (d0 > 4) zoomAt((b[0] + o[0]) / 2, (b[1] + o[1]) / 2, (S.cam.z * d1) / d0); g.moved = 99; }
      else { g.moved += Math.hypot(b[0] - a[0], b[1] - a[1]); if (g.moved > 5) { S.to = null; S.cam = clampCam({ ...S.cam, x: S.cam.x - (b[0] - a[0]) / S.cam.z, y: S.cam.y - (b[1] - a[1]) / S.cam.z }); frame(); S.stale = true; wake(); } }
      g.pts.set(e.pointerId, b);
    },
    onPointerUp: (e: PointerEvent) => { G.current.pts.delete(e.pointerId); },
    onPointerCancel: (e: PointerEvent) => { G.current.pts.delete(e.pointerId); },
    onPointerLeave: (e: PointerEvent) => { G.current.pts.delete(e.pointerId); },
    onWheel: (e: WheelEvent) => { e.preventDefault(); const [x, y] = local(e); zoomAt(x, y, S.cam.z * Math.exp(-e.deltaY * 0.0016)); },
  } : {};
  const tap = (i: number) => { if (!big || G.current.moved <= 5) onSel(i); };

  const u = big ? 1 / 190 : 1 / 100; // 标记不随地块大小变：换算成“地块宽”的单位
  return (
    <div class={'cs' + (big ? ' big' : '')} ref={box} {...drag}>
      <canvas ref={cv} />
      <svg class="farm" ref={svg} preserveAspectRatio="none" role="group" aria-label="城郊图">
        {[3, 2, 4, 1, 5, 6, 0].map((i) => {
          const t = c.tiles[i], [x, y] = POS[i], mk = marks[i], max = t.imp ? impMax(c, i, t.imp) : 0, ty = i > 4 ? 0.145 : 0.19;
          return (
            <g key={i} data-tile={i} class={'fm-t' + (sel === i ? ' sel' : '') + (i && !worked.includes(i) ? ' off' : '')} transform={`translate(${x} ${y})`} onClick={() => tap(i)}>
              <polygon class="fm-hit" points={i ? DIAMOND : WALL} />
              {big && i > 0 && <text class="fm-nm" transform={`translate(0 ${ty}) scale(${u})`} text-anchor="middle">{t.imp && t.lvl > 0 ? IMPS[t.imp].name : TERRAIN[t.t].name}</text>}
              {i > 0 && t.imp && t.lvl > 0 && <g transform={`translate(0 ${big ? ty + 0.033 : 0.21}) scale(${u})`}>{Array.from({ length: max }, (_, k) => <rect key={k} x={(k - (max - 1) / 2) * 8 - 2.4} y="-2.4" width="4.8" height="4.8" transform={`rotate(45 ${(k - (max - 1) / 2) * 8} 0)`} fill={k < t.lvl ? '#A8322A' : '#F4ECDA'} stroke="#2A231B" stroke-width=".8" />)}</g>}
              {mk && <g class={'fm-mk ' + mk.k} transform={`translate(${i ? 0 : 0.02} ${i ? -0.19 : -0.36}) scale(${u * (mk.k === 'can' ? 1.15 : 1.25)})`}>
                <circle r={mk.k === 'can' ? 5.6 : 7.6} />
                {mk.k === 'busy' ? <><circle class="arc" r="6" pathLength={100} stroke-dasharray={`${Math.round((mk.p ?? 0) * 100)} 100`} transform="rotate(-90)" /><g class="gl" transform="translate(-4.4 -4.4) scale(.37)"><IconPath n="prod" /></g></> : mk.k === 'best' ? <text y="3.7" text-anchor="middle">宜</text> : <path d="M-2.8,0H2.8M0,-2.8V2.8" />}
              </g>}
            </g>
          );
        })}
        {sel !== null && <polygon class="fm-ring" points={sel ? DIAMOND : WALL} transform={`translate(${POS[sel][0]} ${POS[sel][1]})`} />}
      </svg>
    </div>
  );
}

/** 铺满一屏的城：顶栏留着，日子照走；点中一块地，右边出卡片 */
export function CityStage({ children, head, onClose, ...p }: P & { head: ComponentChildren; children?: ComponentChildren; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); if (p.sel !== null) p.onSel(-1); else onClose(); } };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  });
  return createPortal(
    <div class="cstage" role="dialog" aria-label={p.c.name}>
      <CityScene {...p} big />
      <div class="cstage-h"><b>{p.c.seat || p.c.name}</b><small>{TIERS[tierOf(p.c)].name}</small>{head}</div>
      <button class="x" onClick={onClose} aria-label="出城"><I n="close" s={18} /></button>
      {p.sel !== null && <div class={'cstage-c' + (cardLeft(p.sel) ? ' l' : '')}>{children}</div>}
    </div>,
    document.querySelector('.stage') ?? document.body,
  );
}

/** 地块里最显眼的名字 */
export const landName = (c: County, i: number) => TERRAIN[c.tiles[i].t].name;
