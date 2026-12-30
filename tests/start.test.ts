// 开局：选国页写着多少，真开局就有多少；头一天不该有谁的家底凭空少掉；电脑诸侯的任务和玩家守一样的日子。
import { describe, expect, it } from 'vitest';
import { SCENARIOS } from '../src/data/scenarios';
import type { GameState } from '../src/engine/core/types';
import { absDay, char } from '../src/engine/core/util';
import { tickDay } from '../src/engine/game/clock';
import { newGame } from '../src/engine/game/start';
import { aiTree, did } from '../src/engine/tree/run';

const troops = (st: GameState, f: string) => Math.round(st.armies.filter((a) => a.fac === f).reduce((t, a) => t + a.inf + a.cav + a.arc, 0) * 10) / 10;
const run = (st: GameState, days: number) => { for (let i = 0; i < days; i++) tickDay(st, { ask: false }); };

for (const sc of SCENARIOS) describe(`${sc.year} 年开局`, () => {
  const bare = newGame({ player: sc.playable[0], scenario: sc.id, seed: 1, bare: true });
  it('可选的各家：兵、粮、城和选国页写的一样', () => {
    const bad: string[] = [];
    for (const f of sc.playable) {
      const st = newGame({ player: f, scenario: sc.id, seed: 5 }), F = st.facs[f], B = bare.facs[f];
      if (troops(st, f) !== troops(bare, f)) bad.push(`${f} 兵 ${troops(bare, f)} → ${troops(st, f)}`);
      if (F.grain < B.grain) bad.push(`${f} 粮 ${B.grain} → ${F.grain}`);
      const n = (s: GameState) => s.counties.filter((c) => c.owner === f).length;
      if (n(st) !== n(bare)) bad.push(`${f} 城 ${n(bare)} → ${n(st)}`);
      if (st.armies.some((a) => a.fac === f && a.morale < 60)) bad.push(`${f} 士气低落`);
    }
    expect(bad).toEqual([]);
  });
});

describe('电脑诸侯的任务', () => {
  const st = newGame({ player: 'sunce', scenario: '200', seed: 5 }), S = st.facs.cao.tree!;
  it('官渡之战要熬满期限，乌巢在那以后', () => {
    expect(did(S, 'e5')).toBe(false);
    run(st, 180); // 半年：危机已经开始，还没到期
    expect(S.risk.e5).toBeDefined();
    expect(did(S, 'e6')).toBe(false);
    expect(S.risk.e5.till - S.risk.e5.from).toBe(10 * 30);
  }, 30000);
  it('做成以后不折别家的兵粮', () => {
    const n = newGame({ player: 'yuan', scenario: '200', seed: 5 }), mine = troops(n, 'yuan'), grain = n.facs.yuan.grain;
    // 把曹操的官渡一项记成刚刚熬过，看他做成乌巢时袁绍这边少不少兵
    const C = n.facs.cao.tree!;
    C.done.e5 = -1; C.at.e5 = absDay(n); C.order.push('e5'); C.due.e6 = 0;
    aiTree(n, 'cao');
    expect(did(C, 'e6')).toBe(true);
    expect(troops(n, 'yuan')).toBe(mine);
    expect(n.facs.yuan.grain).toBe(grain);
    expect(char(n, 'zhanghe')?.fac).toBe('yuan');
  });
});
