// 城：城徽、城名、奇观、特产、商路，以及势力的大字名号。围城的进度天天在变，画在 Over.tsx。
import { useMemo } from 'preact/hooks';
import { FAR_SITE } from '../../data/sites';
import { GOODS, WONDER } from '../../engine/core/tradedata';
import type { County, GameState } from '../../engine/core/types';
import { county } from '../../engine/core/util';
import { P } from '../../engine/world/map';
import { routeRaided } from '../../engine/econ/trade';
import { IconPath } from '../kit/icons';
import { type Chunk, chunk, f1 } from './geo';
import { lbl, Seg } from './parts';
import { layoutRealms } from './realm';
import { type Survey, tagOf } from './survey';

const shortName = (n: string) => n === '河南尹' ? '河南' : n.length > 2 && n.endsWith('郡') ? n.slice(0, -1) : n;
const INK = '#1E1A16', LIGHT = '#F4ECDA';

/** 城徽：治所、郡治、关、坞、外国城、部落、县，各一个样子 */
function Badge({ c, cap }: { c: County; cap: boolean }) {
  const walls = !!c.blds.walls, body = walls ? '#3A332B' : LIGHT;
  if (cap) return <><path d="M-3.4,2.2V-1.2H-2.6V-2.4H-1.5V-1.2H-.55V-2.4H.55V-1.2H1.5V-2.4H2.6V-1.2H3.4V2.2Z" fill="#A8322A" stroke={INK} stroke-width=".45" /><path d="M-.9,2.2V.6Q0,-.4 .9,.6V2.2" fill={LIGHT} /></>;
  if (c.kind === 'seat') return <><path d="M-2.5,1.7V-.9H-1.9V-1.8H-1.1V-.9H-.4V-1.8H.4V-.9H1.1V-1.8H1.9V-.9H2.5V1.7Z" fill={body} stroke={INK} stroke-width=".45" /><path d="M-.6,1.7V.5Q0,-.2 .6,.5V1.7" fill={walls ? LIGHT : INK} opacity=".8" /></>;
  if (c.kind === 'pass') return <path d="M-2.6,1.8V-1.2H2.6V1.8M-1,1.8V.2H1V1.8M-3,-1.2H3" fill={LIGHT} stroke={INK} stroke-width=".6" />;
  if (c.kind === 'fort') return <path d="M-2.2,1.6L0,-2L2.2,1.6Z" fill={walls ? INK : LIGHT} stroke={INK} stroke-width=".6" />;
  if (FAR_SITE.has(c.id)) return <path d="M-2,1.6V-.8L0,-2.4L2,-.8V1.6Z" fill={LIGHT} stroke="#6E6252" stroke-width=".6" />;
  if (c.kind === 'tribe') return <path d="M-2.4,1.6L0,-2.2L2.4,1.6ZM0,-2.2V-3.4L1.2,-2.9" fill="#E9DFC8" stroke="#6E6252" stroke-width=".6" />;
  return <circle r="1.3" fill={walls ? INK : LIGHT} stroke={INK} stroke-width=".55" />;
}

function TownStrip({ st, sg }: { st: GameState; sg: Chunk<County> }) {
  const me = st.player, isCap = (c: County) => st.facs[c.owner]?.capital === c.id;
  const key = sg.it.map((c) => `${c.name}${c.owner === me ? 'm' : ''}${isCap(c) ? 'c' : ''}${c.blds.walls ? 'w' : ''}`).join();
  return useMemo(() => (
    <Seg x0={sg.x0} x1={sg.x1}>
      {sg.it.map((c) => {
        const [x, y] = P(c.lon, c.lat), cap = isCap(c);
        const cls = c.kind === 'tribe' ? 'm-tribe m-lod-mid' : c.kind === 'seat' || cap ? 'm-county m-lod-mid' : 'm-county m-xian m-lod-near';
        return (
          <g key={c.id} data-town={c.id} style={lbl(x, y, FAR_SITE.has(c.id) ? 1.6 : 1)}>
            <Badge c={c} cap={cap} />
            <text class={cls + (c.owner === me ? ' mine' : '')} y={c.kind === 'seat' ? 8.5 : 7.2} text-anchor="middle">{shortName(c.name)}</text>
          </g>
        );
      })}
    </Seg>
  ), [key]);
}

const Glyph = ({ icon, color, w }: { icon: string; color: string; w: number }) => <svg x="-2.6" y="-2.6" width="5.2" height="5.2" viewBox="0 0 24 24" fill="none" stroke={color} stroke-width={w} stroke-linecap="round" stroke-linejoin="round"><IconPath n={icon} /></svg>;

/** 奇观古迹；商路图上还写出名字 */
function Wonders({ segs, trade }: { segs: Chunk<County>[]; trade: boolean }) {
  const have = segs.map((sg) => ({ ...sg, it: sg.it.flatMap((c) => Object.entries(c.wonders ?? {}).filter(([w, lv]) => lv > 0 && WONDER[w]).map(([w, lv], k) => ({ c, w, lv, k }))) })).filter((sg) => sg.it.length);
  const key = String(trade) + have.map((sg) => sg.it.map((x) => x.c.id + x.w + x.lv).join()).join();
  return useMemo(() => <>{have.map((sg) => (
    <Seg key={'wd' + sg.k} x0={sg.x0} x1={sg.x1}>
      {sg.it.map(({ c, w, lv, k }) => {
        const [x, y] = P(c.lon, c.lat), W = WONDER[w];
        return <g key={'w' + w} class={'m-wonder' + (trade ? '' : ' m-lod-mid')} style={lbl(x + 5.5, y - 2 - k * 7.5)}><rect x="-3.3" y="-3.3" width="6.6" height="6.6" rx="1" fill={W.ancient ? (lv > 1 ? '#7A5230' : '#B8A27A') : '#A8322A'} stroke={INK} stroke-width=".5" /><Glyph icon="wonder" color={LIGHT} w={2.4} />{trade && <text x="4.4" y="1.8" class="m-wonder-n">{W.name}</text>}</g>;
      })}
    </Seg>
  ))}</>, [key]);
}

/** 商路：本方的粗金线，别家通到本方的细线；各地特产 */
function Trade({ st, segs }: { st: GameState; segs: Chunk<County>[] }) {
  const me = st.player;
  const lines = useMemo(() => Object.values(st.facs).filter((F) => F.alive && F.routes).flatMap((F) => F.routes!.flatMap((r) => {
    const a = county(st, r.from), b = county(st, r.to);
    if (!a || !b || (F.id !== me && b.owner !== me)) return [];
    const [x1, y1] = P(a.lon, a.lat), [x2, y2] = P(b.lon, b.lat);
    const mx = (x1 + x2) / 2 - (y2 - y1) * 0.18, my = (y1 + y2) / 2 + (x2 - x1) * 0.18;
    return [{ key: F.id + r.from + r.to, d: `M${f1(x1)},${f1(y1)}Q${f1(mx)},${f1(my)} ${f1(x2)},${f1(y2)}`, ex: x2, ey: y2, x0: Math.min(x1, x2, mx), x1: Math.max(x1, x2, mx), mine: F.id === me, raided: routeRaided(st, F.id, r) }];
  })), [st]);
  return (
    <g pointer-events="none">
      {lines.map((r) => (
        <Seg key={r.key} x0={r.x0} x1={r.x1} class={'m-route' + (r.mine ? ' mine' : '') + (r.raided ? ' raided' : '')}>
          <path d={r.d} fill="none" />
          <circle cx={r.ex} cy={r.ey} r={r.mine ? 1.8 : 1.3} />
        </Seg>
      ))}
      {segs.map((sg) => <Seg key={'gd' + sg.k} x0={sg.x0} x1={sg.x1}>{sg.it.filter((c) => c.good).map((c) => { const [x, y] = P(c.lon, c.lat), g = GOODS[c.good!]; return <g key={'g' + c.id} class="m-lod-mid" style={lbl(x - 6.5, y - 6.5)}><circle r="3.6" fill={LIGHT} stroke={g.color} stroke-width=".9" /><Glyph icon={g.icon} color={g.color} w={2.6} /></g>; })}</Seg>)}
    </g>
  );
}

export function Towns({ st, trade }: { st: GameState; trade: boolean }) {
  const segs = useMemo(() => chunk(st.counties, (c) => P(c.lon, c.lat)[0], 60), [st.counties]);
  return <>
    {segs.map((sg) => <TownStrip key={'c' + sg.k} st={st} sg={sg} />)}
    {trade && <Trade st={st} segs={segs} />}
    <Wonders segs={segs} trade={trade} />
  </>;
}

/** 势力名（P 社式的大字国名）：按地盘形状排布，互相不压字，见 realm.ts。地盘不变就不重排。
 *  拉远了看，好感、戒心这类一家一个的数写在名字底下 */
export function Realms({ st, S }: { st: GameState; S: Survey }) {
  const key = Object.values(st.facs).map((F) => (F.alive ? F.name : '')).join() + st.counties.map((c) => c.owner).join();
  const segs = useMemo(() => chunk(layoutRealms(st), (r) => r.x), [key]), tags = segs.map((sg) => sg.it.map((r) => tagOf(st, S, r.fac) ?? ''));
  return useMemo(() => <>{segs.map((sg, k) => (
    <Seg key={'rl' + sg.k} x0={Math.min(...sg.it.map((r) => r.x - r.w / 2))} x1={Math.max(...sg.it.map((r) => r.x + r.w / 2))}>
      {sg.it.map((r, i) => (
        <g key={r.id} class={'m-rl ' + r.hide.map((i) => 'rz' + i).join(' ')} transform={`translate(${f1(r.x)} ${f1(r.y)}) rotate(${r.ang.toFixed(1)})`}>
          <text class="m-realm" text-anchor="middle" dy=".36em" x={f1((r.sp * r.fs) / 2)} style={`font-size:${f1(r.fs)}px;letter-spacing:${r.sp.toFixed(2)}em;stroke-width:${f1(Math.max(0.6, r.fs * 0.09))}px`}>{r.name}</text>
          {tags[k][i] && <text class="m-tag m-far-only" text-anchor="middle" y={f1(r.fs * 1.02)} style={`font-size:${f1(r.fs * 0.56)}px;stroke-width:${f1(Math.max(0.6, r.fs * 0.09))}px`}>{tags[k][i]}</text>}
        </g>
      ))}
    </Seg>
  ))}</>, [segs, tags.join()]);
}
