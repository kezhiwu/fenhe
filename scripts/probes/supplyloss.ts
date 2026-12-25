// 补给损耗统计：各家累计缺粮逃散营数（N 局，T 季）
import { endTurn, newGame } from '../../src/engine/game';
import { SUPPLY_LOSS } from '../../src/engine/supply';
import { size } from '../../src/engine/util';
const N = Number(process.env.N ?? 3), T = Number(process.env.T ?? 80);
const tot: Record<string, number> = {}, army: Record<string, number> = {};
for (let g = 0; g < N; g++) {
  let st = newGame({ player: 'cao', scenario: process.env.S ?? '200', seed: 1000 + g, aiAll: true });
  for (let i = 0; i < T && !st.over; i++) { st = endTurn(st, { aiAll: true }); for (const a of st.armies) army[a.fac] = (army[a.fac] ?? 0) + size(a); }
}
for (const [f, v] of Object.entries(SUPPLY_LOSS).sort((a, b) => b[1] - a[1]).slice(0, 10)) console.log(f, '缺粮逃散', v.toFixed(1), '营·季兵力', Math.round(army[f] ?? 0), '比例', ((v / (army[f] ?? 1)) * 100).toFixed(2) + '%/季');
