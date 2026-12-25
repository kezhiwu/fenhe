// 钱粮堆积：电脑跑局里各大势力在某些年份的存粮、存钱、每季收支
import { endTurn, newGame } from '../../src/engine/game';
import { ledger } from '../../src/engine/econ';
import { countiesOf, dateOf } from '../../src/engine/util';
import { total } from '../../src/engine/facts';
const S = process.env.S ?? '200', SEED = Number(process.env.SEED ?? 1000);
let st = newGame({ player: 'cao', scenario: S, seed: SEED, aiAll: true });
const marks = new Set((process.env.Y ?? '205,215,230,250,270').split(',').map(Number));
while (!st.over && st.turn < 390) {
  st = endTurn(st, { aiAll: true });
  const d = dateOf(st.turn);
  if (d.season === '春' && marks.has(d.year)) {
    const top = Object.values(st.facs).filter((f) => f.alive).sort((a, b) => countiesOf(st, b.id).length - countiesOf(st, a.id).length).slice(0, 5);
    console.log(d.year, top.map((f) => { const r = ledger(st, f.id).rep; return `${f.name}${countiesOf(st, f.id).length}处 粮${Math.round(f.grain)}(${Math.round(total(r.grain))}) 钱${Math.round(f.coin)}(${Math.round(total(r.coin))}) 学${Math.round(total(r.sci))} 名${Math.round(f.prestige)} 义${Math.round(f.legit)}`; }).join(' | '));
  }
}
