// 宿敌与声势：谁把谁认作宿敌，压过宿敌得来的声势怎么增减。认定、除名和每季的消长在 realm/rival.ts，好处折进 world/mods.ts。
import { dropMods } from '../core/memo';
import { RIVAL } from '../core/rules';
import type { County, FacId, GameState } from '../core/types';
import { chiefOf, worth } from '../core/util';

/** a 把 b 认作宿敌 */
export const isRival = (st: GameState, a: FacId, b: FacId): boolean => !!st.facs[a]?.rivals?.some((x) => x.f === b);
/** 两家之间，有一方把对方认作宿敌 */
export const rivalry = (st: GameState, a: FacId, b: FacId) => isRival(st, a, b) || isRival(st, b, a);
export const rivalRealms = (st: GameState, f: FacId): FacId[] => (st.facs[f]?.rivals ?? []).map((x) => x.f);
/** 哪几家把 f 认作宿敌 */
export const rivaledBy = (st: GameState, f: FacId): FacId[] => Object.values(st.facs).filter((F) => F.alive && isRival(st, F.id, f)).map((F) => F.id);
/** 声势的底子：每有一家宿敌添几分 */
export const poise = (st: GameState, f: FacId) => (st.facs[f]?.rivals?.length ?? 0) * RIVAL.base;

/** 声势增减 */
export function cheer(st: GameState, f: FacId, v: number) {
  const F = st.facs[f];
  if (!F?.alive || !v) return;
  const x = Math.max(0, Math.min(100, (F.vigor ?? 0) + v));
  F.vigor = x < 0.5 ? undefined : x;
  dropMods(F);
}
/** 得了宿敌的地方，声势见长；丢了的一方，声势见消。附庸得失都记在宗主账上 */
export function gloat(st: GameState, f: FacId, gains: { c: County; from: FacId }[]) {
  const boss = chiefOf(st, f);
  for (const g of gains) {
    const o = chiefOf(st, g.from), v = worth(g.c) * RIVAL.land;
    if (o === 'none' || o === boss) continue;
    if (isRival(st, boss, o)) cheer(st, boss, v);
    if (isRival(st, o, boss)) cheer(st, o, -v);
  }
}
/** 两家不再是宿敌 */
export function unrival(st: GameState, a: FacId, b: FacId) {
  for (const [x, y] of [[a, b], [b, a]]) { const F = st.facs[x]; if (F?.rivals && isRival(st, x, y)) { F.rivals = F.rivals.filter((r) => r.f !== y); if (!F.rivals.length) F.rivals = undefined; } }
}
/** 一家亡了：把它认作宿敌的各家除其名；灭它的、正与它交战的，声势大振 */
export function rivalGone(st: GameState, f: FacId, by: FacId[]) {
  for (const o of rivaledBy(st, f)) { if (by.includes(o)) cheer(st, o, RIVAL.fall); unrival(st, o, f); }
}
