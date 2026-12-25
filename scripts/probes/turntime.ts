// 每季结算要多久：S 剧本，P 玩家，T 季数
import { endTurn, newGame } from '../../src/engine/game';
const S = process.env.S ?? '190', P = process.env.P ?? 'yuan', T = Number(process.env.T ?? 30);
let st = newGame({ player: P, scenario: S, seed: 3, aiAll: true });
const t0 = performance.now(); let worst = 0;
for (let i = 0; i < T; i++) { const a = performance.now(); st = endTurn(st, { aiAll: true }); worst = Math.max(worst, performance.now() - a); }
console.log(S, 'avg', ((performance.now() - t0) / T).toFixed(0), 'ms  worst', worst.toFixed(0));
