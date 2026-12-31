// 眼线：一家在别国经营的细作有多深（0 到 100）。这里只管查问；怎么派、怎么长、拿来办什么事，看 realm/spy.ts。
// 深到二十，看得见对方的兵马；越深，围城越快、计策越容易成。
import { SPY } from '../core/rules';
import type { FacId, GameState, Ring } from '../core/types';

/** 门客：没有合适的人可派时，招募来主持其事的无名之士 */
export const GUEST = 'guest';
export const ringIn = (st: GameState, f: FacId, o: FacId): Ring | undefined => st.facs[f]?.ring?.[o];
export const depth = (st: GameState, f: FacId, o: FacId): number => ringIn(st, f, o)?.n ?? 0;
/** 看得见那一家的军情 */
export const sees = (st: GameState, f: FacId, o: FacId) => depth(st, f, o) >= SPY.see;
/** 内应：围城快几成 */
export const inside = (st: GameState, f: FacId, o: FacId) => (depth(st, f, o) / 100) * SPY.siege;
/** 有人在彼处接应，计策胜算添多少 */
export const whisper = (st: GameState, f: FacId, o: FacId | undefined) => (o ? (depth(st, f, o) / 100) * SPY.odds : 0);
/** 哪几家在 o 的境内经营眼线 */
export const ringsInto = (st: GameState, o: FacId): { f: FacId; r: Ring }[] =>
  Object.values(st.facs).flatMap((F) => { const r = F.alive ? F.ring?.[o] : undefined; return r && r.n >= 1 ? [{ f: F.id, r }] : []; });
