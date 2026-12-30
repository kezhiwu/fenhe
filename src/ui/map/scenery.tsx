// 不随局势变的山河：海、海岸、河湖、群山、地名。只画一次。
// 图形按“同一种笔墨并成一条路径”来画，数目少了九成，手机上重画才快。
import type { ComponentChildren } from 'preact';
import { FAR_MOUNTAINS } from '../../data/lands';
import { MOUNTAINS, ZHOU_LABELS } from '../../data/world';
import { P, WORLD_H, WORLD_W } from '../../engine/world/map';
import { chunk, type Geo, stripOf } from './geo';
import { lbl, Seg } from './parts';

const INK = '#2A241E', PAPER = '#EFE7D3';
const SEAS: [string, number, number][] = [['渤海', 120.0, 38.9], ['东海', 123.2, 33.5], ['南海', 114.5, 20.2], ['大海', 151, 27], ['北海', 107.4, 53.0], ['西海', 60, 17.5]];

/** 花纹、渐变、各条陆地的裁边 */
export function Defs({ G, paper }: { G: Geo; paper: string }) {
  const fade = (id: string, up: boolean) => (
    <linearGradient id={id} x1="0" y1={up ? 0 : 1} x2="0" y2={up ? 1 : 0}><stop offset="0" stop-color={PAPER} /><stop offset=".3" stop-color={PAPER} stop-opacity=".9" /><stop offset="1" stop-color={PAPER} stop-opacity="0" /></linearGradient>
  );
  const hatch = (id: string, s: number, rot: number, stroke: string, w: number, op: number) => (
    <pattern id={id} width={s} height={s} patternUnits="userSpaceOnUse" patternTransform={`rotate(${rot})`}><line x1="0" y1="0" x2="0" y2={s} stroke={stroke} stroke-width={w} opacity={op} /></pattern>
  );
  return (
    <defs>
      <pattern id="waves" width="14" height="9" patternUnits="userSpaceOnUse">
        <path d="M0,6 Q3.5,2.5 7,6 M7,1.5 Q10.5,-2 14,1.5" fill="none" stroke="#A9BAB4" stroke-width=".45" />
      </pattern>
      {hatch('wildHatch', 5, -45, '#9C8E72', 0.6, 0.6)}
      {hatch('tgtAtk', 5, 45, '#A8322A', 1.6, 0.55)}
      {hatch('tgtMove', 5, 45, '#2F6B3A', 1.4, 0.45)}
      {paper && <pattern id="paperTex" width="220" height="220" patternUnits="userSpaceOnUse"><image href={paper} width="220" height="220" /></pattern>}
      {G.strips.map((s) => <clipPath key={s.k} id={'land' + s.k}><path d={s.land} /></clipPath>)}
      {fade('fadeN', true)}
      {fade('fadeS', false)}
    </defs>
  );
}

/** 海面和近岸的水色 */
export function Sea({ G }: { G: Geo }) {
  return (
    <g pointer-events="none">
      <rect class="wide" y={-400} width={WORLD_W * 2} height={WORLD_H + 800} fill="#D6DDD5" />
      <rect class="wide" y={-400} width={WORLD_W * 2} height={WORLD_H + 800} fill="url(#waves)" opacity=".8" />
      {G.coast.map((c) => (
        <Seg key={c.k} x0={c.x0} x1={c.x1}>
          <path d={c.d} fill="none" stroke="#A6B9B3" stroke-width="10" opacity=".35" />
          <path d={c.d} fill="none" stroke="#B9C9C2" stroke-width="5" opacity=".7" />
          <path d={c.d} fill="none" stroke="#C8D3CC" stroke-width="2.2" />
        </Seg>
      ))}
    </g>
  );
}

/** 山峰分层：同一层里谁也不压着谁，可以并成一条路径；前山压后山靠层的先后 */
function ranges(peaks: Geo['peaks']): Geo['peaks'][] {
  const level = new Array<number>(peaks.length).fill(0), out: Geo['peaks'][] = [];
  for (let i = 0; i < peaks.length; i++) {
    const a = peaks[i];
    for (let j = 0; j < i; j++) {
      const b = peaks[j];
      if (level[j] >= level[i] && Math.abs(a.x - b.x) < (a.h + b.h) * 0.75 && a.y - b.y < a.h + 0.6) level[i] = level[j] + 1;
    }
    (out[level[i]] ??= []).push(a);
  }
  return out.filter(Boolean);
}
/** 山顶到山脚由浓到淡：几道叠起来的淡墨 */
const WASH: [k: number, op: number][] = [[0.9, 0.09], [0.66, 0.16], [0.42, 0.24], [0.2, 0.3]];

export function Scenery({ G }: { G: Geo }) {
  const by = <T,>(name: string, items: T[], x0: (t: T) => number, x1: (t: T) => number, draw: (it: T[]) => ComponentChildren) => {
    const row: T[][] = [];
    for (const t of items) (row[stripOf((x0(t) + x1(t)) / 2)] ??= []).push(t);
    return row.map((it, k) => it && <Seg key={name + k} x0={Math.min(...it.map(x0)) - 12} x1={Math.max(...it.map(x1)) + 12}>{draw(it)}</Seg>);
  };
  return (
    <g pointer-events="none">
      {by('r', G.rivers, (r) => r.x0, (r) => r.x1, (it) => <>
        {it.map((r, i) => <path key={'h' + i} d={r.d} fill="none" stroke="#F1E9D6" stroke-width={r.w + 2.4} stroke-linecap="round" opacity=".55" />)}
        {it.map((r, i) => <path key={'r' + i} d={r.d} fill="none" stroke="#5B7A82" stroke-width={r.w + 0.7} stroke-linecap="round" opacity=".85" />)}
        {it.map((r, i) => r.w > 0.9 ? <path key={'c' + i} d={r.d} fill="none" stroke="#C5D4D0" stroke-width={r.w - 0.35} stroke-linecap="round" /> : null)}
      </>)}
      {by('l', G.lakes, (l) => l.x - 60, (l) => l.x + 60, (it) => <path d={it.map((l) => l.d).join('')} fill="#C5D4D0" stroke="#5B7A82" stroke-width=".6" />)}
      {by('o', G.oldLakes, (l) => l.x - l.rx, (l) => l.x + l.rx, (it) => it.map((l) => <ellipse key={l.name} cx={l.x} cy={l.y} rx={l.rx} ry={l.ry} fill="#C5D4D0" stroke="#5B7A82" stroke-width=".6" />))}
      {G.coast.map((c) => <Seg key={'c' + c.k} x0={c.x0} x1={c.x1}><path d={c.d} fill="none" stroke={INK} stroke-width=".9" stroke-linejoin="round" opacity=".85" /></Seg>)}
      {by('p', G.peaks, (k) => k.x, (k) => k.x, (it) => ranges(it).map((row, i) => {
        const d = (f: (k: (typeof row)[number]) => string) => row.map(f).join('');
        return (
          <g key={i}>
            <path d={d((k) => k.c + 'Z')} fill="#EEE6D2" opacity=".6" />
            {WASH.map(([k, op]) => <path key={k} d={d((m) => m.cap(k))} fill="#3E4648" opacity={op} />)}
            <path d={d((k) => k.cs)} fill="#3E4446" opacity=".26" />
            <path d={d((k) => k.cun)} fill="none" stroke="#3A3530" stroke-width=".35" stroke-linecap="round" opacity=".55" />
            <path d={d((k) => k.c)} fill="none" stroke="#2A2622" stroke-width=".56" stroke-linecap="round" stroke-linejoin="round" opacity=".85" />
          </g>
        );
      }))}
    </g>
  );
}

/** 州名、海名、山名、河名、远荒之名 */
export function PlaceNames({ G }: { G: Geo }) {
  const it: { x: number; el: ComponentChildren }[] = [];
  const small = (key: string, cls: string, x: number, y: number, name: string) => it.push({ x, el: <g key={key} class="m-lod-mid" style={lbl(x, y)}><text class={cls} text-anchor="middle">{name}</text></g> });
  for (const [list, cls] of [[ZHOU_LABELS, 'm-zhou'], [SEAS, 'm-sea']] as const) for (const [n, lo, la] of list) { const [x, y] = P(lo, la); it.push({ x, el: <text key={cls + n} x={x} y={y} class={cls} text-anchor="middle">{n}</text> }); }
  for (const m of [...MOUNTAINS, ...FAR_MOUNTAINS]) if (m.name && m.label) small('m' + m.name, 'm-mtn', ...P(...m.label), m.name);
  G.rivers.forEach((r, i) => { if (r.label) small('r' + i, 'm-river', r.label[0], r.label[1], r.name); });
  for (const s of G.sites) if (s.kind === 'wild' && s.name) small(s.id, 'm-wild', s.x, s.y, s.name);
  return <>{chunk(it, (t) => t.x, 120).map((sg) => <Seg key={'n' + sg.k} x0={sg.x0} x1={sg.x1}>{sg.it.map((t) => t.el)}</Seg>)}</>;
}

/** 上到大漠以北、下到南海尽头，渐渐隐去 */
export function Fades() {
  return <>
    <rect class="wide" y={-60} width={WORLD_W * 2} height={190} fill="url(#fadeN)" pointer-events="none" />
    <rect class="wide" y={WORLD_H - 120} width={WORLD_W * 2} height={180} fill="url(#fadeS)" pointer-events="none" />
  </>;
}
