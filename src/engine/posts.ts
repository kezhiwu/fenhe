// 差事：谁领兵、谁守郡、谁参谋、谁跟谁不和、谁算哪一派。任免从这里走，免得一人两职。
import { RIVALS } from '../data/people';
import { CLAN_ALIAS, type EstId, ORIGIN, surnameOf } from './estdata';
import { leaveOffice } from './office';
import { feudsOf } from './ties';
import type { Character, FacId, Faction, GameState } from './types';
import { char, countiesOf, county, facName, log, size } from './util';

/** 卸下这人身上的一切差事：领兵、守郡、参谋、官职 */
function freeUp(st: GameState, F: Faction | undefined, id: string) {
  for (const x of st.armies) if (x.gen === id) x.gen = undefined;
  for (const x of st.counties) if (x.governor === id) x.governor = undefined;
  if (F?.advisor === id) F.advisor = undefined;
  if (F?.steward === id) F.steward = undefined;
  leaveOffice(F, id);
}
export function setGovernor(st: GameState, cid: string, id: string | undefined) {
  const c = county(st, cid);
  if (id) freeUp(st, st.facs[c.owner], id);
  c.governor = id;
}
export function setGeneral(st: GameState, armyId: string, id: string | undefined) {
  const a = st.armies.find((x) => x.id === armyId);
  if (!a) return;
  if (id) freeUp(st, st.facs[a.fac], id);
  a.gen = id;
}
export function setAdvisor(st: GameState, f: FacId, slot: 'advisor' | 'steward', id: string | undefined) {
  const F = st.facs[f];
  if (id) freeUp(st, F, id);
  F[slot] = id;
}
/** 人物投奔另一方。若他是主将，带走军团（移到新主的最近郡） */
export function defect(st: GameState, id: string, to: FacId) {
  const ch = char(st, id);
  if (!ch) return;
  const from = ch.fac;
  ch.fac = to; ch.loyalty = 55; ch.titled = false;
  for (const c of st.counties) if (c.governor === id) c.governor = undefined;
  const F = st.facs[from];
  if (F?.advisor === id) F.advisor = undefined;
  if (F?.steward === id) F.steward = undefined;
  const a = st.armies.find((x) => x.gen === id);
  if (a) {
    a.fac = to; a.order = { k: 'hold' };
    const loc = county(st, a.loc);
    if (loc.owner !== to) {
      const own = countiesOf(st, to).sort((x, y) => Math.hypot(x.lon - loc.lon, x.lat - loc.lat) - Math.hypot(y.lon - loc.lon, y.lat - loc.lat))[0];
      if (own) a.loc = own.id; else st.armies = st.armies.filter((x) => x !== a);
    }
  }
  log(st, `${ch.name}离开${facName(st, from)}，投奔${facName(st, to)}${a ? `，带走 ${Math.round(size(a))} 营` : ''}`);
}
export const hasPost = (st: GameState, id: string) => st.armies.some((a) => a.gen === id) || st.counties.some((c) => c.governor === id) || Object.values(st.facs).some((F) => F.advisor === id || F.steward === id || F.ruler === id || Object.values(F.offices ?? {}).includes(id));
/** 与同僚不和：返回同在一家、史上不和的人 */
export function rivalsOf(st: GameState, ch: Character): Character[] {
  const out: Character[] = [];
  for (const [a, b] of RIVALS) {
    const o = a === ch.id ? b : b === ch.id ? a : null;
    if (!o || st.flags[`reconciled_${[a, b].sort().join('_')}`]) continue;
    const x = char(st, o);
    if (x && x.status === 'active' && x.fac === ch.fac && ch.fac !== 'none') out.push(x);
  }
  for (const x of feudsOf(st, ch)) if (!out.includes(x)) out.push(x); // 后来结下的怨
  return out;
}
/** 不和的两人里，没有官职或才能较低的一方心怀不满 */
export function rivalPenalty(st: GameState, ch: Character): { who: string; v: number } | null {
  for (const x of rivalsOf(st, ch)) {
    const me = hasPost(st, ch.id), him = hasPost(st, x.id);
    const low = me !== him ? !me : ch.lead + ch.war + ch.wit + ch.pol < x.lead + x.war + x.wit + x.pol;
    if (low) return { who: x.name, v: -8 };
  }
  return null;
}
export function isKin(st: GameState, ch: Character, rulerId: string): boolean {
  const R0 = char(st, rulerId);
  if (!R0 || R0.id === ch.id) return false;
  if (ch.father === R0.id || R0.father === ch.id || (!!ch.father && ch.father === R0.father)) return true;
  if (ch.inlaw === R0.id || ch.adopted === R0.id) return true;
  const a = surnameOf(ch.name), b = surnameOf(R0.name);
  return a === b || !!CLAN_ALIAS[b]?.includes(a);
}
/** 人物属于哪个集团：道门、主公宗亲姻亲、史有明文的出身，其余按文武才具推断 */
export function estateOf(st: GameState, ch: Character): EstId {
  const o = ORIGIN[ch.id];
  if (o === 'daomen') return o;
  const F = st.facs[ch.fac];
  if (F && F.ruler !== ch.id && isKin(st, ch, F.ruler)) return 'waiqi';
  if (o) return o;
  const civ = ch.pol + ch.wit, mil = ch.lead + ch.war;
  if (civ >= mil + 4) return ch.pol >= 11 || ch.wit >= 13 ? 'shizu' : 'haoqiang';
  if (ch.lead >= 10 || ch.war >= 12) return 'jiangmen';
  return 'haoqiang';
}
