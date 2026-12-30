// v1.7：谋士献策、人物事件链、冷门史实放宽、电脑方面军
import { describe, expect, it } from 'vitest';
import { mutate, season } from './help';
import type { GameState } from '../src/engine/core/types';
import { char } from '../src/engine/core/util';
import { chooseEvent } from '../src/engine/tales/events';
import { adoptCounsel, COUNSEL, counselText, rejectCounsel } from '../src/engine/ai/counsel';
import { newGame } from '../src/engine/game/start';

/** 玩家一方按固定办法应付：事件轮流选，献策单季采纳、双季驳回 */
function playAs(player: string, scenario: string, seed: number, turns: number) {
  let st: GameState = newGame({ player, scenario, seed });
  const seen = { counsel: 0, kinds: new Set<string>(), events: new Set<string>() };
  for (let i = 0; i < turns && !st.over; i++) {
    let n = 0;
    while (st.pending.length && n++ < 20) {
      const ev = st.pending[0];
      seen.events.add(ev.def);
      const ok = ev.options.filter((o) => !o.disabled);
      st = mutate(st, (s) => chooseEvent(s, ev.id, (ok[i % ok.length] ?? ev.options[0]).id));
    }
    if (st.counsels) {
      expect(counselText(st)).toBeTruthy();
      seen.counsel++; seen.kinds.add(st.counsels[0].k);
      const n0 = st.counsels.length;
      st = mutate(st, i % 2 || counselText(st)!.why ? (s) => rejectCounsel(s) : (s) => adoptCounsel(s));
      expect(st.counsels?.length ?? 0).toBe(n0 - 1);
    }
    st = season(st);
  }
  return { st, seen };
}

describe('谋士献策', () => {
  it('每季多半有一策，种类不止一两样', () => {
    const { seen } = playAs('cao', '200', 7, 24);
    expect(seen.counsel).toBeGreaterThanOrEqual(12);
    expect(seen.kinds.size).toBeGreaterThanOrEqual(3);
  });
  it('采纳加忠诚，接连驳回三次就心灰', () => {
    let st = newGame({ player: 'cao', scenario: '200', seed: 3 });
    for (let i = 0; i < 3; i++) st = season(st);
    let guard = 0;
    while (!st.counsels && guard++ < 6) st = season(st);
    expect(st.counsels).toBeTruthy();
    const by = st.counsels![0].by;
    const l0 = char(st, by)!.loyalty;
    st = mutate(st, (s) => adoptCounsel(s));
    expect(char(st, by)!.loyalty).toBeGreaterThanOrEqual(Math.min(100, l0 + COUNSEL.adoptLoy));
    for (let k = 0; k < 3; k++) {
      st = mutate(st, (s) => { s.counsels = [{ by, k: 'calm', t: s.facs.cao.capital, cost: 0, turn: s.turn }]; });
      st = mutate(st, (s) => rejectCounsel(s));
    }
    expect(Number(st.flags[`sulk_${by}`])).toBeGreaterThan(st.turn);
  });
});

describe('人物事件链与长局', () => {
  it.each([['cao', '184'], ['liubei', '190']])('%s 从 %s 年一路应付 60 季不出错', (p, sc) => {
    const { st } = playAs(p, sc, 11, 60);
    expect(st.turn).toBeGreaterThan(40);
  }, 120000);
});
