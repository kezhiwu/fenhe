import { endTurn, mutate, newGame } from '../../src/engine/game';
import { chooseEvent } from '../../src/engine/events';
import { countiesOf, dateOf } from '../../src/engine/util';
const P = process.env.P ?? 'cao';
for (const seed of [1, 2, 3]) {
  let st = newGame({ player: P, seed });
  st = mutate(st, (s) => { s.auto = true; });
  for (let t = 0; t < 8; t++) {
    while (st.pending.length) st = mutate(st, (s) => chooseEvent(s, s.pending[0].id, s.pending[0].options[0].id));
    st = endTurn(st);
  }
  const mine = countiesOf(st, P);
  console.log('seed', seed, 'sites', mine.length, 'seats', mine.filter((c) => c.kind === 'seat').length, 'yuan rank', st.facs.yuan.rank, st.facs.yuan.prestige.toFixed(0));
  for (const l of st.log.filter((l) => /攻下|宣战|归附|背弃|进位/.test(l.text)).reverse()) console.log('  ', dateOf(l.turn).year, dateOf(l.turn).season, l.text);
}
