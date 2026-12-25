// 镜头：拖、捏、滚轮、飞到某处，左右循环。
// 画面比看得见的地方多画一圈；手指动的时候只挪动、缩放现成的画面（交给合成器，不重画），
// 停下来、或者现成的画面不够用了，才按新位置重画一次。
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { f1, WORLD_H, WORLD_W } from '../geo';
import { rzOf } from '../realm';

type Pt = [number, number];
type SegEl = SVGGElement & { _s?: { x0: number; x1: number; off: number; vis: boolean } };
interface View { x: number; y: number; z: number }

export const ZMIN = 0.27, ZMAX = 3.6;
/** 四周多画的一圈（像素） */
export const PAD_X = 140, PAD_Y = 90;
const SETTLE = 130; // 停手多久算停下来（毫秒）

const attr = (el: Element, k: string, v: string) => { if (el.getAttribute(k) !== v) el.setAttribute(k, v); };

export function useCamera(o: { home: () => Pt; inset: { l: number; r: number } }) {
  const wrap = useRef<HTMLDivElement>(null);
  /** 两层画：山河在下，兵马在上（每帧都动，和不动的分开） */
  const ground = useRef<SVGSVGElement>(null), units = useRef<SVGSVGElement>(null);
  const R = useRef({
    v: { x: 0, y: 0, z: 1.6 } as View, // 此刻的视野
    baked: { x: 0, y: 0, z: 1.6 } as View, // 画面是按哪个视野画的
    w: 844, h: 350,
    segs: [] as SegEl[], wide: [] as Element[], wideAt: NaN,
    ptrs: new Map<number, Pt>(),
    moved: false, sx: 0, sy: 0, vx: 0, vy: 0, d0: 0, z0: 1, wx: 0, wy: 0,
    fly: 0, frame: 0, settle: 0, o,
  }).current;
  R.o = o;

  const layers = () => [ground.current, units.current].filter((x): x is SVGSVGElement => !!x);

  /** 按此刻的视野重画 */
  const bake = () => {
    const { v } = R;
    clearTimeout(R.settle); R.settle = 0;
    R.baked = { ...v };
    const tf = `translate(${f1(v.x + PAD_X)} ${f1(v.y + PAD_Y)}) scale(${v.z.toFixed(4)})`;
    for (const s of layers()) {
      s.style.transform = '';
      const ls = Math.pow(v.z, -0.7).toFixed(3);
      if (s.style.getPropertyValue('--ls') !== ls) s.style.setProperty('--ls', ls);
      attr(s, 'data-lod', v.z < 0.75 ? 'far' : v.z < 1.5 ? 'mid' : 'near');
      attr(s, 'data-rz', String(rzOf(v.z)));
      if (s.lastElementChild) attr(s.lastElementChild, 'transform', tf);
    }
    place();
  };
  /** 左右循环：天下是一个圈，每一段都放到离画面最近的那一圈，画面外的不画 */
  const place = () => {
    const v = R.baked;
    const L = -(v.x + PAD_X) / v.z, Rr = (R.w + PAD_X - v.x) / v.z, c = (L + Rr) / 2;
    for (const el of R.segs) {
      const d = (el._s ??= { x0: Number(el.dataset.x0), x1: Number(el.dataset.x1), off: 0, vis: true });
      const off = Math.round((c - (d.x0 + d.x1) / 2) / WORLD_W) * WORLD_W;
      const vis = d.x1 + off > L - 4 && d.x0 + off < Rr + 4;
      if (vis && off !== d.off) { el.setAttribute('transform', `translate(${off.toFixed(1)} 0)`); d.off = off; }
      if (vis !== d.vis) { el.style.display = vis ? '' : 'none'; d.vis = vis; }
    }
    if (!(Math.abs(c - R.wideAt) < WORLD_W / 6)) {
      R.wideAt = c;
      for (const el of R.wide) el.setAttribute('x', (c - WORLD_W).toFixed(1));
    }
  };

  /** 视野变了：先挪现成的画面，不够用了才重画 */
  const paint = () => {
    R.frame = 0;
    const { v, baked: b, w, h } = R, k = v.z / b.z;
    const tx = v.x + PAD_X - k * (PAD_X + b.x), ty = v.y + PAD_Y - k * (PAD_Y + b.y);
    const l = tx - PAD_X, t = ty - PAD_Y, r = l + k * (w + 2 * PAD_X), d = t + k * (h + 2 * PAD_Y);
    if (l > 0 || t > 0 || r < w || d < h || k > 2 || k < 0.5) { bake(); return; }
    for (const s of layers()) s.style.transform = `translate(${tx.toFixed(2)}px,${ty.toFixed(2)}px) scale(${k.toFixed(4)})`;
    clearTimeout(R.settle);
    R.settle = window.setTimeout(bake, SETTLE);
  };
  const move = () => { clamp(); if (!R.frame) R.frame = requestAnimationFrame(paint); };

  /** 最远能缩到多小：上下不露白，左右不看见第二个自己 */
  const zmin = () => Math.max(ZMIN, R.h / WORLD_H, R.w / (WORLD_W * 0.72));
  const fit = (z: number) => Math.max(zmin(), Math.min(ZMAX, z));
  const clamp = () => {
    const { v, h } = R;
    v.z = fit(v.z);
    v.y = Math.min(36, Math.max(h - WORLD_H * v.z, v.y)); // 左右没有边，上下到头为止
  };
  const center = (): Pt => [(R.o.inset.l + R.w - R.o.inset.r) / 2, R.h * 0.47];

  const flyTo = (wx: number, wy: number, z: number) => {
    cancelAnimationFrame(R.fly);
    const a = { ...R.v }, [cx, cy] = center(), zt = fit(z);
    // 走近的那一边：从倭国回大秦不必横穿中原
    wx += Math.round(((cx - a.x) / a.z - wx) / WORLD_W) * WORLD_W;
    const b = { x: cx - wx * zt, y: cy - wy * zt, z: zt }, t0 = performance.now();
    const step = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - t0) / 300)), e = 1 - Math.pow(1 - t, 3);
      R.v = { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, z: a.z + (b.z - a.z) * e };
      move();
      if (t < 1) R.fly = requestAnimationFrame(step);
    };
    R.fly = requestAnimationFrame(step);
  };
  const zoomAt = (sx: number, sy: number, by: number) => {
    const { v } = R, z = fit(v.z * by);
    R.v = { x: sx - ((sx - v.x) / v.z) * z, y: sy - ((sy - v.y) / v.z) * z, z };
    move();
  };
  const local = (e: { clientX: number; clientY: number }): Pt => {
    const el = wrap.current!, r = el.getBoundingClientRect(), k = r.width / R.w || 1;
    return [(e.clientX - r.left) / k, (e.clientY - r.top) / k];
  };
  const grab = (id: number) => { try { wrap.current!.setPointerCapture(id); } catch { /* 忽略 */ } };
  const mid = (): [Pt, number] => { const [a, b] = [...R.ptrs.values()]; return [[(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], Math.hypot(a[0] - b[0], a[1] - b[1]) || 1]; };

  const onDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((e.target as Element).closest('.map-ui')) return;
    cancelAnimationFrame(R.fly);
    const pt = local(e), { v } = R;
    R.ptrs.set(e.pointerId, pt);
    if (R.ptrs.size === 1) Object.assign(R, { moved: false, sx: pt[0], sy: pt[1], vx: v.x, vy: v.y });
    else if (R.ptrs.size === 2) {
      const [[mx, my], d] = mid();
      Object.assign(R, { moved: true, d0: d, z0: v.z, wx: (mx - v.x) / v.z, wy: (my - v.y) / v.z });
      for (const id of R.ptrs.keys()) grab(id);
    }
  };
  const onMove = (e: PointerEvent) => {
    if (!R.ptrs.has(e.pointerId)) return;
    const pt = local(e);
    R.ptrs.set(e.pointerId, pt);
    if (R.ptrs.size === 1) {
      const dx = pt[0] - R.sx, dy = pt[1] - R.sy;
      if (!R.moved && Math.hypot(dx, dy) > 6) { R.moved = true; grab(e.pointerId); }
      if (R.moved) { R.v = { x: R.vx + dx, y: R.vy + dy, z: R.v.z }; move(); }
    } else if (R.ptrs.size === 2) {
      const [[mx, my], d] = mid(), z = fit((R.z0 * d) / R.d0);
      R.v = { x: mx - R.wx * z, y: my - R.wy * z, z };
      move();
    }
  };
  const onUp = (e: PointerEvent) => {
    if (!R.ptrs.delete(e.pointerId) || R.ptrs.size !== 1) return;
    const [pt] = [...R.ptrs.values()];
    Object.assign(R, { sx: pt[0], sy: pt[1], vx: R.v.x, vy: R.v.y });
  };

  // 尺寸只在变的时候量
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => { R.w = el.offsetWidth || 844; R.h = el.offsetHeight || 350; };
    measure();
    const [x, y] = R.o.home(), [cx, cy] = center();
    R.v = { x: cx - x * 1.6, y: cy - y * 1.6, z: 1.6 };
    clamp();
    const ro = new ResizeObserver(() => { const { w, h } = R; measure(); if (w !== R.w || h !== R.h) { clamp(); bake(); } });
    ro.observe(el);
    const onWheel = (e: WheelEvent) => { e.preventDefault(); const [px, py] = local(e); zoomAt(px, py, Math.exp(-e.deltaY * 0.0016)); };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => { ro.disconnect(); el.removeEventListener('wheel', onWheel); cancelAnimationFrame(R.fly); cancelAnimationFrame(R.frame); clearTimeout(R.settle); };
  }, []);
  // 每次重画后重新收集（新出现的段要补上位置）
  useLayoutEffect(() => {
    R.segs = layers().flatMap((s) => [...s.querySelectorAll<SegEl>('g[data-x0]')]);
    for (const el of R.segs) if (el._s) { el._s.x0 = Number(el.dataset.x0); el._s.x1 = Number(el.dataset.x1); }
    R.wide = [...(ground.current?.querySelectorAll('rect.wide') ?? [])];
    R.wideAt = NaN;
    if (R.frame || R.settle) place(); else bake(); // 手还没停就先不重画
  });
  useEffect(() => () => { R.ptrs.clear(); }, []);

  return {
    wrap, ground, units, flyTo, zoomAt, onDown, onMove, onUp,
    /** 点一下：拖完抬手不算 */
    tap: (f: (e: Event) => void) => (e: Event) => { e.stopPropagation(); if (!R.moved) f(e); },
    zoomMid: (by: number) => zoomAt(R.w / 2, R.h / 2, by),
    zoom: () => R.v.z,
  };
}
