// 批量跑局：电脑接管所有势力。N=局数 S=剧本(184/190/200) P=挂名玩家（184 年天下分裂和部分史实事件会跳过玩家，要量哪一家就别填哪一家） T=最多回合（一回合是一季，从 184 年春起数） V=打印第一局
import { blocSeats, endTurn, newGame } from '../src/engine/game';
import { dateOf, size } from '../src/engine/util';
import type { GameState } from '../src/engine/types';
import { isTribe, seats } from '../src/engine/facts';
import { isFar } from '../src/data/tribes';

const N = Number(process.env.N ?? 10);
const S = process.env.S ?? '200';
const P = process.env.P ?? (S === '200' ? 'cao' : 'liubei');
const T = Number(process.env.T ?? 999);
const VERBOSE = !!process.env.V;
const res: Record<string, number> = {};
const own: Record<string, number[]> = {};
const flags: Record<string, number> = {};
const winners: Record<string, number> = {};
const t0 = Date.now();
for (let i = 0; i < N; i++) {
  let st: GameState = newGame({ player: P, scenario: S, seed: Number(process.env.SEED0 ?? 1000) + i, aiAll: true });
  const s0 = Object.fromEntries(Object.keys(st.facs).map((f) => [f, seats(st, f)]));
  while (!st.over && st.turn <= T) {
    st = endTurn(st, { aiAll: true });
    if (VERBOSE && i === 0 && ((st.turn - 1) % 20 === 0 || (st.turn - st.t0 <= 28 && (st.turn - 1) % 4 === 0))) {
      const d = dateOf(st.turn - 1);
      const line = Object.values(st.facs).filter((f) => f.alive).sort((a, b) => seats(st, b.id) - seats(st, a.id)).map((f) => `${f.name}${f.rank ? '·' + '公王帝'[f.rank - 1] : ''}${f.overlord ? '(附' + st.facs[f.overlord].name + ')' : ''} ${seats(st, f.id)}郡/${Math.round(st.armies.filter((a) => a.fac === f.id).reduce((s, a) => s + size(a), 0))}营`).join(' | ');
      const wars = Object.entries(st.rels).filter(([, r]) => r.war).map(([k]) => k.split('|').map((x) => st.facs[x]?.name ?? x).join('×'));
      console.log(`${d.year}${d.season} 天子:${st.flags.emperor} 战:${wars.length}`, line);
    }
  }
  if (VERBOSE && i === 0) for (const l of st.log.slice(0, 40).reverse()) console.log('   ', dateOf(l.turn).year, l.text);
  const title = st.over?.title ?? '未完';
  res[title] = (res[title] ?? 0) + 1;
  const top = Object.keys(st.facs).filter((f) => st.facs[f].alive && !st.facs[f].overlord && !isTribe(f) && !isFar(f)).sort((a, b) => blocSeats(st, b) - blocSeats(st, a))[0];
  winners[st.facs[top].name + '(' + top + ')'] = (winners[st.facs[top].name + '(' + top + ')'] ?? 0) + 1;
  for (const f of Object.keys(st.facs)) (own[f] ??= []).push(seats(st, f) - (s0[f] ?? 0));
  for (const k of ['wuchao', 'split', 'guanyuLeft', 'zhangheDefect', 'xuyou', 'emperor']) if (st.flags[k]) flags[k + ':' + st.flags[k]] = (flags[k + ':' + st.flags[k]] ?? 0) + 1;
  flags['turns'] = (flags['turns'] ?? 0) + st.turn - 1;
  flags['ranks'] = (flags['ranks'] ?? 0) + Object.values(st.facs).reduce((s, f) => s + f.rank, 0);
  flags['alive'] = (flags['alive'] ?? 0) + Object.values(st.facs).filter((f) => f.alive).length;
}
console.log(`剧本 ${S}，扮演 ${P}，${N} 局，用时 ${((Date.now() - t0) / 1000).toFixed(1)} 秒`);
console.log('结局', res);
console.log('中原最大势力', winners);
console.log('平均回合', (flags.turns / N).toFixed(1), '平均存活势力', (flags.alive / N).toFixed(1), '平均爵位总和', (flags.ranks / N).toFixed(1));
delete flags.turns; delete flags.alive; delete flags.ranks;
console.log('事件', flags);
const avg = (xs: number[]) => (xs.reduce((s, x) => s + x, 0) / xs.length).toFixed(1);
console.log('郡数变化（平均）', Object.fromEntries(Object.entries(own).map(([k, v]) => [k, avg(v)])));
