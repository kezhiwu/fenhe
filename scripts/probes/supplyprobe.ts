// 粮道探针：开局若干回合后，各大势力军团的补给率分布
import { endTurn, newGame } from '../../src/engine/game';
import { supplyMap, demandAt } from '../../src/engine/supply';
import { county } from '../../src/engine/util';
import type { GameState } from '../../src/engine/types';
const S = process.env.S ?? '200', T = Number(process.env.T ?? 8), SEED = Number(process.env.SEED ?? 1000);
let st: GameState = newGame({ player: 'cao', scenario: S, seed: SEED, aiAll: true });
const t1 = st.turn + T;
const hist: Record<string, number[]> = {};
while (st.turn < t1 && !st.over) {
  st = endTurn(st, { aiAll: true });
  for (const a of st.armies) (hist[a.fac] ??= []).push(a.supply ?? 1);
}
for (const f of Object.keys(st.facs).filter((f) => st.facs[f].alive)) {
  const M = supplyMap(st, f);
  const locs = [...new Set(st.armies.filter((a) => a.fac === f).map((a) => a.loc))];
  if (!locs.length) continue;
  const h = hist[f] ?? [];
  const low = h.filter((x) => x < 1).length;
  console.log(st.facs[f].name, `军团季次 ${h.length} 缺粮 ${low} (${Math.round((low / (h.length || 1)) * 100)}%)`, locs.map((l) => `${county(st, l).name}${Math.round(demandAt(st, f, l))}/${Math.round(M.get(l)?.cap ?? 0)}`).join(' '));
}
