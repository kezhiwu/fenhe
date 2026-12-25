// 部族势力的去向：S 剧本，P 玩家（全电脑代打），N 局数，T 季数，SEED0 起始种子
import { SCENARIOS } from '../../src/data/scenarios';
import { TRIBE } from '../../src/data/tribes';
import { endTurn, newGame } from '../../src/engine/game';
import { countiesOf, armiesOf, size } from '../../src/engine/util';
const S = process.env.S ?? '200', P = process.env.P ?? 'liubei', N = Number(process.env.N ?? 2), T = Number(process.env.T ?? 60), S0 = Number(process.env.SEED0 ?? 1);
void SCENARIOS;
const ids = Object.keys(TRIBE);
const at = [0, 20, 40, 60, 80, 120].filter((x) => x <= T);
const sum: Record<string, number[][]> = {};
const ev: Record<string, number> = {};
for (let k = 0; k < N; k++) {
  let st = newGame({ player: P, scenario: S, seed: S0 + k, aiAll: true });
  for (let t = 0; t <= T; t++) {
    if (at.includes(t)) for (const id of ids) {
      const own = countiesOf(st, id), F = st.facs[id];
      const o = F?.overlord;
      ((sum[id] ??= [])[at.indexOf(t)] ??= []).push(F?.alive ? own.length + (o ? 0.001 : 0) : -1);
      if (t === T && k === 0) console.log(id, F?.alive ? `${F.name} 地${own.length} 兵${armiesOf(st, id).reduce((s, a) => s + size(a), 0).toFixed(1)} 钱${F.coin | 0} 粮${F.grain | 0} 主${st.chars.find((c) => c.id === F.ruler)?.name} ${o ? '附' + st.facs[o].name : ''} [${own.map((c) => c.name)}]` : '亡', '本部今属', TRIBE[id].sites.map((s) => st.facs[st.counties.find((c) => c.id === s)!.owner]?.name ?? '无').join(','));
    }
    if (st.over) break;
    st = endTurn(st, { aiAll: true });
    for (const [k2, v] of Object.entries(st.flags)) if (k2.startsWith('fan_') && v === st.turn - 1) { const [, x, y] = k2.split('_'); const kk = `犯边 ${x}→${y}`; ev[kk] = (ev[kk] ?? 0) + 1; }
    for (const n of st.report?.notes ?? []) for (const w of ['开关互市', '发兵助', '期满归部', '寇掠', '受.*印绶，起兵', '复叛', '归附', '按兵不动', '罢市']) if (new RegExp(w).test(n)) ev[w] = (ev[w] ?? 0) + 1;
  }
}
console.log(S, P, 'N=' + N, '事', JSON.stringify(ev));
for (const id of ids) if (sum[id]) console.log(id.padEnd(10), sum[id].map((a, i) => `t${at[i]}: ` + a.map((x) => (x < 0 ? '亡' : Math.floor(x) + (x % 1 ? '附' : ''))).join('/')).join('  '));
