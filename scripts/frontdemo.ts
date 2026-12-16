// 方面军演示：玩家（P）把最大的 K 支军团编成一路打 E 的治所（或 TGT），逐季打印（ST 姿态，T 季数）
import { endTurn, newGame } from '../src/engine/game';
import { createFront, frontsOf, nextObjective } from '../src/engine/fronts';
import { countiesOf, county, size, dateOf } from '../src/engine/util';
import { seats } from '../src/engine/life';
const S = process.env.S ?? '200', P = process.env.P ?? 'cao', TGT = process.env.TGT;
let st = newGame({ player: P, scenario: S, seed: Number(process.env.SEED ?? 7) });
st.pending = [];
const mine = st.armies.filter((a) => a.fac === P).sort((a, b) => size(b) - size(a));
const fr = createFront(st, P, mine.slice(0, Number(process.env.K ?? 4)).map((a) => a.id), TGT ?? st.facs[process.env.E ?? 'yuan'].capital)!;
fr.stance = (process.env.ST as any) ?? 'steady';
console.log('front', fr.name, 'target', county(st, fr.target!).name, 'armies', fr.armies.length, 'obj', county(st, nextObjective(st, P, fr)!).name);
for (let i = 0; i < Number(process.env.T ?? 16); i++) {
  st.pending = [];
  st = endTurn(st);
  st.pending = [];
  const f = frontsOf(st, P)[0];
  const as = st.armies.filter((a) => f?.armies.includes(a.id));
  const obj = f ? nextObjective(st, P, f) : null;
  const d = dateOf(st.turn);
  console.log(d.year + d.season, f?.target ? county(st, f.target).name : '-', 'obj', obj ? county(st, obj).name : '-', as.map((a) => `${county(st, a.loc).name}${Math.round(size(a))}/${Math.round(a.morale)}/${a.supply}`).join(' '), '郡', seats(st, P), st.log.filter((l) => l.turn === st.turn - 1 && /攻下|拿下|缺粮/.test(l.text)).map((l) => l.text).join('；'));
}
