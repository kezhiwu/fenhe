// 城名底下的数：民心多少、每月收多少钱粮、守备几何。写什么由图式定，见 modes.ts。
// 治所和部族中景就看得见，县要走近了才写；好感、戒心这类一家一个的，写在治所底下，拉远了写在势力名底下（Towns.tsx 的 Realms）。
import { useMemo } from 'preact/hooks';
import { FAR_SITE } from '../../data/sites';
import { ZHOU_LABELS } from '../../data/world';
import type { County, GameState } from '../../engine/core/types';
import { neighbors, P } from '../../engine/world/map';
import { EN } from '../../i18n/lang';
import { tr } from '../../i18n/tr';
import { type Chunk, chunk, f1 } from './geo';
import { lbl, Seg } from './parts';
import { hits, type Survey } from './survey';

function Strip({ st, sg, nums }: { st: GameState; sg: Chunk<County>; nums: string[] }) {
  return useMemo(() => !nums.some(Boolean) ? null : (
    <Seg x0={sg.x0} x1={sg.x1}>
      {sg.it.map((c, i) => {
        if (!nums[i]) return null;
        const [x, y] = P(c.lon, c.lat), big = c.kind === 'seat' || c.kind === 'tribe' || st.facs[c.owner]?.capital === c.id;
        return <g key={c.id} style={lbl(x, y, FAR_SITE.has(c.id) ? 1.6 : 1)}><text class={'m-num ' + (big ? 'm-lod-mid' : 'm-xian m-lod-near')} y={c.kind === 'seat' ? 15.2 : 13} text-anchor="middle">{nums[i]}</text></g>;
      })}
    </Seg>
  ), [nums.join('|')]);
}

export function Figures({ st, S, only }: { st: GameState; S: Survey; only: number | null }) {
  const segs = useMemo(() => chunk(st.counties, (c) => P(c.lon, c.lat)[0], 60), [st.counties]);
  return useMemo(() => <>{segs.map((sg) => <Strip key={sg.k} st={st} sg={sg} nums={sg.it.map((c) => { const s = S.spots.get(c.id)!; return s.num && (only === null || hits(S, only, s)) ? s.num : ''; })} />)}</>, [segs, S, only]);
}

/** 各州名字写在哪里：地图上本来就标着的照旧；没标的（塞外、海外）取最大一片连地的正中，正中落在别州地界的，挪到自家离得最近的一处 */
const zones = (st: GameState): [name: string, x: number, y: number][] => {
  const all = st.counties.map((c) => ({ id: c.id, z: c.zhou, p: P(c.lon, c.lat) })), fixed = new Map(ZHOU_LABELS.map(([n, lo, la]) => [n, P(lo, la)]));
  const blocks = (L: typeof all) => {
    const left = new Map(L.map((x) => [x.id, x])), out: (typeof all)[] = [];
    for (const x of L) {
      if (!left.delete(x.id)) continue;
      const B = [x];
      for (let i = 0; i < B.length; i++) for (const n of neighbors(B[i].id)) { const y = left.get(n); if (y) { left.delete(n); B.push(y); } }
      out.push(B);
    }
    return out.reduce((a, b) => (b.length > a.length ? b : a));
  };
  return [...new Set(all.map((x) => x.z))].map((n) => {
    const at = fixed.get(n);
    if (at) return [n, at[0], at[1]];
    const L = blocks(all.filter((x) => x.z === n)), mid = [0, 1].map((i) => L.reduce((s, x) => s + x.p[i], 0) / L.length);
    const near = (S: typeof all) => S.reduce((a, b) => (Math.hypot(b.p[0] - mid[0], b.p[1] - mid[1]) < Math.hypot(a.p[0] - mid[0], a.p[1] - mid[1]) ? b : a));
    const [x, y] = near(all).z === n ? mid : near(L).p;
    return [n, x, y];
  });
};
/** 州郡图：州名写重，底下是本方据有几郡 */
export function Zones({ st, S }: { st: GameState; S: Survey }) {
  const segs = useMemo(() => chunk(zones(st), (z) => z[1], 120), [st.counties]), { zone } = S.look;
  return !zone ? null : <>{segs.map((sg) => (
    <Seg key={sg.k} x0={sg.x0} x1={sg.x1}>
      {sg.it.map(([n, x, y]) => <g key={n} transform={`translate(${f1(x)} ${f1(y)})`}><text class="m-zone" text-anchor="middle">{EN ? tr(n).replace(/ Province$/, '') : n}</text>{zone(n) && <text class="m-zone-n" text-anchor="middle" y="13">{zone(n)}</text>}</g>)}
    </Seg>
  ))}</>;
}
