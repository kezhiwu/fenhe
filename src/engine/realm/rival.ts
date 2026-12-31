// 宿敌：每家认得至多三家。认定以后好感难回、不能结盟，打起来师出有名；开战、得胜、得地、使其谢罪都长声势（world/rival.ts）。
// 对手势衰、灭亡，或与本方有了盟约、主从之分，自然除名。
import { sphereOf, strange } from '../../data/tribes';
import { RIVAL } from '../core/rules';
import type { BattleReport, FacId, GameState } from '../core/types';
import { hz } from '../core/units';
import { alliesOf, char, facName, log, rel } from '../core/util';
import { tellWorld } from '../world/evkit';
import { apart, borders, isTribe, power } from '../world/facts';
import { cheer, isRival, poise, rivalRealms, unrival } from '../world/rival';
import { realmy } from '../world/spheres';
import { bound } from '../world/wary';

/** 谈不上宿敌的几家：朝廷、叛军、塞外部族、远在天边的 */
export function neverRival(st: GameState, a: FacId, b: FacId): string | null {
  const B = st.facs[b];
  if (a === b || !B?.alive) return '无效目标';
  if (B.court) return '朝廷不可为敌';
  if (B.overlord === a || st.facs[a].overlord === b) return '两家有主从之分';
  if (B.rebel || (isTribe(b) && !realmy(b))) return '其众聚散无常，不足为敌';
  return apart(st, a, b) || (sphereOf(a) !== sphereOf(b) && !borders(st, a, b)) || (strange(a, b) && !borders(st, a, b)) ? '相距过远' : null;
}
/** a 不能把 b 认作宿敌的缘故；slots 传 false 就不管名额满没满 */
export function whyNotRival(st: GameState, a: FacId, b: FacId, slots = true): string | null {
  const A = st.facs[a], B = st.facs[b], never = neverRival(st, a, b);
  if (never) return never;
  if (isRival(st, a, b)) return '已是宿敌';
  if (bound(st, a, b)) return '两家有盟约或主从之分';
  if (A.overlord) return '依附他人期间不能自定宿敌';
  if (B.overlord) return `对方依附于${facName(st, B.overlord)}`;
  if (power(st, b) < power(st, a) * RIVAL.weak) return '军力不及本方四成，不足为敌';
  return slots && rivalRealms(st, a).length >= RIVAL.most ? `至多认定${hz(RIVAL.most)}家宿敌` : null;
}
/** 可以认作宿敌的各家：强的、挨着的在前 */
export const rivalPicks = (st: GameState, a: FacId): FacId[] => Object.keys(st.facs).filter((b) => !whyNotRival(st, a, b, false))
  .map((b) => ({ b, v: power(st, b) * (borders(st, a, b) ? 1.5 : 1) })).sort((x, y) => y.v - x.v).map((x) => x.b);
/** 认定宿敌。quiet：开局时排定的，不必声张 */
export function nameRival(st: GameState, a: FacId, b: FacId, quiet = false): boolean {
  if (whyNotRival(st, a, b)) return false;
  const A = st.facs[a], r = rel(st, a, b);
  (A.rivals ??= []).push({ f: b, at: st.turn });
  if (quiet) return true;
  r.opinion = Math.max(-100, r.opinion - RIVAL.sour);
  log(st, `${A.name}视${facName(st, b)}为宿敌`);
  if (b === st.player) tellWorld(st, `${A.name}视本方为宿敌`, `${A.name}认定本方为宿敌。此后两家好感难以恢复，不能结盟，${A.name}向本方宣战不损大义。`, char(st, A.ruler)?.name, [], false);
  return true;
}
/** 还没满五年就改换主意，要折名望 */
export const dropFame = (st: GameState, a: FacId, b: FacId) => { const x = st.facs[a].rivals?.find((r) => r.f === b); return x && st.turn - x.at < RIVAL.keep ? RIVAL.fame : 0; };
export function dropRival(st: GameState, a: FacId, b: FacId): boolean {
  const F = st.facs[a], k = dropFame(st, a, b);
  if (!isRival(st, a, b) || F.prestige < k) return false;
  F.prestige -= k;
  F.rivals = F.rivals!.filter((x) => x.f !== b);
  if (!F.rivals.length) F.rivals = undefined;
  log(st, `${F.name}不再以${facName(st, b)}为宿敌`);
  return true;
}
/** 向宿敌开战：声势见长，两年之内只算一回 */
export function strike(st: GameState, a: FacId, b: FacId) {
  const x = st.facs[a].rivals?.find((r) => r.f === b);
  if (!x || st.turn - (x.hit ?? -99) < RIVAL.again) return;
  x.hit = st.turn;
  cheer(st, a, RIVAL.war);
}
/** b 向 a 谢罪 */
export function humble(st: GameState, a: FacId, b: FacId) {
  const B = st.facs[b];
  B.prestige = Math.max(0, B.prestige - RIVAL.shame);
  cheer(st, b, -RIVAL.humble);
  cheer(st, a, RIVAL.humble);
}
/** 两家的盟友、宿敌对结盟意愿的影响：同仇的愿结好，与宿敌为盟的不愿 */
export function sideOf(st: GameState, ai: FacId, other: FacId): number {
  const mine = rivalRealms(st, ai);
  if (!mine.length) return 0;
  const pals = alliesOf(st, other);
  return (mine.some((x) => isRival(st, other, x)) ? RIVAL.common : 0) - (mine.some((x) => pals.includes(x)) ? RIVAL.side : 0);
}

/** 每季：这一季对宿敌的胜负折成声势；势衰的、结了盟的除名；其余向底子消长 */
export function rivalTick(st: GameState, battles: BattleReport[]) {
  const got = new Map<FacId, number>(), add = (f: FacId, v: number) => got.set(f, (got.get(f) ?? 0) + v);
  for (const b of battles) {
    const [w, l] = b.d > 0 ? [b.att.fac, b.def.fac] : [b.def.fac, b.att.fac];
    if (isRival(st, w, l)) add(w, RIVAL.win);
    if (isRival(st, l, w)) add(l, -RIVAL.win);
  }
  for (const F of Object.values(st.facs)) {
    if (!F.alive) continue;
    const v = got.get(F.id) ?? 0, now = F.vigor ?? 0, base = poise(st, F.id);
    if (v) cheer(st, F.id, Math.max(-RIVAL.winMost, Math.min(RIVAL.winMost, v)));
    if (now !== base) cheer(st, F.id, now > base ? -Math.min(RIVAL.fade, now - base) : Math.min(RIVAL.fade, base - now));
    for (const x of [...(F.rivals ?? [])]) {
      const o = x.f, T = st.facs[o];
      if (!T?.alive || bound(st, F.id, o) || F.overlord || T.overlord) { unrival(st, F.id, o); continue; }
      if (power(st, o) >= power(st, F.id) * RIVAL.gone) continue;
      F.rivals = F.rivals!.filter((y) => y !== x);
      if (st.turn - x.at >= RIVAL.again) cheer(st, F.id, RIVAL.wane);
      log(st, `${T.name}势衰，${F.name}不再以之为宿敌`);
    }
    if (F.rivals && !F.rivals.length) F.rivals = undefined;
  }
}
