// 兵马、攻城、浮字（单独一层，走动时每帧挪位置），以及画在地上的进军箭头、远行路线、使团。
import type { RefObject } from 'preact';
import { Fragment } from 'preact';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { isFar } from '../../data/tribes';
import { turning } from '../../engine/clock';
import { armyVisible, visibleSet } from '../../engine/fog';
import { tripAt } from '../../engine/foreign';
import { roadTo } from '../../engine/roads';
import type { Army, GameState } from '../../engine/types';
import { atWar, char, county, size, surnameOf } from '../../engine/util';
import { EN } from '../../i18n/lang';
import { initial } from '../../i18n/tr';
import { LIVE, type Pop } from '../clock';
import { addStep, wake } from '../frame';
import { f1, type Geo, mix, P } from '../geo';
import { facColor, lbl, Seg, type Sel } from './parts';
import { atGate, onRoad } from '../../engine/field';

/** 地图军旗上的兵数，写得短：800、1500、1万2、9万8、12万 */
function menShort(ying: number): string {
  const m = Math.round(ying * 1000);
  if (EN) return m < 10000 ? String(Math.max(100, Math.round(m / 100) * 100)) : `${Math.round(m / 1000)}k`;
  if (m < 10000) return String(Math.max(100, Math.round(m / 100) * 100));
  const w = Math.floor(m / 10000), k = Math.round((m % 10000) / 1000);
  return w >= 10 || k === 0 ? `${Math.round(m / 10000)}万` : k === 10 ? `${w + 1}万` : `${w}万${k}`;
}
const at = (st: GameState, id: string) => { const c = county(st, id); return P(c.lon, c.lat); };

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

interface Stack { key: string; fac: string; armies: Army[]; idx: number; x0: number; x1: number; ch: string; lab: string }
/** 同郡同势力合成一个棋子；路上的按同一天、同一段路合。战争迷雾：别家的兵只有在视野里才画出来 */
function stack(st: GameState): Stack[] {
  const me = st.player, vis = visibleSet(st, me), m = new Map<string, Army[]>();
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
    const [x] = at(st, loc), x2 = to ? at(st, to)[0] : x;
    arr.sort((a, b) => size(b) - size(a));
    const sum = (f: (a: Army) => number) => arr.reduce((s, a) => s + f(a), 0);
    const inf = sum((a) => a.inf), cav = sum((a) => a.cav), arc = sum((a) => a.arc);
    const name = char(st, arr[0].gen)?.name;
    const ch = name ? (EN ? initial(name) : surnameOf(name).slice(0, 1)) : initial(cav >= inf && cav >= arc ? '骑' : arc > inf ? '弓' : '步');
    out.push({ key: arr[0].id, fac, armies: arr, idx, x0: Math.min(x, x2) - 20, x1: Math.max(x, x2) + 28, ch, lab: menShort(sum(size)) });
  }
  return out.sort((a, b) => (a.fac === me ? 1 : 0) - (b.fac === me ? 1 : 0));
}

/** 每帧把兵马放到该在的地方：在城里就立在城上，在路上就按走了几成放在路中间；换位置时滑过去，不跳 */
function useMarch(root: RefObject<SVGSVGElement | null>, st: GameState) {
  const cur = useRef(st);
  cur.current = st;
  const els = useRef<(SVGGElement & { _p?: string })[]>([]);
  const shown = useRef(new Map<string, { x: number; y: number }>());
  useEffect(() => addStep((now, dt) => {
    const s = LIVE.st ?? cur.current, k = 1 - Math.exp(-dt * 9);
    let more = LIVE.run;
    const by = new Map(s.armies.map((x) => [x.id, x]));
    for (const el of els.current) {
      const id = el.dataset.aid!, a = by.get(id);
      if (!a) continue;
      const [tx, ty, step] = unitAt(s, a, Number(el.dataset.i), LIVE.run ? LIVE.f : 0);
      let d = shown.current.get(id);
      if (!d || Math.hypot(d.x - tx, d.y - ty) > 120) shown.current.set(id, (d = { x: tx, y: ty }));
      else if (Math.abs(d.x - tx) + Math.abs(d.y - ty) < 0.04) { d.x = tx; d.y = ty; }
      else { d.x += (tx - d.x) * k; d.y += (ty - d.y) * k; more = true; }
      const t = `translate(${d.x.toFixed(2)}px,${(d.y - (step && LIVE.run ? Math.abs(Math.sin(now / 130)) * 0.7 : 0)).toFixed(2)}px) scale(var(--ls,1))`;
      if (el._p !== t) { el.style.transform = t; el._p = t; }
    }
    return more;
  }), []);
  useEffect(() => { els.current = [...(root.current?.querySelectorAll<SVGGElement>('g[data-aid]') ?? [])]; wake(); });
}

const CROSS = 'M4 4l12 12M20 4L8 16';
export function Units({ st, sel, pops, svg }: { st: GameState; sel: Sel; pops: Pop[]; svg: RefObject<SVGSVGElement | null> }) {
  const me = st.player;
  const stacks = useMemo(() => stack(st), [st]);
  // 正在攻城的地方：城上架起交叉的刀
  const gates = useMemo(() => { const vis = visibleSet(st, me); return [...new Set(st.armies.filter((a) => atGate(a) && (a.fac === me || vis.has(a.loc) || vis.has(a.leg!.to))).map((a) => a.leg!.to))]; }, [st]);
  useMarch(svg, st);
  return <>
    {gates.map((id) => {
      const [x, y] = at(st, id);
      return <Seg key={'gt' + id} x0={x - 14} x1={x + 14}><g style={lbl(x, y - 9)}><g class={'m-clash' + (county(st, id).owner === me ? ' mine' : '')}><circle r="4.4" /><g transform="translate(-3.2 -3.2) scale(.27)" stroke="#F4ECDA" stroke-width="2.6" fill="none"><path d={CROSS + 'M14 18l4-4M10 18l-4-4'} /></g></g></g></Seg>;
    })}
    {stacks.map((s) => {
      const on = sel?.kind === 'army' && s.armies.some((a) => a.id === sel.id), mine = s.fac === me;
      return (
        <Seg key={s.key} x0={s.x0} x1={s.x1}><g data-aid={s.key} data-i={s.idx} data-gen={s.armies.map((a) => a.gen).join(' ')} class={'m-unit' + (mine ? ' mine' : '') + (on ? ' sel' : '') + (!mine && atWar(st, me, s.fac) ? ' foe' : '')}>
          <ellipse cx="-4.6" cy="6.4" rx="4.2" ry="1.1" fill="#1E1A16" opacity=".18" />
          <path d="M-4.6,6.4V-9.6" stroke="#1E1A16" stroke-width=".85" stroke-linecap="round" />
          <circle cx="-4.6" cy="-10.2" r=".75" fill="#1E1A16" />
          <path class="flag" d="M-4.2,-9.4H6.4L4.4,-5.6L6.4,-1.8H-4.2Z" fill={mix(facColor(st, s.fac), '#1E1A16', 0.12)} />
          <text x="1" y="-3.1" class="m-unit-c" text-anchor="middle">{s.ch}</text>
          <rect x="-3.8" y="0" width={[...s.lab].reduce((w, ch) => w + (ch > '~' ? 6.2 : 3.7), 3)} height="6.8" rx=".8" class="tag" />
          <text x={-2.3} y="5.4" class="m-unit-n">{s.lab}</text>
        </g></Seg>
      );
    })}
    {pops.map((o) => { const [x, y] = at(st, o.at); return <Seg key={'pop' + o.id} x0={x - 40} x1={x + 40}><g style={lbl(x, y - 16)}><text class={'m-pop' + (o.bad ? ' bad' : '') + (o.tone ? ' ' + o.tone : '')} style={o.wait ? { animationDelay: `${o.wait}ms` } : undefined} text-anchor="middle">{o.text}</text></g></Seg>; })}
  </>;
}

/** 进军箭头：本方的，和冲着本方来的 */
export function Arrows({ st }: { st: GameState }) {
  const me = st.player;
  const list = st.armies.filter((a) => a.order.k !== 'hold' && !atGate(a) && (a.fac === me || ('to' in a.order && county(st, a.order.to).owner === me)));
  return <>{list.map((a) => {
    const [x1, y1] = at(st, a.loc), [x2, y2] = at(st, (a.order as { to: string }).to);
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, atk = a.order.k === 'attack';
    const sx = x1 + (dx / L) * 5, sy = y1 + (dy / L) * 5, ex = x2 - (dx / L) * 6, ey = y2 - (dy / L) * 6;
    const mx = (sx + ex) / 2 - dy * 0.15, my = (sy + ey) / 2 + dx * 0.15;
    return (
      <Seg key={a.id} x0={Math.min(x1, x2) - 20} x1={Math.max(x1, x2) + 20} class={'m-arrow' + (atk ? ' atk' : '') + (a.fac === me ? ' mine' : ' foe')}>
        <path d={`M${f1(sx)},${f1(sy)}Q${f1(mx)},${f1(my)} ${f1(ex)},${f1(ey)}`} fill="none" stroke-width={atk ? 2.4 : 1.6} stroke-dasharray={atk ? undefined : '3 2'} />
        <path d="M0,0L-5,-2.6L-5,2.6Z" transform={`translate(${f1(ex)} ${f1(ey)}) rotate(${(Math.atan2(ey - my, ex - mx) * 180 / Math.PI).toFixed(0)})`} />
      </Seg>
    );
  })}</>;
}

/** 远行：选中军团的路线，和各军的去处 */
export function Routes({ st, path }: { st: GameState; path: string[] | null }) {
  const ends = new Set(st.armies.filter((a) => a.fac === st.player && a.dest).map((a) => a.dest!));
  if (path) ends.add(path[path.length - 1]);
  return <>
    {path?.slice(1).map((id, i) => {
      const a = at(st, path[i]), b = at(st, id);
      return <Seg key={'leg' + i} x0={Math.min(a[0], b[0]) - 4} x1={Math.max(a[0], b[0]) + 4}><path class="m-route" d={`M${f1(a[0])},${f1(a[1])}L${f1(b[0])},${f1(b[1])}`} /></Seg>;
    })}
    {[...ends].map((id) => { const [x, y] = at(st, id); return <Seg key={'far' + id} x0={x - 20} x1={x + 24}><g style={lbl(x - 6, y - 6)}><path d="M0,6V-9" stroke="#1E1A16" stroke-width="1" /><path d="M0,-9h10l-2.6,2.8L10,-3.4H0Z" fill="#A8322A" stroke="#1E1A16" stroke-width=".6" /></g></Seg>; })}
  </>;
}

/** 出使：走过的路和使团此刻的所在；看着某个外国时，先画出要走的路 */
export function Envoys({ st, G, fac }: { st: GameState; G: Geo; fac?: string }) {
  const me = st.player;
  const roads = useMemo(() => {
    const spot = (id: string) => G.sites[G.index.get(id)!];
    const legs = (path: string[]) => path.slice(1).map((id, i) => { const a = spot(path[i]), b = spot(id); return { x0: Math.min(a.x, b.x) - 3, x1: Math.max(a.x, b.x) + 3, d: `M${f1(a.x)},${f1(a.y)}L${f1(b.x)},${f1(b.y)}` }; });
    const out: { key: string; plan?: boolean; legs: ReturnType<typeof legs>; at?: { x: number; y: number } }[] = (st.facs[me]?.trips ?? []).map((x) => ({ key: x.to, legs: legs(x.path), at: spot(tripAt(st, x).id) }));
    if (fac && isFar(fac) && st.facs[fac]?.alive && !out.some((o) => o.key === fac)) { const r = roadTo(st, me, st.facs[me].capital, st.facs[fac].capital); if (r) out.push({ key: fac, plan: true, legs: legs(r.path) }); }
    return out;
  }, [st, fac]);
  return <>{roads.map((r) => (
    <Fragment key={r.key}>
      {r.legs.map((d, i) => <Seg key={i} x0={d.x0} x1={d.x1}><path class={'m-envoy' + (r.plan ? ' plan' : '')} d={d.d} /></Seg>)}
      {r.at && <Seg x0={r.at.x - 12} x1={r.at.x + 12}><g style={lbl(r.at.x, r.at.y)}><ellipse cy="5.6" rx="3" ry=".9" fill="#1E1A16" opacity=".2" /><path d="M0,5.6V-10" stroke="#5A3A22" stroke-width="1" stroke-linecap="round" /><path d="M0,-10q4.4,.6 4.8,3.6q-2.6,-1.4 -4.8,-1.2M0,-7q3.8,.8 4,3.4q-2.2,-1.2 -4,-1M0,-4q3.2,.7 3.4,3q-2,-1 -3.4,-.9" fill="#A8322A" stroke="#1E1A16" stroke-width=".35" /></g></Seg>}
    </Fragment>
  ))}</>;
}

/** 可去、可攻之处的小圆标 */
export function Badges({ st, targets }: { st: GameState; targets: Map<string, 'move' | 'attack'> }) {
  return <>{[...targets].map(([id, t]) => {
    const [x, y] = at(st, id);
    return <Seg key={'t' + id} x0={x - 14} x1={x + 14}><g style={lbl(x, y + 14)}><circle r="5.2" fill={t === 'attack' ? '#A8322A' : '#2F6B3A'} stroke="#F4ECDA" stroke-width=".8" /><g transform="translate(-3.6 -3.6) scale(.3)" fill="none" stroke="#F4ECDA" stroke-width="2.6" stroke-linecap="round"><path d={t === 'attack' ? CROSS : 'M4 12h15M14 6l6 6-6 6'} /></g></g></Seg>;
  })}</>;
}
