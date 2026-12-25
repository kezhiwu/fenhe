// 统计 190–200 年史实事件在电脑跑局里的触发情况：S 剧本、N 局数、T 跑到第几季（默认 201 年春）
import { endTurn, newGame } from '../../src/engine/game';
import { dateOf, turnOf } from '../../src/engine/util';
import type { GameState } from '../../src/engine/types';
import { seats } from '../../src/engine/facts';

const N = Number(process.env.N ?? 6);
const S = process.env.S ?? '190';
const T = Number(process.env.T ?? turnOf(201, 0));
const count: Record<string, number> = {};
const when: Record<string, number[]> = {};
const tops: Record<string, number> = {};
const t0 = Date.now();
for (let i = 0; i < N; i++) {
  let st: GameState = newGame({ player: process.env.P ?? 'cao', scenario: S, seed: 2000 + i, aiAll: true });
  const seen = new Set(st.fired);
  while (!st.over && st.turn <= T) {
    st = endTurn(st, { aiAll: true });
    for (const id of st.fired) if (!seen.has(id)) { seen.add(id); if (id.startsWith('h_')) { count[id] = (count[id] ?? 0) + 1; (when[id] ??= []).push(dateOf(st.turn - 1).year); } }
  }
  const top = Object.values(st.facs).filter((f) => f.alive).sort((a, b) => seats(st, b.id) - seats(st, a.id)).slice(0, 4).map((f) => `${f.name}${seats(st, f.id)}`);
  console.log(`#${i}`, top.join(' '), '天子', st.flags.emperor, '@', st.flags.emperorAt);
  tops[top[0].replace(/\d+$/, '')] = (tops[top[0].replace(/\d+$/, '')] ?? 0) + 1;
}
console.log(`剧本 ${S}，${N} 局，${((Date.now() - t0) / 1000).toFixed(1)} 秒`);
for (const [k, v] of Object.entries(count).sort()) console.log(k.padEnd(20), v, when[k].join(','));
console.log('最大', tops);
