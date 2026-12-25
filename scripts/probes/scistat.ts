// 统计各家学的收入随时间的变化，用来定方略和理念的价钱
import { endTurn, newGame } from '../../src/engine/game';
import { ledger } from '../../src/engine/econ';
import { countiesOf, dateOf } from '../../src/engine/util';
import type { GameState } from '../../src/engine/types';
import { total } from '../../src/engine/facts';
const S = process.env.S ?? '184';
const T = Number(process.env.T ?? 200);
let st: GameState = newGame({ player: 'cao', scenario: S, seed: 7, aiAll: true });
const sums: Record<string, number> = {};
while (!st.over && st.turn <= T) {
  const d = dateOf(st.turn);
  if ((st.turn - 1) % 16 === 0) {
    const rows = Object.values(st.facs).filter((f) => f.alive).map((f) => ({ n: f.name, s: total(ledger(st, f.id).rep.sci), c: countiesOf(st, f.id).length, t: f.techs.length, cum: sums[f.id] ?? 0 })).sort((a, b) => b.s - a.s).slice(0, 8);
    console.log(d.year, rows.map((r) => `${r.n}:${r.s.toFixed(1)}/${r.c}地/累${Math.round(r.cum)}`).join(' '));
  }
  for (const f of Object.values(st.facs)) if (f.alive) sums[f.id] = (sums[f.id] ?? 0) + total(ledger(st, f.id).rep.sci);
  st = endTurn(st, { aiAll: true });
}
