// 开一局要半秒多：同样的开局只算一次，之后给副本
import { newGame } from '../src/engine/game';
import type { GameState } from '../src/engine/types';

const kept = new Map<string, GameState>();
export function fresh(opts: Parameters<typeof newGame>[0]): GameState {
  const k = JSON.stringify(opts);
  if (!kept.has(k)) kept.set(k, newGame(opts));
  return structuredClone(kept.get(k)!);
}
