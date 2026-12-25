// 某一家的兴衰轨迹：电脑接管所有势力，逐局打印他在各个年份的郡数、营数、排名（方括号里是当年最大的一家）
// F=看哪一家（默认 cao） S=剧本 P=挂名玩家 N=局数 SEED0=起始种子 T=最多回合
// P 不要填要看的那一家：184 年天下分裂、部分史实事件会跳过玩家，量出来的就不是电脑的走势
import { endTurn, newGame } from '../../src/engine/game';
import { dateOf, size, yearOf } from '../../src/engine/util';
import type { GameState } from '../../src/engine/types';
import { seats } from '../../src/engine/facts';
const W = process.env.F ?? 'cao';
const N = Number(process.env.N ?? 8), S0 = Number(process.env.SEED0 ?? 1000), S = process.env.S ?? '184', T = Number(process.env.T ?? 145);
const marks = [186, 188, 190, 192, 194, 196, 198, 200, 204, 208, 214, 220];
for (let i = 0; i < N; i++) {
  let st: GameState = newGame({ player: process.env.P ?? 'liubei', scenario: S, seed: S0 + i, aiAll: true });
  const row: string[] = []; let dead = ''; let first = '';
  while (!st.over && st.turn <= T) {
    const was = st.facs[W]?.alive;
    st = endTurn(st, { aiAll: true });
    const d = dateOf(st.turn);
    if (st.facs[W]?.alive && !first) first = `${d.year}`;
    if (was && !st.facs[W]?.alive) dead += `${d.year}灭 `;
    if (!was && st.facs[W]?.alive && first !== `${d.year}`) dead += `${d.year}起 `;
    if (d.season === '春' || (d as { s?: number }).s === 0 || (st.turn - 1) % 4 === 0) if (marks.includes(d.year)) {
      const al = Object.values(st.facs).filter((f) => f.alive).sort((a, b) => seats(st, b.id) - seats(st, a.id));
      const rk = al.findIndex((f) => f.id === W) + 1;
      const c = st.facs[W];
      const sz = Math.round(st.armies.filter((a) => a.fac === W).reduce((s, a) => s + size(a), 0));
      row.push(`${d.year}:${c?.alive ? `${seats(st, W)}郡${sz}营#${rk}` : '—'}${c?.overlord ? '附' : ''}[${al[0].name}${seats(st, al[0].id)}]`);
    }
  }
  console.log(S0 + i, `起${first}`, dead, st.over ? '终:' + st.over.title + yearOf(st.turn) : '', '\n  ', row.join(' '));
}
