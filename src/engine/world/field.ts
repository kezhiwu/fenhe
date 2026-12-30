// 军中的查问：能不能走、守兵多少、征一营要多少。只读不写；行军攻城见 war.ts。
import { HOME_TRIBE } from '../../data/tribes';
import { UNITS } from '../core/content';
import { RULES as R } from '../core/rules';
import type { Army, County, FacId, GameState, UnitType } from '../core/types';
import { allied, atWar, canPass, char, county } from '../core/util';
import { hash, neighbors } from './map';
import { mod } from './mods';

/** 征兵：在自己的郡征一营 */
export function recruitCost(st: GameState, f: FacId, u: UnitType) {
  const F = st.facs[f];
  const d = UNITS[u];
  return { coin: Math.round(d.coin * Math.max(0.3, 1 + mod(st, F, 'recruit'))), man: 1, iron: d.iron, horse: d.horse };
}
export function recruitLimit(c: County) { return R.recruitPerCounty + (c.blds.barracks ?? 0); }
export function canEnter(st: GameState, a: Army, to: string): 'move' | 'attack' | null {
  if (!neighbors(a.loc).includes(to)) return null;
  const c = county(st, to);
  if (c.owner === a.fac || allied(st, a.fac, c.owner)) return 'move';
  if (c.owner === 'none' || atWar(st, a.fac, c.owner)) return 'attack';
  return canPass(st, a.fac, c.owner) ? 'move' : null;
}
/** 日历制：兵已到城下，正围着打 */
export const atGate = (a: Army) => a.order.k === 'attack' && !!a.leg && a.leg.to === a.order.to && a.leg.p >= a.leg.need;
/** 一旬 */
export const XUN = 10;
/** 攻城十天一阵。各城有各城的日子，天下的仗不都挤在同一天打 */
const siegeDay = (id: string) => Math.floor(hash(id + 'siege') * XUN);
export const stormToday = (st: GameState, id: string) => st.day % XUN === siegeDay(id);
/** 离下一阵还有几天，0 是今天 */
export const nextStorm = (st: GameState, id: string) => (siegeDay(id) - (st.day % XUN) + XUN) % XUN;
/** 日历制：人已经离城上路（围在城下的也算），不能算作守军 */
export const onRoad = (a: Army) => !!a.leg && a.leg.p > 0;
export function garrison(st: GameState, c: County) {
  const f = st.facs[c.owner];
  let n = R.garrisonBase + c.pop * R.garrisonPerPop + (c.blds.walls ?? 0) * R.garrisonPerWall;
  if (f && f.capital === c.id) n += R.garrisonCapital;
  if (c.kind === 'pass') n += 1.5;
  if (c.kind === 'fort') n += 1;
  if (c.kind === 'tribe' && HOME_TRIBE[c.id] === c.owner) n = Math.max(n, 2.5 + c.pop * 0.8 + (f?.capital === c.id ? 1.5 : 0)); // 部众守自家山谷，人人皆兵
  if (c.owner === 'none') n = c.kind === 'tribe' ? 3 + c.pop : 1 + c.pop * 0.3;
  if (f?.rebel) n *= 0.5; // 叛军守不住城
  if (f) n *= 1 + mod(st, f, 'garrison');
  return n;
}
/** 领兵的人怎么称呼；没有主将的叫一支军团 */
export const nameOf = (st: GameState, a: Army) => char(st, a.gen)?.name ?? '一支军团';
/** 要紧的地方：郡治、关隘、治所。这些地方被围、丢了才停下来，边上的小城只报一声 */
export const grave = (st: GameState, c: County) => c.kind === 'seat' || c.kind === 'pass' || st.facs[st.player]?.capital === c.id;
