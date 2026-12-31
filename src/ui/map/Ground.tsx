// 地块：每处地方的底色、斜纹、边界，选中和可去之处的提亮。底色照图式来，见 modes.ts、survey.ts。
// 一条一条地记着上次画成什么样，没变的那几条原样留着，不再比对。
import { useMemo } from 'preact/hooks';
import { armyById } from '../../engine/core/armies';
import type { GameState } from '../../engine/core/types';
import { atWar, county, junSites } from '../../engine/core/util';
import { type Geo, steep } from './geo';
import { Seg, type Sel } from './parts';
import { fillOf, hits, type Survey } from './survey';

const SEASON_TINT = [['#CFE2B4', 0.16], ['#EAD9A0', 0.1], ['#E2B57A', 0.18], ['#C6D3DD', 0.26]] as const;

type Strip = Geo['strips'][number];
/** 一条地块；点击统一在外层认（data-id） */
function Cells({ G, sg, fills }: { G: Geo; sg: Strip; fills: string[] }) {
  return useMemo(() => {
    const wild = sg.cells.filter((i) => G.sites[i].kind === 'wild').map((i) => G.cells[i]).join('');
    return (
      <Seg x0={sg.x0} x1={sg.x1} events>
        <g clip-path={`url(#land${sg.k})`}>
          {sg.cells.map((i, n) => { const s = G.sites[i]; return <path key={s.id} d={G.cells[i]} fill={fills[n]} {...(s.kind === 'wild' ? {} : { class: 'cell', 'data-id': s.id, 'data-tip': '@map' })} />; })}
          {wild && <path d={wild} fill="url(#wildHatch)" pointer-events="none" />}
        </g>
      </Seg>
    );
  }, [fills.join()]);
}

/** 边界的几种笔法：县界、郡界、荒界、国界、交战的国界 */
type Rim = 'xian' | 'jun' | 'wild' | 'state' | 'war';
const NIB: Record<Rim, { w: number; c: string; op: number; dash?: string; halo?: [string, number, number] }> = {
  xian: { w: 0.3, c: '#4A4038', op: 0.4, dash: '1 1.6' },
  jun: { w: 0.55, c: '#4A4038', op: 0.75, dash: '2.4 1.6' },
  wild: { w: 0.6, c: '#2A241E', op: 0.45 },
  state: { w: 0.85, c: '#2A241E', op: 0.9, halo: ['#3A3129', 3.4, 0.1] },
  war: { w: 1.1, c: '#2A241E', op: 0.9, halo: ['#A8322A', 4.2, 0.22] },
};
function Borders({ G, sg, rim }: { G: Geo; sg: Strip; rim: (Rim | null)[] }) {
  return useMemo(() => {
    const d: Partial<Record<Rim, string>> = {};
    sg.edges.forEach((i, n) => { const r = rim[n]; if (r) d[r] = (d[r] ?? '') + G.edges[i].d; });
    return (
      <Seg x0={sg.x0} x1={sg.x1}>
        <g clip-path={`url(#land${sg.k})`} fill="none" stroke-linejoin="round">
          {(Object.keys(NIB) as Rim[]).map((r) => d[r] && <g key={r}>
            {NIB[r].halo && <path d={d[r]} stroke={NIB[r].halo[0]} stroke-width={NIB[r].halo[1]} opacity={NIB[r].halo[2]} stroke-linecap="round" />}
            <path d={d[r]} stroke={NIB[r].c} stroke-width={NIB[r].w} opacity={NIB[r].op} stroke-dasharray={NIB[r].dash} />
            {r === 'war' && <path d={d[r]} stroke="#A8322A" stroke-width="1.1" stroke-dasharray="3.5 2.2" />}
          </g>)}
        </g>
      </Seg>
    );
  }, [rim.join()]);
}

export function Ground(p: { st: GameState; G: Geo; S: Survey; only: number | null }) {
  return useMemo(() => <Land {...p} />, [p.S, p.only]);
}
function Land({ st, G, S, only }: { st: GameState; G: Geo; S: Survey; only: number | null }) {
  const me = st.player, plain = S.mode === 'owner';
  // 势力图随季节染色；别的图式颜色要和图例对得上，不染
  const [tc, ta] = SEASON_TINT[(st.turn - 1) % 4], tone = new Map<string, string>();
  const dye = (c: string) => { if (!plain) return c; let v = tone.get(c); if (!v) tone.set(c, (v = steep(c, tc, ta * 0.45))); return v; };
  const at = G.sites.map((s) => (s.kind === 'wild' ? null : county(st, s.id)));
  const fill = at.map((c) => dye(c ? fillOf(S, S.spots.get(c.id)!, only) : plain ? '#E2D9C2' : '#DDD4BD'));
  const foes = new Set(Object.keys(st.facs).filter((f) => f !== me && atWar(st, me, f)));
  const rimOf = (i: number): Rim | null => {
    const e = G.edges[i], a = at[e.a], b = at[e.b];
    if (!a || !b) return a || b ? 'wild' : null;
    if (a.owner === b.owner) return a.jun === b.jun ? 'xian' : 'jun';
    return (a.owner === me && foes.has(b.owner)) || (b.owner === me && foes.has(a.owner)) ? 'war' : 'state';
  };
  // 斜纹：占据之地的原主、附庸的离心、宣称之地……什么意思由图式定
  const bars = new Map<string, number[]>();
  at.forEach((c, i) => { const s = c && S.spots.get(c.id); if (s && s.bar && (only === null || hits(S, only, s))) { const L = bars.get(s.bar); if (L) L.push(i); else bars.set(s.bar, [i]); } });
  return <>
    {G.strips.map((sg) => <Cells key={sg.k} G={G} sg={sg} fills={sg.cells.map((i) => fill[i])} />)}
    {bars.size > 0 && <defs>{[...bars.keys()].map((c) => <pattern key={c} id={'bar-' + c.slice(1)} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2.6" height="6" fill={c} opacity=".62" /></pattern>)}</defs>}
    {[...bars].map(([c, cells]) => <Patch key={'h' + c} G={G} cells={cells} fill={`url(#bar-${c.slice(1)})`} />)}
    {G.strips.map((sg) => <Borders key={'b' + sg.k} G={G} sg={sg} rim={sg.edges.map(rimOf)} />)}
  </>;
}

/** 几块地合在一起涂一层（按条裁到陆地上） */
function Patch({ G, cells, fill, op }: { G: Geo; cells: number[]; fill: string; op?: number }) {
  const on = new Set(cells);
  return <>{G.strips.map((sg) => { const d = sg.cells.filter((i) => on.has(i)).map((i) => G.cells[i]).join(''); return d && <Seg key={sg.k} x0={sg.x0} x1={sg.x1}><path d={d} fill={fill} opacity={op} clip-path={`url(#land${sg.k})`} /></Seg>; })}</>;
}

/** 可去、可攻之处，和正在看的那一家的地盘 */
export function Marks({ st, G, targets, fac }: { st: GameState; G: Geo; targets: Map<string, 'move' | 'attack'>; fac?: string }) {
  const idx = (how: string) => [...targets].filter(([, t]) => t === how).map(([id]) => G.index.get(id)!);
  const own = fac ? st.counties.filter((c) => c.owner === fac).map((c) => G.index.get(c.id)!) : [];
  return <>
    {own.length > 0 && <Patch key="f" G={G} cells={own} fill="#1E1A16" op={0.08} />}
    {targets.size > 0 && <Patch key="m" G={G} cells={idx('move')} fill="url(#tgtMove)" />}
    {targets.size > 0 && <Patch key="a" G={G} cells={idx('attack')} fill="url(#tgtAtk)" />}
  </>;
}

/** 选中的一城，或双击选中的整郡：各城一起提亮，描出郡界 */
export function Picked({ st, G, sel }: { st: GameState; G: Geo; sel: Sel }) {
  if (sel?.kind === 'jun') {
    const cells = junSites(st, sel.id).map((c) => G.index.get(c.id)!);
    if (!cells.length) return null;
    const on = new Set(cells), xs = cells.map((i) => G.sites[i].x), x0 = Math.min(...xs) - 40, x1 = Math.max(...xs) + 40;
    const rim = G.edges.filter((e) => on.has(e.a) !== on.has(e.b)).map((e) => e.d).join('');
    return (
      <Seg x0={x0} x1={x1} class="m-jun">
        <clipPath id="junclip">{cells.map((i) => <path key={i} d={G.cells[i]} />)}</clipPath>
        {G.strips.filter((sg) => sg.cells.some((i) => on.has(i))).map((sg) => <path key={sg.k} clip-path={`url(#land${sg.k})`} d={sg.cells.filter((i) => on.has(i)).map((i) => G.cells[i]).join('')} fill="#FFE9A8" opacity=".5" />)}
        <g clip-path="url(#junclip)">{G.coast.filter((c) => c.x1 >= x0 && c.x0 <= x1).map((c) => <path key={c.k} d={c.d} fill="none" stroke="#A8322A" stroke-width="3.6" />)}</g>
        <path d={rim} fill="none" stroke="#F4ECDA" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" opacity=".75" />
        <path d={rim} fill="none" stroke="#A8322A" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
      </Seg>
    );
  }
  const id = sel?.kind === 'county' ? sel.id : sel?.kind === 'army' ? armyById(st, sel.id)?.loc : undefined;
  const i = id ? G.index.get(id) : undefined, sg = i === undefined ? undefined : G.strips.find((x) => x.cells.includes(i));
  return sg ? <Seg x0={sg.x0} x1={sg.x1}><path d={G.cells[i!]} fill="none" stroke="#A8322A" stroke-width="2.2" clip-path={`url(#land${sg.k})`} /></Seg> : null;
}
