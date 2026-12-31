// 征兵编制（参考欧陆风云的编制模板）：先定一支部队几步几弓几骑，再从全境能征兵的郡县一次征齐，在集结地成军
import { addArmy } from '../core/armies';
import type { Army, County, FacId, GameState, Template, UnitType } from '../core/types';
import { char, countiesOf, county, size } from '../core/util';
import { recruitCost, recruitLimit } from '../world/field';
import { whyNoLevy } from '../world/hold';
import { mod } from '../world/mods';
import { setGeneral } from '../people/posts';

export const UNIT_ORDER: UnitType[] = ['inf', 'arc', 'cav'];
export const tplSize = (t: { inf: number; cav: number; arc: number }) => t.inf + t.cav + t.arc;

/** 能当集结地：本方的、没被围 */
export const canMusterAt = (st: GameState, f: FacId, cid: string) => { const c = county(st, cid); return c.owner === f && !(c.siege && c.siege.p > 0); };
export function musterPoint(st: GameState, f: FacId): string | undefined {
  const F = st.facs[f];
  if (F.muster && canMusterAt(st, f, F.muster)) return F.muster;
  if (F.capital && canMusterAt(st, f, F.capital)) return F.capital;
  return countiesOf(st, f).find((c) => canMusterAt(st, f, c.id))?.id;
}
/** 本季各郡还能征几营 */
function capacity(st: GameState, f: FacId): { c: County; n: number }[] {
  return countiesOf(st, f).filter((c) => !(c.siege && c.siege.p > 0) && !whyNoLevy(st, c)).map((c) => ({ c, n: Math.max(0, recruitLimit(c) - (c.rec ?? 0)) })).filter((x) => x.n > 0);
}
interface MusterPlan {
  need: { inf: number; cav: number; arc: number };
  n: number;
  cap: number;
  cost: { coin: number; man: number; iron: number; horse: number };
  from: { id: string; n: number }[];
  morale: number;
  why: string | null;
}
/** 算一份征兵计划：要征多少、从哪些郡征（离集结地近的先征）、花多少 */
export function planMuster(st: GameState, f: FacId, need: { inf: number; cav: number; arc: number }, at: string | undefined): MusterPlan {
  const F = st.facs[f];
  const n = tplSize(need);
  const cost = { coin: 0, man: 0, iron: 0, horse: 0 };
  for (const u of UNIT_ORDER) {
    const k = recruitCost(st, f, u);
    cost.coin += k.coin * need[u]; cost.man += k.man * need[u]; cost.iron += k.iron * need[u]; cost.horse += k.horse * need[u];
  }
  const caps = capacity(st, f);
  const cap = caps.reduce((s, x) => s + x.n, 0);
  const A = at ? county(st, at) : undefined;
  caps.sort((x, y) => (A ? Math.hypot(x.c.lon - A.lon, x.c.lat - A.lat) - Math.hypot(y.c.lon - A.lon, y.c.lat - A.lat) : 0));
  const from: { id: string; n: number }[] = [];
  let left = n, bar = 0;
  for (const x of caps) {
    if (left <= 0) break;
    const k = Math.min(left, x.n);
    from.push({ id: x.c.id, n: k });
    bar += k * (x.c.blds.barracks ? 10 : 0);
    left -= k;
  }
  const morale = Math.min(90, 55 + (n ? bar / n : 0) + mod(st, F, 'fresh'));
  let why: string | null = null;
  if (n <= 0) why = '编制为空';
  else if (!at || !canMusterAt(st, f, at)) why = '集结地须为本方未被围的郡县';
  else if (n > cap) why = `本季全境仅可再征 ${cap} 营（每郡每季 1 营，军营加 1）`;
  else if (F.coin < cost.coin) why = `钱不足（需 ${cost.coin}）`;
  else if (F.manpower < cost.man) why = `兵源不足（需 ${cost.man}）`;
  else if (F.iron < cost.iron) why = `铁不足（需 ${cost.iron}）`;
  else if (F.horse < cost.horse) why = `马不足（需 ${cost.horse}）`;
  return { need, n, cap, cost, from, morale, why };
}
function pay(st: GameState, f: FacId, p: MusterPlan) {
  const F = st.facs[f];
  F.coin -= p.cost.coin; F.manpower -= p.cost.man; F.iron -= p.cost.iron; F.horse -= p.cost.horse;
  for (const x of p.from) { const c = county(st, x.id); c.rec = (c.rec ?? 0) + x.n; }
}
/** 按编制征兵，在集结地成军 */
export function muster(st: GameState, f: FacId, t: Template, at: string, gen?: string): Army | null {
  const p = planMuster(st, f, t, at);
  if (p.why) return null;
  pay(st, f, p);
  const a: Army = { id: 'a' + st.nextId++, fac: f, inf: t.inf, cav: t.cav, arc: t.arc, morale: p.morale, loc: at, order: { k: 'hold' } };
  addArmy(st, a);
  const g = gen ? char(st, gen) : undefined;
  if (g && g.fac === f && g.status === 'active') setGeneral(st, a.id, gen);
  st.facs[f].muster = at;
  return a;
}
/** 给一支军团按编制补足缺额（军团须在本方地界） */
function fillNeed(a: Army, t: Template) {
  return { inf: Math.max(0, Math.round(t.inf - a.inf)), cav: Math.max(0, Math.round(t.cav - a.cav)), arc: Math.max(0, Math.round(t.arc - a.arc)) };
}
export function planFill(st: GameState, a: Army, t: Template): MusterPlan {
  const p = planMuster(st, a.fac, fillNeed(a, t), a.loc);
  if (!p.why && p.n <= 0) p.why = '已满编';
  return p;
}
export function fill(st: GameState, a: Army, t: Template): boolean {
  const p = planFill(st, a, t);
  if (p.why) return false;
  pay(st, a.fac, p);
  const n0 = size(a);
  a.morale = (a.morale * n0 + p.morale * p.n) / (n0 + p.n);
  for (const u of UNIT_ORDER) a[u] += p.need[u];
  return true;
}
