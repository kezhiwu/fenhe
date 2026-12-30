// 攻城：围在城下的兵，十天打一阵；不打的日子养士气。
import { keepArmies, moveArmy } from '../core/armies';
import type { Beat } from '../core/beat';
import { stale } from '../core/memo';
import { RULES as R } from '../core/rules';
import type { Army, BattleReport, GameState } from '../core/types';
import { atWar, county, facName, size } from '../core/util';
import { atGate, canEnter, grave, nameOf, onRoad, stormToday, XUN } from '../world/field';
import { hash } from '../world/map';
import { mod } from '../world/mods';
import { battleAt } from './war';

/** 十天一阵，抵得上原来一季的几分之几；头一阵（开过军议的）算得重些 */
const PACE = { xun: 0.11, first: 0.3 };

/** 攻城：今天轮到哪几座城，围在城下的就打一阵 */
export function rounds(st: GameState, beat: Beat, tac: boolean) {
  const by = new Map<string, Army[]>(), held = new Set<string>(); // held：正被围着的城
  for (const a of st.armies) {
    if (!atGate(a)) continue;
    const to = a.leg!.to;
    held.add(to);
    if (!stormToday(st, to)) continue;
    const how = canEnter(st, a, to);
    if (how === 'attack' && size(a) >= 0.3 && a.morale >= 15) { by.set(to, [...(by.get(to) ?? []), a]); continue; }
    if (how === 'move') { moveArmy(st, a, to); a.leg = undefined; }
    a.order = { k: 'hold' }; // 打不下去了，退兵
    beat.changed = true;
    if (a.fac === st.player && how === 'attack') beat.notes.push({ k: 'halt', stop: 1, at: a.loc, text: `${nameOf(st, a)}士气已尽，撤围而还` });
  }
  if (by.size) stale(st);
  const rep: BattleReport[] = [];
  for (const t of [...by.keys()].sort()) {
    const c = county(st, t), was = c.owner;
    const atk = by.get(t)!.filter((a) => st.armies.includes(a) && atGate(a) && (c.owner === 'none' || atWar(st, a.fac, c.owner)));
    if (!atk.length) continue;
    const first = tac && !!st.tactics?.[t];
    const n0 = rep.length;
    battleAt(st, c, atk, rep, first, first ? PACE.first : PACE.xun);
    const b = rep[n0];
    if (b?.tac) (beat.tac ??= []).push(b);
    if (!b?.captured) continue;
    beat.changed = true;
    const me = st.player;
    if (was === me) beat.notes.push({ k: 'lost', stop: grave(st, c) ? 2 : 1, at: t, text: `${c.name}失守，${facName(st, b.att.fac)}入城` });
    else if (b.att.fac === me) beat.notes.push({ k: 'won', stop: 1, at: t, text: `攻克${c.name}` });
  }
  st.tactics = undefined;
  // 城破之后，两边的人都不在原来那条路上了
  for (const a of st.armies) if (a.leg && a.leg.from !== a.loc) a.leg = undefined;
  for (const c of st.counties) if (c.siege && !by.has(c.id) && stormToday(st, c.id)) { c.siege.p -= 0.25 * PACE.xun; if (c.siege.p <= 0) { c.siege = undefined; beat.changed = true; } }
  if (st.armies.some((a) => size(a) < 0.15)) keepArmies(st, (a) => size(a) >= 0.15);
  // 歇着的兵十天养一回士气，也各有各的日子；正打着的、被围着的养不成
  for (const a of st.armies) {
    if (!restToday(st, a.id) || atGate(a) || (held.has(a.loc) && !onRoad(a))) continue;
    const regen = (R.moraleRegen + mod(st, st.facs[a.fac], 'moraleRegen')) * PACE.xun;
    const home = county(st, a.loc)?.owner === a.fac && !onRoad(a);
    a.morale = Math.min(100, a.morale + (home ? regen : regen / 2));
  }
  beat.rounds.push(...rep);
  for (const b of rep) tallyFight(st, b);
}
const restToday = (st: GameState, id: string) => st.day % XUN === Math.floor(hash(id + 'rest') * XUN);
/** 同一处、同一家的几阵并成一条，季报里才不会一城九行 */
function tallyFight(st: GameState, b: BattleReport) {
  const L = (st.fights ??= []);
  const i = L.findIndex((x) => x.county === b.county && x.att.fac === b.att.fac && !x.captured);
  if (i < 0) { L.push(b); return; }
  const o = L[i];
  L[i] = { ...b, att: { ...b.att, n: o.att.n, loss: o.att.loss + b.att.loss }, def: { ...b.def, n: o.def.n, loss: o.def.loss + b.def.loss }, tac: b.tac ?? o.tac };
}
