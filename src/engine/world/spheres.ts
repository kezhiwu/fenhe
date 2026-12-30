// 几片天下：海东、西域、南海、天竺、西海，各有自己的诸国和大业。
// 汉地的郡数、称帝、一统，只算汉地；海外各国另有“大业”：把志在必得的地方拿到八成五（难度另定）。
import { ABROAD, SITE_SPHERE, SITES } from '../../data/sites';
import { HOME_TRIBE, isFar, sphereOf, strange, TRIBE } from '../../data/tribes';
import type { Character, County, FacId, GameState } from '../core/types';
import { neighbors } from './map';

/** 汉地的郡治（海外的省治不算） */
export const hanSeat = (c: County) => c.kind === 'seat' && !ABROAD.has(c.id);
/** 自成一片天下的国家：远方外国，和高句丽、龟兹这些夹在中间的 */
export const realmy = (f: FacId | undefined): boolean => !!f && !!TRIBE[f]?.sphere;
/** 这处地方是不是这一家的天下 */
export const sameWorld = (f: FacId, loc: string) => (SITE_SPHERE[loc] ?? 'han') === sphereOf(f) || !!TRIBE[f]?.sites.includes(loc);

const GRAND = new Map<FacId, Set<string>>();
const GRAND_MIN = 12;
/** 一国的大业：本土加上志在必得之地；太少的，把近旁的城也算进来。开局已经家大业大的，还有更远的路（quest） */
export function grandOf(f: FacId): Set<string> {
  const q = TRIBE[f].quest;
  if (!q) return aimsOf(f);
  let g = QUEST.get(f);
  if (!g) QUEST.set(f, (g = new Set([...aimsOf(f), ...q])));
  return g;
}
const QUEST = new Map<FacId, Set<string>>();
/** 电脑用兵的去处：本土加上志在必得之地 */
export function aimsOf(f: FacId): Set<string> {
  let g = GRAND.get(f);
  if (g) return g;
  const d = TRIBE[f];
  g = new Set([...d.sites, ...(d.want ?? [])]);
  for (const x of [...g]) if (SITES.find((s) => s.id === x)?.kind === undefined) g.delete(x);
  for (let q = [...g]; g.size < GRAND_MIN && q.length;) {
    const nq: string[] = [];
    for (const x of q) for (const n of neighbors(x)) if (!g.has(n) && g.size < GRAND_MIN && SITE_SPHERE[n] === d.sphere) { g.add(n); nq.push(n); }
    q = nq;
  }
  GRAND.set(f, g);
  return g;
}
/** 新登记的国家：从前按同名算过的大业作废 */
export const forgetGrand = (f: FacId) => { GRAND.delete(f); QUEST.delete(f); };
/** 大业要拿到几处：八成五，而且本土之外的也要有七成（share 随难度变） */
export const grandNeed = (f: FacId, share = 0.85) => { const g = grandOf(f).size, own = TRIBE[f].sites.length; return Math.max(Math.ceil(g * share), own + Math.ceil((g - own) * (share - 0.15))); };
/** 大业已成几处（附庸的也算） */
export function grandHave(st: GameState, f: FacId): number {
  const g = grandOf(f);
  let n = 0;
  for (const c of st.counties) if (g.has(c.id) && (c.owner === f || st.facs[c.owner]?.overlord === f)) n++;
  return n;
}
/** 这个人是不是远在另一片天下：语言不通，隔着几万里，招揽不来 */
export function outsider(f: FacId, ch: Character): boolean {
  const o = ch.loc ? HOME_TRIBE[ch.loc] : ch.hint;
  return o && TRIBE[o] ? strange(f, o) : isFar(f);
}
