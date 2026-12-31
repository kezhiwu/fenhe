// 人事：谁在哪家、身上担什么差事。换东家、下野、被擒都从这里走，旧差事随手卸干净，免得一人两职、人走了官印还挂着。
// 派谁领兵、守郡在 people/posts.ts。一家亡了，最后的手续也在这里（strikeOff）。
import type { Character, FacId, GameState } from '../core/types';
import { enemiesOf, stopWar } from '../core/util';
import { emptySeat, leaveOffice } from './office';
import { rivalGone } from './rival';
import { confirmAll } from './spoils';

/** 卸下身上的一切差事：领兵、守郡、参谋、主簿、官职、细作。人还在本家 */
export function relieve(st: GameState, id: string) {
  for (const a of st.armies) if (a.gen === id) a.gen = undefined;
  for (const c of st.counties) if (c.governor === id) c.governor = undefined;
  for (const F of Object.values(st.facs)) {
    if (F.advisor === id) F.advisor = undefined;
    if (F.steward === id) F.steward = undefined;
    if (F.guard === id) F.guard = undefined;
    for (const o in F.ring) if (F.ring[o].by === id) F.ring[o].by = undefined;
    leaveOffice(F, id);
  }
}
/** 人没了、走了，或坐上了主位：差事之外，嗣位也空出来；玩家自家空了官职，说一声 */
export function vacate(st: GameState, id: string) {
  for (const F of Object.values(st.facs)) { if (F.heir === id) F.heir = undefined; emptySeat(st, F, id); }
  relieve(st, id);
}
/** 入某家任职。忠诚不给就照旧 */
export function join(st: GameState, c: Character, f: FacId, loyalty = c.loyalty) {
  vacate(st, c.id);
  c.fac = f; c.status = 'active'; c.loc = undefined; c.captor = undefined; c.loyalty = loyalty;
}
/** 下野；loc 是流落在哪里 */
export function leave(st: GameState, c: Character, loc?: string) {
  vacate(st, c.id);
  c.fac = 'none'; c.status = 'free'; c.loc = loc; c.captor = undefined;
}
/** 被擒。名分上还是原来那家的人 */
export function seize(st: GameState, c: Character, by: FacId) {
  vacate(st, c.id);
  c.status = 'captive'; c.captor = by; c.capturedAt = st.turn;
}
/** 一家除名。地盘、兵马由叫它的人先分好，要跟着新主走的人也先改了归属；这里管余下的：没去处的人下野，盟约战事作罢，附庸、客军、俘虏、天子各有着落。
 *  heir：由谁承接，不给就是无人承接；free：附庸不归承接的人，各自自立；loc：余下的人流落在哪里 */
export function strikeOff(st: GameState, f: FacId, o: { heir?: FacId; free?: boolean; loc?: string } = {}) {
  const F = st.facs[f], heir = o.heir;
  confirmAll(st, f, heir);
  rivalGone(st, f, [...enemiesOf(st, f), ...(heir ? [heir] : [])]);
  F.alive = false; F.overlord = F.guest = F.offices = F.ring = F.guard = F.forged = F.rivals = F.vigor = F.bond = F.broke = undefined;
  for (const c of st.chars) {
    if (c.fac === f && c.status === 'active') leave(st, c, o.loc);
    else if (c.status === 'captive' && c.captor === f) {
      if (heir) c.captor = heir;
      else if (st.facs[c.fac]?.alive) { c.status = 'active'; c.captor = undefined; }
      else leave(st, c);
    }
  }
  for (const k of Object.keys(st.rels)) if (k.split('|').includes(f)) { stopWar(st.rels[k]); st.rels[k].ally = false; }
  for (const x of Object.values(st.facs)) {
    if (x.overlord === f) x.overlord = o.free ? undefined : heir;
    if (x.guest?.host === f) x.guest = undefined;
    if (x.ring) delete x.ring[f];
  }
  if (heir && st.flags.emperor === f) st.flags.emperor = heir;
}
