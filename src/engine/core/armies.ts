// 兵马的名册：有哪些军团、各归谁家、驻在哪里。
// 添一支、散一支、换地方、换主人，只走这里的几道门（Army.loc、Army.fac、GameState.armies 在类型上是只读的，别处直接改会编译不过）。
// 名册按地方、按势力编好了索引，查一地有几支兵不必把天下的军团从头数一遍。
import type { Army, FacId, GameState } from './types';

interface Roll { at: Map<string, Army[]>; of: Map<FacId, Army[]> }
/** 钥匙是名单本身：名单换了、动了，旧索引就作废 */
const ROLL = new WeakMap<readonly Army[], Roll>();
function roll(st: GameState): Roll {
  let r = ROLL.get(st.armies);
  if (r) return r;
  r = { at: new Map(), of: new Map() };
  for (const a of st.armies) {
    const x = r.at.get(a.loc), y = r.of.get(a.fac);
    if (x) x.push(a); else r.at.set(a.loc, [a]);
    if (y) y.push(a); else r.of.set(a.fac, [a]);
  }
  ROLL.set(st.armies, r);
  return r;
}
/** 编号另编一本：换地方、换主人都不动它，只有添减才重编 */
const IDS = new WeakMap<readonly Army[], Map<string, Army>>();
/** 按编号找一支军团 */
export function armyById(st: GameState, id: string | undefined): Army | undefined {
  let m = IDS.get(st.armies);
  if (!m) IDS.set(st.armies, (m = new Map(st.armies.map((a) => [a.id, a]))));
  return id === undefined ? undefined : m.get(id);
}
/** 一家的各军。给的是副本，随便排序、删减 */
export const armiesOf = (st: GameState, f: FacId): Army[] => roll(st).of.get(f)?.slice() ?? [];
/** 一地的各军，不分谁家的。也是副本 */
export const armiesAt = (st: GameState, loc: string): Army[] => roll(st).at.get(loc)?.slice() ?? [];

type Open = { -readonly [K in keyof Army]: Army[K] };
const list = (st: GameState, L: readonly Army[]) => { (st as { armies: readonly Army[] }).armies = L; };
/** 换到另一处驻扎 */
export function moveArmy(st: GameState, a: Army, loc: string) { (a as Open).loc = loc; ROLL.delete(st.armies); }
/** 改归另一家 */
export function giveArmy(st: GameState, a: Army, to: FacId) { (a as Open).fac = to; ROLL.delete(st.armies); }
/** 新添一支 */
export function addArmy(st: GameState, a: Army) { (st.armies as Army[]).push(a); ROLL.delete(st.armies); IDS.delete(st.armies); }
/** 散去一支 */
export function dropArmy(st: GameState, a: Army) { list(st, st.armies.filter((x) => x !== a)); }
/** 只留下合条件的，其余的都散了 */
export function keepArmies(st: GameState, keep: (a: Army) => boolean) { list(st, st.armies.filter(keep)); }
