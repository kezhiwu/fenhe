// 长局稳不稳：各国轮着跑几年，数据不坏；存了再读，往后的走向一模一样
import { describe, expect, it } from 'vitest';
import { tickDay } from '../src/engine/clock';
import { chooseEvent } from '../src/engine/events';
import { setOwner } from '../src/engine/land';
import type { GameState } from '../src/engine/types';
import { countiesOf, countOf } from '../src/engine/util';
import { fresh } from './fresh';
import { faults } from './invariants';

let salt = 7;
const pick = (n: number) => { salt = (salt * 1103515245 + 12345) & 0x7fffffff; return salt % n; };
/** 一天天走完 n 季；玩家的事随便选一项能选的 */
function run(st: GameState, n: number, aiAll: boolean) {
  const end = st.turn + n;
  while (st.turn < end && !st.over) {
    tickDay(st, { aiAll, ask: false });
    if (!aiAll) while (st.pending.length) { const e = st.pending[0], can = e.options.filter((o) => !o.disabled); chooseEvent(st, e.id, (can[pick(can.length)] ?? e.options[0]).id); }
  }
}
const CASES: [string, string, number][] = [['184', 'liubei', 2], ['190', 'dong', 3], ['200', 'yuan', 4], ['190', 'daqin', 5], ['200', 'wo', 6]];

describe('长局', () => {
  for (const [scenario, player, seed] of CASES) it(`${scenario} ${player}：三年里数据不坏`, () => {
    const st = fresh({ player, scenario, seed });
    for (let i = 0; i < 6 && !st.over; i++) { run(st, 2, i % 2 === 0); expect(faults(st), `第 ${st.turn} 季`).toEqual([]); }
  });
  it('存了再读，接着走一季，每个数都一样', () => {
    for (const [scenario, player] of [['200', 'cao'], ['190', 'daqin']]) {
      const a = fresh({ player, scenario, seed: 11 });
      run(a, 3, true);
      for (let d = 0; d < 37; d++) tickDay(a, { aiAll: true, ask: false }); // 停在季中
      const b = JSON.parse(JSON.stringify(a)) as GameState;
      for (let d = 0; d < 90; d++) { tickDay(a, { aiAll: true, ask: false }); tickDay(b, { aiAll: true, ask: false }); }
      expect(JSON.parse(JSON.stringify(b))).toEqual(JSON.parse(JSON.stringify(a)));
    }
  });
  it('各家城池的索引跟得上易主', () => {
    const st = fresh({ player: 'cao', scenario: '200', seed: 1 });
    const c = countiesOf(st, 'yuan').find((x) => x.id !== st.facs.yuan.capital)!, n = countOf(st, 'cao');
    setOwner(st, c, 'cao');
    expect(countOf(st, 'cao')).toBe(n + 1);
    for (const f of ['cao', 'yuan']) expect(countiesOf(st, f)).toEqual(st.counties.filter((x) => x.owner === f));
  });
});
