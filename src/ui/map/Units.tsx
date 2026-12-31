// 兵马、攻城的刀、浮起的字：立在地图上面，一件一张小画。
// 走动时只挪位置，交给合成器去搬，不重画；底下的山河、箭头也不必陪着动。
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { EN } from '../../i18n/lang';
import { initial } from '../../i18n/tr';
import { armyById } from '../../engine/core/armies';
import type { Army, GameState } from '../../engine/core/types';
import { atWar, char, county, size, surnameOf } from '../../engine/core/util';
import { atGate, onRoad } from '../../engine/world/field';
import { armyVisible, visibleSet } from '../../engine/world/fog';
import { turning } from '../../engine/war/road';
import { addStep, wake } from '../kit/frame';
import type { Pop } from '../state/clock';
import { LIVE } from '../state/live';
import type { Camera } from './camera';
import { mix } from './geo';
import { at, CROSS, facColor, type Sel } from './parts';

/** 地图军旗上的兵数，写得短：800、1500、1万2、9万8、12万 */
function menShort(ying: number): string {
  const m = Math.round(ying * 1000);
  if (EN) return m < 10000 ? String(Math.max(100, Math.round(m / 100) * 100)) : `${Math.round(m / 1000)}k`;
  if (m < 10000) return String(Math.max(100, Math.round(m / 100) * 100));
  const w = Math.floor(m / 10000), k = Math.round((m % 10000) / 1000);
  return w >= 10 || k === 0 ? `${Math.round(m / 10000)}万` : k === 10 ? `${w + 1}万` : `${w}万${k}`;
}

/** 棋子的旗杆比城心偏右上一点 */
const FX = 3, FY = -4;
/** 一支军团此刻画在哪里（世界坐标）；第三项：是不是正在走 */
function unitAt(st: GameState, a: Army, idx: number, f: number): [number, number, boolean] {
  const [x1, y1] = at(st, a.loc);
  const ox = FX + (idx % 2 ? 11 : 0), oy = FY - Math.floor(idx / 2) * 12;
  const L = a.leg;
  if (!L || L.from !== a.loc || (L.p <= 0 && a.order.k === 'hold')) return [x1 + ox, y1 + oy, false];
  const [x2, y2] = at(st, L.to);
  const back = turning(a), gate = !back && L.p >= L.need;
  let t = Math.max(0, Math.min(1, (L.p + (gate ? 0 : back ? -f : f)) / L.need));
  const D = Math.hypot(x2 - x1, y2 - y1) || 1;
  if (a.order.k === 'attack' || back) t *= Math.max(0.5, 1 - 11 / D); // 停在城外，不压着城
  // 和进军箭头同一条弧线
  const mx = (x1 + x2) / 2 - (y2 - y1) * 0.15, my = (y1 + y2) / 2 + (x2 - x1) * 0.15, q = 1 - t;
  return [q * q * x1 + 2 * q * t * mx + t * t * x2 + ox, q * q * y1 + 2 * q * t * my + t * t * y2 + oy, !gate];
}

interface Stack { key: string; fac: string; armies: Army[]; idx: number; ch: string; lab: string }
/** 同郡同势力合成一个棋子；路上的按同一天、同一段路合。战争迷雾：别家的兵只有在视野里才画出来 */
function stack(st: GameState, vis: Set<string>): Stack[] {
  const me = st.player, m = new Map<string, Army[]>();
  for (const a of st.armies) {
    if (!armyVisible(st, me, a, vis)) continue;
    const k = a.loc + '|' + a.fac + (onRoad(a) ? `|${a.leg!.to}|${a.leg!.t0}` : ''), L = m.get(k);
    if (L) L.push(a); else m.set(k, [a]);
  }
  const out: Stack[] = [], perLoc = new Map<string, number>();
  for (const [k, arr] of m) {
    const [loc, fac, to, t0] = k.split('|');
    const spot = to ? `|${to}|${t0}<${loc}` : loc; // 挤在一处的错开放
    const idx = perLoc.get(spot) ?? 0;
    perLoc.set(spot, idx + 1);
    arr.sort((a, b) => size(b) - size(a));
    const sum = (f: (a: Army) => number) => arr.reduce((s, a) => s + f(a), 0);
    const inf = sum((a) => a.inf), cav = sum((a) => a.cav), arc = sum((a) => a.arc);
    const name = char(st, arr[0].gen)?.name;
    const ch = name ? (EN ? initial(name) : surnameOf(name).slice(0, 1)) : initial(cav >= inf && cav >= arc ? '骑' : arc > inf ? '弓' : '步');
    out.push({ key: arr[0].id, fac, armies: arr, idx, ch, lab: menShort(sum(size)) });
  }
  return out.sort((a, b) => (a.fac === me ? 1 : 0) - (b.fac === me ? 1 : 0));
}

/** 一件东西的画框：左、上、宽、高，以图上的单位计；换成像素要乘 --us（镜头每次重画时定） */
type Frame = [x: number, y: number, w: number, h: number];
const px = (n: number) => `calc(${n.toFixed(1)}px*var(--us))`;
const Pic = ({ f, children }: { f: Frame; children: ComponentChildren }) => <svg viewBox={f.map((n) => n.toFixed(1)).join(' ')}>{children}</svg>;
const frame = ([x, y, w, h]: Frame) => ({ marginLeft: px(x), marginTop: px(y), width: px(w), height: px(h) });

type Pinned = HTMLElement & { _t?: string | null };
/** 摆到图上某处；出了画面就收起来 */
function put(cam: Camera, el: Pinned, x: number, y: number) {
  const p = cam.spot(x, y), t = p && `translate3d(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px,0)`;
  if (el._t === t) return;
  if (t) el.style.transform = t;
  if (!t !== !el._t || el._t === undefined) el.style.display = t ? '' : 'none';
  el._t = t;
}

/** 每帧把兵马放到该在的地方：在城里就立在城上，在路上就按走了几成放在路中间；换位置时滑过去，不跳 */
function useMarch(cam: Camera, st: GameState) {
  const R = useRef({ st, flags: [] as { el: Pinned; id: string; i: number }[], pins: [] as Pinned[], shown: new Map<string, { x: number; y: number }>() }).current;
  R.st = st;
  /** 摆一遍；dt 是离上一帧多久（0：原地重摆）。返回还有没有在动的 */
  const draw = (now: number, dt: number): boolean => {
    const s = LIVE.st ?? R.st, run = LIVE.run, k = 1 - Math.exp(-dt * 9);
    let more = run;
    for (const { el, id, i } of R.flags) {
      const a = armyById(s, id);
      if (!a) continue;
      const [tx, ty, step] = unitAt(s, a, i, run ? LIVE.f : 0);
      let d = R.shown.get(id);
      if (!d || Math.hypot(d.x - tx, d.y - ty) > 120) R.shown.set(id, (d = { x: tx, y: ty }));
      else if (Math.abs(d.x - tx) + Math.abs(d.y - ty) < 0.04) { d.x = tx; d.y = ty; }
      else { d.x += (tx - d.x) * k; d.y += (ty - d.y) * k; more = true; }
      put(cam, el, d.x, d.y - (step && run ? Math.abs(Math.sin(now / 130)) * 0.7 : 0));
    }
    return more;
  };
  const pins = () => { for (const el of R.pins) put(cam, el, Number(el.dataset.x), Number(el.dataset.y)); };
  useEffect(() => { cam.onBake(() => { pins(); draw(performance.now(), 0); }); const off = addStep(draw); return () => { off(); cam.onBake(null); }; }, []);
  useLayoutEffect(() => {
    const all = [...(cam.units.current?.querySelectorAll<Pinned>('.m-pin') ?? [])];
    R.flags = all.filter((el) => el.dataset.aid).map((el) => ({ el, id: el.dataset.aid!, i: Number(el.dataset.i) }));
    R.pins = all.filter((el) => el.dataset.x);
    const ids = new Set(R.flags.map((f) => f.id));
    for (const id of R.shown.keys()) if (!ids.has(id)) R.shown.delete(id);
    pins();
    draw(performance.now(), 0);
    wake();
  });
}

const CLASH: Frame = [-5.2, -5.2, 10.4, 10.4], POP: Frame = [-44, -10, 88, 14];
export function Units({ st, sel, pops, cam }: { st: GameState; sel: Sel; pops: Pop[]; cam: Camera }) {
  const me = st.player;
  const { stacks, gates } = useMemo(() => {
    const vis = visibleSet(st, me);
    // 正在攻城的地方：城上架起交叉的刀
    const gates = [...new Set(st.armies.filter((a) => atGate(a) && (a.fac === me || vis.has(a.loc) || vis.has(a.leg!.to))).map((a) => a.leg!.to))];
    return { stacks: stack(st, vis), gates };
  }, [st]);
  useMarch(cam, st);
  return <>
    {gates.map((id) => {
      const [x, y] = at(st, id);
      return <div key={'gt' + id} class="m-pin" data-x={x} data-y={y - 9} style={frame(CLASH)}><div class={'m-clash' + (county(st, id).owner === me ? ' mine' : '')}><Pic f={CLASH}><circle r="4.4" /><g transform="translate(-3.2 -3.2) scale(.27)" stroke="#F4ECDA" stroke-width="2.6" fill="none"><path d={CROSS + 'M14 18l4-4M10 18l-4-4'} /></g></Pic></div></div>;
    })}
    {stacks.map((s) => {
      const on = sel?.kind === 'army' && s.armies.some((a) => a.id === sel.id), mine = s.fac === me;
      const tag = [...s.lab].reduce((w, ch) => w + (ch > '~' ? 6.2 : 3.7), 3), f: Frame = [-9.4, -11.6, Math.max(16.6, tag + 6.2), 19.6];
      return (
        <div key={s.key} class={'m-pin m-unit' + (mine ? ' mine' : '') + (on ? ' sel' : '') + (!mine && atWar(st, me, s.fac) ? ' foe' : '')} data-aid={s.key} data-tip="@unit" data-i={s.idx} data-gen={s.armies.map((a) => a.gen).join(' ')} style={frame(f)}>
          <Pic f={f}>
            <ellipse cx="-4.6" cy="6.4" rx="4.2" ry="1.1" fill="#1E1A16" opacity=".18" />
            <path d="M-4.6,6.4V-9.6" stroke="#1E1A16" stroke-width=".85" stroke-linecap="round" />
            <circle cx="-4.6" cy="-10.2" r=".75" fill="#1E1A16" />
            <path class="flag" d="M-4.2,-9.4H6.4L4.4,-5.6L6.4,-1.8H-4.2Z" fill={mix(facColor(st, s.fac), '#1E1A16', 0.12)} />
            <text x="1" y="-3.1" class="m-unit-c" text-anchor="middle">{s.ch}</text>
            <rect x="-3.8" y="0" width={tag} height="6.8" rx=".8" class="tag" />
            <text x={-2.3} y="5.4" class="m-unit-n">{s.lab}</text>
          </Pic>
        </div>
      );
    })}
    {pops.map((o) => {
      const [x, y] = at(st, o.at);
      return <div key={'pop' + o.id} class="m-pin" data-x={x} data-y={y - 16} style={frame(POP)}><div class={'m-pop' + (o.bad ? ' bad' : '') + (o.tone ? ' ' + o.tone : '')} style={o.wait ? { animationDelay: `${o.wait}ms` } : undefined}><Pic f={POP}><text text-anchor="middle">{o.text}</text></Pic></div></div>;
    })}
  </>;
}
