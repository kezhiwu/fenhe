// 差事：谁领兵、谁守郡、谁参谋、谁跟谁不和、谁算哪一派。任免从这里走，免得一人两职。
import type { OfficeDef } from '../../data/offices';
import { RIVALS } from '../../data/people';
import { armyById, dropArmy, giveArmy, moveArmy } from '../core/armies';
import { CLAN_ALIAS, type EstId, ORIGIN, surnameOf } from '../core/estdata';
import { dropMods } from '../core/memo';
import type { Character, FacId, GameState } from '../core/types';
import { char, countiesOf, county, facName, idleOf, log, size, topBy } from '../core/util';
import { holderOf, OFFICE, officesSet } from '../world/office';
import { join, relieve } from '../world/staff';
import { feudsOf } from './ties';

export function setGovernor(st: GameState, cid: string, id: string | undefined) {
  const c = county(st, cid);
  if (id) relieve(st, id);
  c.governor = id;
}
export function setGeneral(st: GameState, armyId: string, id: string | undefined) {
  const a = armyById(st, armyId);
  if (!a) return;
  if (id) relieve(st, id);
  a.gen = id;
}
export function setAdvisor(st: GameState, f: FacId, slot: 'advisor' | 'steward', id: string | undefined) {
  const F = st.facs[f];
  if (id) relieve(st, id);
  F[slot] = id;
}
export function setOffice(st: GameState, f: FacId, slot: string, id: string | undefined) {
  const F = st.facs[f], old = holderOf(st, F, slot);
  if (old?.id === id) return;
  const O = (F.offices ??= {});
  if (old) old.loyalty = Math.max(0, old.loyalty - OFFICE.take);
  delete O[slot];
  const c = char(st, id);
  if (c && c.fac === f && c.status === 'active' && c.id !== F.ruler) {
    relieve(st, c.id);
    O[slot] = c.id;
    // 上任欢喜一回；反复调来调去就不灵了
    const k = `of_${c.id}`;
    if (st.turn - Number(st.flags[k] ?? -99) >= 12) { c.loyalty = Math.min(100, c.loyalty + OFFICE.give); st.flags[k] = st.turn; }
  }
  dropMods(F);
}
/** 从赋闲的人里挑合适的补缺；min 是起码的本事 */
export function fillOffices(st: GameState, f: FacId, min = OFFICE.ai, spare = 0): number {
  const F = st.facs[f];
  // 能独当一面的将才留着带兵
  const fit = (c: Character, d: OfficeDef) => c[d.by] - (d.by === 'lead' || d.by === 'war' ? Math.max(0, c.lead - 14) * 2 : 0);
  let n = 0, pool: Character[] | null = null;
  for (const d of officesSet(st, F)) {
    if (holderOf(st, F, d.id)) continue;
    pool ??= idleOf(st, f);
    if (pool.length <= spare) break;
    const c: Character | undefined = topBy(pool, (x) => fit(x, d));
    if (!c || c[d.by] < min) continue;
    setOffice(st, f, d.id, c.id); n++;
    pool = pool.filter((x) => x !== c);
  }
  return n;
}
/** 人物投奔另一方。若他是主将，带走军团（移到新主的最近郡）。quiet：由叫它的人来说 */
export function defect(st: GameState, id: string, to: FacId, quiet = false) {
  const ch = char(st, id);
  if (!ch) return;
  const from = ch.fac, a = st.armies.find((x) => x.gen === id);
  join(st, ch, to, 55);
  ch.titled = false;
  if (a) {
    giveArmy(st, a, to); a.order = { k: 'hold' }; a.gen = id;
    const loc = county(st, a.loc);
    if (loc.owner !== to) {
      const own = countiesOf(st, to).sort((x, y) => Math.hypot(x.lon - loc.lon, x.lat - loc.lat) - Math.hypot(y.lon - loc.lon, y.lat - loc.lat))[0];
      if (own) moveArmy(st, a, own.id); else dropArmy(st, a);
    }
  }
  if (!quiet) log(st, `${ch.name}离开${facName(st, from)}，投奔${facName(st, to)}${a ? `，带走 ${Math.round(size(a))} 营` : ''}`);
}
const hasPost = (st: GameState, id: string) => st.armies.some((a) => a.gen === id) || st.counties.some((c) => c.governor === id) || Object.values(st.facs).some((F) => F.advisor === id || F.steward === id || F.ruler === id || Object.values(F.offices ?? {}).includes(id));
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
