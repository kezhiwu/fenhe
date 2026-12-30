// 长局稳不稳：各国轮着跑几年，数据不坏；存了再读，往后的走向一模一样
import { describe, expect, it, vi } from 'vitest';
import { fresh } from './fresh';
import { faults } from './invariants';
import type { GameState } from '../src/engine/core/types';
import { countiesOf, countOf } from '../src/engine/core/util';
import { setOwner } from '../src/engine/world/land';
import { type ModKey, modSources, modsOf } from '../src/engine/world/mods';
import { study, whyStudy } from '../src/engine/people/court';
import { chooseEvent } from '../src/engine/tales/events';
import { tickDay } from '../src/engine/game/clock';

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
  // 上面那条在同一个程序里读档，模块里记着的东西还在；这里另开一套模块，才像真的关了网页再打开
  it('关了网页再打开，接着走也一样：没有哪样东西只记在内存里', async () => {
    const days = (E: { tickDay: typeof tickDay }, st: GameState, n: number) => { for (let d = 0; d < n; d++) { E.tickDay(st, { aiAll: true, ask: false }); st.pending = []; } };
    const a = fresh({ player: 'cao', scenario: '200', seed: 7 });
    days({ tickDay }, a, 525);
    const file = JSON.stringify(a);
    days({ tickDay }, a, 60);
    vi.resetModules();
    const clock = await import('../src/engine/game/clock'), { revive } = await import('../src/engine/game/upgrade');
    expect(clock.tickDay).not.toBe(tickDay);
    const b = revive(JSON.parse(file))!;
    days(clock, b, 60);
    expect(JSON.parse(JSON.stringify(b))).toEqual(JSON.parse(JSON.stringify(a)));
  });
  it('加成的总数随时等于各条来源相加：官员长了学问，当天就跟上', () => {
    const st = fresh({ player: 'cao', scenario: '200', seed: 11, level: 'easy' });
    const even = (f: string) => {
      const sum: Partial<Record<ModKey, number>> = {}, all = modsOf(st, st.facs[f]);
      for (const s of modSources(st, st.facs[f])) for (const [k, v] of Object.entries(s.mods) as [ModKey, number][]) sum[k] = (sum[k] ?? 0) + v;
      for (const k of new Set([...Object.keys(all), ...Object.keys(sum)]) as Set<ModKey>) expect(all[k] ?? 0, `${f} ${k} 第 ${st.turn} 季第 ${st.day} 天`).toBeCloseTo(sum[k] ?? 0, 9);
    };
    for (let d = 0; d < 40; d++) {
      tickDay(st, { ask: false });
      while (st.pending.length) { const e = st.pending[0]; chooseEvent(st, e.id, (e.options.find((o) => !o.disabled) ?? e.options[0]).id); }
      for (const f of Object.keys(st.facs)) if (st.facs[f].alive) even(f);
    }
    const clerk = Object.values(st.facs.cao.offices!).find((id) => !whyStudy(st, id))!;
    study(st, clerk);
    even('cao');
  });
  it('各家城池的索引跟得上易主', () => {
    const st = fresh({ player: 'cao', scenario: '200', seed: 1 });
    const c = countiesOf(st, 'yuan').find((x) => x.id !== st.facs.yuan.capital)!, n = countOf(st, 'cao');
    setOwner(st, c, 'cao');
    expect(countOf(st, 'cao')).toBe(n + 1);
    for (const f of ['cao', 'yuan']) expect(countiesOf(st, f)).toEqual(st.counties.filter((x) => x.owner === f));
  });
});
