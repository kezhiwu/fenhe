// 史实事件统计：电脑接管所有势力跑 N 局，看每个事件触发了几次、在哪一年
import { endTurn, newGame } from '../../src/engine/game';
import { yearOf } from '../../src/engine/util';
import type { GameState } from '../../src/engine/types';

const N = Number(process.env.N ?? 6);
const T = Number(process.env.T ?? 999);
const seen: Record<string, number[]> = {};
const logs: string[] = [];
for (let i = 0; i < N; i++) {
  let st: GameState = newGame({ player: process.env.P ?? 'cao', scenario: process.env.S ?? '200', seed: Number(process.env.SEED0 ?? 2000) + i, aiAll: true });
  const firedAt: Record<string, number> = {};
  while (!st.over && st.turn <= T) {
    const before = new Set(st.fired);
    st = endTurn(st, { aiAll: true });
    for (const id of st.fired) if (!before.has(id)) firedAt[id] = yearOf(st.turn);
  }
  for (const [id, y] of Object.entries(firedAt)) (seen[id] ??= []).push(y);
  if (i === 0) for (const l of st.log.filter((x) => /誓报|结义|联姻|义子|托孤|禅位|即皇帝位|白衣|麦城|赤壁|长坂|新野|乌桓|水淹|定军|夷陵|五丈原|高平陵|晋|阴平|空城|街亭|七擒|借南郡|入蜀|反目|被斩|被擒|归降/.test(x.text)).reverse()) logs.push(`${yearOf(l.turn)} ${l.text}`);
  console.log(`第 ${i + 1} 局：${st.over?.title ?? '未完'}，回合 ${st.turn - 1}`);
}
for (const [id, ys] of Object.entries(seen).sort((a, b) => Math.min(...a[1]) - Math.min(...b[1]))) console.log(id.padEnd(16), `${ys.length}/${N}`, ys.join(','));
console.log(logs.slice(0, 80).join('\n'));
