// 战争迷雾：只看得到自己、盟友、宗主与附庸的兵；别家的兵进了本方或友方地界、或在边上一格，斥候才看得到
import type { Army, FacId, GameState } from '../core/types';
import { big } from '../core/units';
import { allied } from '../core/util';
import { neighbors } from './map';
import { mod } from './mods';
import { sees } from './ring';

/** 友方：自己、盟友、宗主、附庸 */
export const friendly = (st: GameState, f: FacId, o: FacId) => allied(st, f, o);
/** 兵力知道实数的：友方，和眼线够深的那几家 */
export const known = (st: GameState, f: FacId, o: FacId) => friendly(st, f, o) || sees(st, f, o);
/** 视野：友方的地点与友军所在，外加一圈（谋略、骑射等理念可再加） */
export function visibleSet(st: GameState, f: FacId): Set<string> {
  if (st.flags[`nofog_${f}`]) return new Set(st.counties.map((c) => c.id));
  const vis = new Set<string>();
  let frontier: string[] = [];
  for (const c of st.counties) if (c.owner !== 'none' && friendly(st, f, c.owner)) { vis.add(c.id); frontier.push(c.id); }
  for (const a of st.armies) if (friendly(st, f, a.fac) && !vis.has(a.loc)) { vis.add(a.loc); frontier.push(a.loc); }
  const R = 1 + Math.floor(mod(st, st.facs[f], 'vision'));
  for (let i = 0; i < R; i++) {
    const next: string[] = [];
    for (const id of frontier) for (const n of neighbors(id)) if (!vis.has(n)) { vis.add(n); next.push(n); }
    frontier = next;
  }
  // 眼线够深的，看得见那一家的城池和兵马所在
  const L = Object.keys(st.facs[f]?.ring ?? {}).filter((o) => sees(st, f, o));
  if (L.length) {
    for (const c of st.counties) if (L.includes(c.owner)) vis.add(c.id);
    for (const a of st.armies) if (L.includes(a.fac)) vis.add(a.loc);
  }
  return vis;
}
export const armyVisible = (st: GameState, f: FacId, a: Army, vis: Set<string>) => friendly(st, f, a.fac) || vis.has(a.loc);
/** 看不见时给个大概：按五营取整 */
/** 斥候估计的兵力（人数），只给个大概 */
export const roughBatt = (n: number) => (n < 3 ? '不足五千' : `约${big(Math.max(5, Math.round(n / 5) * 5) * 1000)}`);
