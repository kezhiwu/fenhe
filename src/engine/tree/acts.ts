// 任务的效果落到天下时怎么做：增兵、来人、迁都、改号、立嗣、离析……words.ts 把文字读成这里的动作。
import { CORPS } from '../../data/corps';
import { SITE_BY_ID, SITES } from '../../data/sites';
import { armiesOf } from '../core/armies';
import { TECH } from '../core/content';
import { dropMods } from '../core/memo';
import { refreshName } from '../core/names';
import { WONDER } from '../core/tradedata';
import type { Army, BldId, County, FacId, GameState, UnitType } from '../core/types';
import { char, countiesOf, county, facName, log, rand, scaleArmy, size, yearOf } from '../core/util';
import { moveChar } from '../world/evkit';
import { isKin } from '../world/family';
import { NAMES } from '../world/goals';
import { setOwner } from '../world/land';
import { outsider, realmy } from '../world/spheres';
import { join } from '../world/staff';
import { finishWonder, wonderAt } from '../econ/trade';
import { debut, genChar, promote } from '../people/life';
import { revolt, spawnArmy, transfer } from '../realm/factions';
import { breakFree } from '../realm/liege';
import { giveChar } from './missions';
import { crown } from './reward';

export const cap = (v: number, hi = 100) => Math.max(0, Math.min(hi, v));
export const homeOf = (st: GameState, f: FacId) => { const F = st.facs[f]; return county(st, F.capital)?.owner === f ? F.capital : countiesOf(st, f)[0]?.id; };
/** 新军开到治所，编进那里最大的一支；没有就自成一军 */
export function reinforce(st: GameState, f: FacId, u: UnitType, n: number, corps?: string): Army | null {
  const at = homeOf(st, f) ?? armiesOf(st, f)[0]?.loc; // 还没有城的，编进随身的那一支
  if (!at) return null;
  const a = armiesOf(st, f).filter((x) => x.loc === at && !x.aux && !x.leg).sort((x, y) => size(y) - size(x))[0] ?? spawnArmy(st, f, at, 0, 0, 0, undefined, 80);
  a.morale = (a.morale * size(a) + 82 * n) / (size(a) + n);
  a[u] += n;
  if (corps) { const o = a.corps?.find((x) => x.id === corps); if (o) o.n += n; else (a.corps ??= []).push({ id: corps, n }); }
  return a;
}
export const unlock = (st: GameState, f: FacId, corps: string) => { st.flags[`corps_${corps}_${f}`] = 1; };
export const corpsNamed = (name: string) => CORPS.find((x) => x.name === name);
/** 任务里写明来投的人：在别家当差的也会来，只有那家的主公、至亲和结义兄弟请不动 */
function fetch(st: GameState, f: FacId, id: string): string | null {
  const c = char(st, id), O = c && st.facs[c.fac];
  if (c?.status === 'home') { // 女子受聘任职，与旧家就此分开
    if (c.fac === f) { c.status = 'active'; return c.name; }
    if (O?.alive && O.ruler === c.spouse) return null;
    c.spouse = undefined; c.rank = undefined; join(st, c, f, 70);
    return c.name;
  }
  if (!c || c.status !== 'active' || c.fac === f || !O?.alive) { if (c?.status === 'captive' && c.captor === f) { moveChar(st, id, f); c.loyalty = 65; return c.name; } return giveChar(st, f, id); }
  if (O.ruler === id || isKin(st, c, O.ruler) || c.sworn === O.ruler) return null;
  moveChar(st, id, f); c.loyalty = 70;
  return c.name;
}
/** 人来投：带得来的带来，来不了的另有补偿 */
export function come(st: GameState, f: FacId, ids: string[], note: string[]) {
  const F = st.facs[f];
  for (const id of ids) {
    const c = char(st, id), n = f === st.player ? fetch(st, f, id) : c?.fac === st.player ? null : giveChar(st, f, id);
    if (n) note.push(`${n}前来任职。`);
    else if (!(c?.fac === f && c.status === 'active')) { F.prestige += 5; note.push(`${NAMES[id] ?? id}未能前来，名望 +50。`); }
  }
}
export function wise(st: GameState, f: FacId, n: number, note: string[]) {
  for (let i = 0; i < n; i++) {
    let c = st.chars.filter((x) => x.status === 'free' && !outsider(f, x)).sort((a, b) => b.pol + b.wit + b.lead - a.pol - a.wit - a.lead)[0];
    if (!c) { c = genChar(st, f, { age: 26 + ((st.turn * 7 + i * 5) % 14) }); c.wit = Math.min(18, c.wit + 3); c.pol = Math.min(18, c.pol + 3); c.note = realmy(f) ? '应召而来' : '寒门'; }
    join(st, c, f, 70);
    note.push(`${c.name}前来任职。`);
  }
}
/** 召来一位在别家任职而心不安的文士 */
export function lure(st: GameState, f: FacId, note: string[]) {
  const c = st.chars.filter((x) => x.status === 'active' && x.fac !== f && x.fac !== 'none' && !outsider(f, x) && st.facs[x.fac]?.alive && st.facs[x.fac].ruler !== x.id && x.wit + x.pol >= 22 && x.loyalty < 88 && !st.armies.some((a) => a.gen === x.id))
    .sort((a, b) => b.wit + b.pol - b.loyalty / 6 - (a.wit + a.pol - a.loyalty / 6))[0];
  if (!c) { wise(st, f, 1, note); return; }
  const from = facName(st, c.fac);
  moveChar(st, c.id, f); c.loyalty = 72;
  note.push(`${c.name}离开${from}，前来任职。`);
}
/** 折兵：主力是最大的一支 */
export const hitArmies = (st: GameState, f: FacId, which: string, pct: number) => {
  const L = armiesOf(st, f).sort((a, b) => size(b) - size(a));
  for (const a of which === '主力' ? L.slice(0, 1) : L) scaleArmy(a, Math.max(0, 1 + pct / 100));
};
/** 增减人口：n 以十万口计，先从大城摊起 */
export function people(st: GameState, f: FacId, n: number, ok: (c: County) => boolean) {
  const L = countiesOf(st, f).filter((c) => (c.kind === 'seat' || c.kind === 'tribe' || c.kind === 'xian') && ok(c)).sort((a, b) => b.pop - a.pop).slice(0, 8);
  for (const c of L) c.pop = Math.max(0.5, c.pop + n / L.length);
}
/** 民心最低的几处脱离治下 */
export function riot(st: GameState, f: FacId, n: number, note: string[], ok: (c: County) => boolean = () => true) {
  const home = homeOf(st, f), L = countiesOf(st, f).filter((c) => c.id !== home && c.kind !== 'pass' && c.kind !== 'fort' && ok(c)).sort((a, b) => a.order - b.order).slice(0, n);
  for (const c of L) { setOwner(st, c, 'none'); c.governor = undefined; c.siege = undefined; c.queue = []; c.order = 40; c.captured = st.turn; }
  if (L.length) { const t = `${L.map((c) => c.name).join('、')}发生叛乱，脱离${st.facs[f].name}`; log(st, t); note.push(`${t}。`); }
}
export function moveCapital(st: GameState, f: FacId, id: string) {
  if (county(st, id)?.owner !== f || st.facs[f].capital === id) return;
  st.facs[f].capital = id;
  if (st.flags.emperor === f) st.flags.emperorAt = id;
  log(st, `${st.facs[f].name}迁都${county(st, id).name}`);
}
/** 位阶至少到这一级；已在其上的不动 */
export function setRank(st: GameState, f: FacId, to: number) {
  const F = st.facs[f];
  if (F.overlord) breakFree(st, f);
  while (F.rank < to) promote(st, f);
}
export function setState(st: GameState, f: FacId, name: string) { const F = st.facs[f]; F.title = name; refreshName(st, F); log(st, `${char(st, F.ruler)?.name ?? ''}定国号为${name}`); }
export function setHeir(st: GameState, f: FacId, id: string, note: string[]) {
  const c = char(st, id);
  if (!c || c.status === 'dead') { note.push(`${NAMES[id] ?? id}已不在世，储位未定。`); return; }
  if (c.status === 'unborn' && yearOf(st.turn) >= c.born) debut(st, c);
  if (c.fac !== f) { if (c.status === 'free' || c.status === 'active') join(st, c, f); else c.fac = f; }
  st.facs[f].heir = id;
}
export function takeThrone(st: GameState, f: FacId, id: string, note: string[]) {
  const c = char(st, id);
  if (!c || c.status === 'dead' || (c.status === 'unborn' && yearOf(st.turn) - c.born < 12)) { note.push(`${NAMES[id] ?? id}未能继位。`); return; }
  crown(st, f, id);
}
/** 某人率部自立 */
export function splitOff(st: GameState, f: FacId, id: string, n: number, note: string[]) {
  const c = char(st, id);
  if (!c || c.status !== 'active' || c.fac !== f || st.facs[f].ruler === id) return;
  const x = revolt(st, f, id, n);
  if (x) note.push(`${c.name}据${county(st, st.facs[x].capital).name}自立。`);
  else { moveChar(st, id, 'free', homeOf(st, f)); note.push(`${c.name}离去。`); }
}
/** 对方的土地交过来；已经不在对方手里的不算 */
export function cede(st: GameState, from: FacId, to: FacId, ids: string[]) {
  for (const id of ids) { const c = county(st, id); if (c.owner === from || (c.owner !== to && st.facs[c.owner]?.overlord === from)) if (st.facs[c.owner]?.capital !== id) transfer(st, id, to); }
}
export function drop(st: GameState, f: FacId, ids: string[]) {
  for (const id of ids) { const c = county(st, id); if (c.owner === f && st.facs[f].capital !== id) { transfer(st, id, 'none'); c.core = 'none'; } }
}
/** 在最大的几座还没有的城里添建 */
export function build(st: GameState, f: FacId, b: BldId, n: number) {
  const L = countiesOf(st, f).filter((c) => (c.blds[b] ?? 0) < 1 && c.kind !== 'pass' && c.kind !== 'fort').sort((x, y) => y.pop - x.pop).slice(0, n);
  for (const c of L) c.blds[b] = (c.blds[b] ?? 0) + 1;
  dropMods(st.facs[f]);
}
export function wonder(st: GameState, f: FacId, w: string, note: string[]) {
  const W = WONDER[w];
  if (!W || (!W.ancient && wonderAt(st, w))) return;
  const site = W.site === '@capital' ? homeOf(st, f) : W.site, c = site ? county(st, site) : undefined;
  if (c?.owner === f) finishWonder(st, c, w); else note.push(`${SITE_BY_ID.get(W.site)?.name ?? '该地'}不在境内，${W.name}未能动工。`);
}
export function teach(st: GameState, f: FacId, id: string) {
  const F = st.facs[f];
  if (!TECH[id] || F.techs.includes(id)) return;
  F.techs.push(id);
  if (F.research === id) { F.research = null; F.sci = 0; }
  dropMods(F);
}
/** 天子迁到治所，由这一家奉养 */
export function seatEmperor(st: GameState, f: FacId) { st.flags.emperor = f; st.flags.emperorAt = homeOf(st, f) ?? st.facs[f].capital; }
/** 与四邻的关系一并改动 */
export function allRels(st: GameState, f: FacId, v: number) { for (const k of Object.keys(st.rels)) { const [a, b] = k.split('|'); if (a === f || b === f) st.rels[k].opinion = Math.max(-100, Math.min(100, st.rels[k].opinion + v)); } }
export const lucky = (st: GameState, tenth: number) => rand(st) < tenth / 10;
export const zhouSites = (z: string) => { const L = SITES.filter((x) => x.zhou === z), s = L.filter((x) => x.kind === 'seat'); return (s.length ? s : L).map((x) => x.id); };
