// 测试共用的几样小工具
import { stale } from '../src/engine/core/memo';
import type { GameState } from '../src/engine/core/types';
import { tickDay } from '../src/engine/game/clock';

/** 照日历走完眼下这一季，给回走完的新棋局；传进来的那份不动。大仗不停下来问，主将自己定打法 */
export function season(st0: GameState, opts: { aiAll?: boolean } = {}): GameState {
  const st = structuredClone(st0), turn = st.turn;
  while (st.turn === turn && !st.over) tickDay(st, { ...opts, ask: false });
  return st;
}
/** 在一份副本上改：原来的棋局不动 */
export function mutate(st: GameState, fn: (s: GameState) => void): GameState {
  const s = structuredClone(st);
  fn(s);
  stale(s);
  return s;
}
