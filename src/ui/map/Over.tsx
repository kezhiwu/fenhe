// 画在地上的记号：进军箭头、远行路线、出使的路、围城的进度、可去可攻的圆标。
// 和山河分成两层：这些隔几天就变，山河难得一变，画在一起就得陪着重画。
import { Fragment } from 'preact';
import { useMemo } from 'preact/hooks';
import { FAR_SITE } from '../../data/sites';
import { isFar } from '../../data/tribes';
import type { GameState } from '../../engine/core/types';
import { county } from '../../engine/core/util';
import { atGate } from '../../engine/world/field';
import { roadTo } from '../../engine/world/roads';
import { tripAt } from '../../engine/realm/foreign';
import { f1, type Geo } from './geo';
import { at, CROSS, lbl, Seg } from './parts';

/** 围城：城徽外一圈红线，画满即破 */
export function Rings({ st }: { st: GameState }) {
  return <>{st.counties.filter((c) => c.siege && c.siege.p > 0).map((c) => {
    const [x, y] = at(st, c.id);
    return <Seg key={c.id} x0={x - 10} x1={x + 10}><g style={lbl(x, y, FAR_SITE.has(c.id) ? 1.6 : 1)}><circle r="4.6" fill="none" stroke="#A8322A" stroke-width="1.4" stroke-dasharray={`${(c.siege!.p * 28.9).toFixed(1)} 30`} transform="rotate(-90)" /></g></Seg>;
  })}</>;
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
