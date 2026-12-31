// 架构上的几条约定：一天切成小段做和一口气做完一样；某一段出错只丢那一段；抄近路算的和老实算的答案一样
import { beforeAll, describe, expect, it } from 'vitest';
import { drain, walk, type Work } from '../src/engine/core/steps';
import { stale } from '../src/engine/core/memo';
import type { GameState } from '../src/engine/core/types';
import { absDay, char, countiesOf, idleOf, postOf, postsOf, topBy } from '../src/engine/core/util';
import { canBuild, rankBuilds } from '../src/engine/econ/tend';
import { beginDay, runDays, tickDay } from '../src/engine/game/clock';
import { newGame } from '../src/engine/game/start';
import { treeState, view, waiting, waitingNow } from '../src/engine/tree/run';
import { alertsOf, RULE_COUNT, ruleAt } from '../src/ui/app/alerts';
import { faults } from './invariants';

let three: GameState[]; // 三个剧本各一局，玩家也由电脑代管，走到第五季
beforeAll(() => {
  three = ([['184', 'liubei'], ['190', 'sunce'], ['200', 'cao']] as const).map(([scenario, player], i) => runDays(newGame({ player, scenario, seed: 31 + i }), 400, { aiAll: true }));
}, 60000);

describe('一天切成小段', () => {
  it('每一段之后都歇一下，和一口气做完，结果一字不差', () => {
    const a = structuredClone(three[2]), b = structuredClone(three[2]);
    let cuts = 0;
    for (let i = 0; i < 100; i++) {
      tickDay(a, { ask: false });
      const w = beginDay(b, { ask: false });
      while (!w.go(() => true)) {
        cuts++;
        if (cuts % 7 === 0) { postsOf(b, b.player); countiesOf(b, b.player); alertsOf(b); } // 歇着的时候界面会来看几眼
      }
    }
    expect(cuts).toBeGreaterThan(1000);
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });

  it('照单子做：出错的那一段记下来、跳过，后面的照做；没人接就照常抛出', () => {
    const did: string[] = [], bad: string[] = [];
    const list = [
      { name: 'one', run: () => { did.push('one'); } },
      { name: 'two', run: function* (): Work { did.push('two'); yield 'two.half'; throw new Error('断在半路'); } },
      { name: 'three', run: () => { throw new Error('一开头就断'); } },
      { name: 'four', run: () => { did.push('four'); } },
    ];
    drain(walk(list, null, (name) => bad.push(name)));
    expect(did).toEqual(['one', 'two', 'four']);
    expect(bad).toEqual(['two', 'three']);
    expect(() => drain(walk(list, null))).toThrow('断在半路');
  });

  it('棋局里有一处坏了：日子照走，别处照算', () => {
    const st = structuredClone(three[2]), day = absDay(st), bad = new Set<string>();
    st.facs[st.player].trips = [null as never]; // 一趟坏掉的出使
    st.facs[st.player].suits = [null as never]; // 一门坏掉的亲事
    for (let i = 0; i < 95; i++) { stale(st); beginDay(st, { ask: false, oops: (name) => bad.add(name) }).go(); }
    expect(bad.size).toBeGreaterThan(0);
    expect(absDay(st) - day).toBe(95);
  });
});

describe('抄近路的算法，答案不变', () => {
  it('可推行的任务：waitingNow 和整棵树算出来的一样', () => {
    for (const st of three) for (const f of Object.keys(st.facs)) {
      if (!st.facs[f].alive || !st.facs[f].tree) continue;
      expect(waitingNow(st, f).map((n) => n.id), f).toEqual(waiting(view(st, f)).map((n) => n.id));
    }
  });
  it('还能不能修：canBuild 和逐样估价的结果一样', () => {
    for (const st of three) for (const c of st.counties) if (c.owner !== 'none') expect(canBuild(st, c), c.id).toBe(rankBuilds(st, c).length > 0);
  });
  it('差事表：一趟扫完的和一个个去问的一样，赋闲的都不在表上', () => {
    for (const st of three) for (const F of Object.values(st.facs)) {
      if (!F.alive) continue;
      const posts = postsOf(st, F.id), idle = new Set(idleOf(st, F.id).map((c) => c.id));
      expect(posts.get(F.ruler)?.kind).toBe('ruler');
      for (const c of st.chars) {
        if (c.fac !== F.id || c.status !== 'active') continue;
        expect(postOf(st, c.id), c.name).toEqual(posts.get(c.id) ?? { kind: 'none' });
        expect(idle.has(c.id), c.name).toBe(!posts.has(c.id));
      }
    }
  });
  it('挑最高的一个：并列取前面的，空名单给 undefined', () => {
    expect(topBy([3, 9, 9, 1].map((v, i) => ({ v, i })), (x) => x.v)?.i).toBe(1);
    expect(topBy([], () => 0)).toBeUndefined();
  });
});

describe('提醒', () => {
  it('每条规则对哪一家都答得上来，不改棋局', () => {
    for (const st0 of three) {
      const st = structuredClone(st0);
      for (const f of Object.keys(st.facs)) if (st.facs[f].alive) treeState(st, f); // 新起的一家，头一回问到时才立任务书
      const was = JSON.stringify(st);
      for (const f of Object.keys(st.facs).filter((x) => st.facs[x].alive)) {
        st.player = f;
        for (let i = 0; i < RULE_COUNT; i++) for (const a of ruleAt(st, i)) { expect(a.h, `${f} 第 ${i} 条`).toBeTruthy(); expect(a.to).toBeTruthy(); }
      }
      st.player = st0.player;
      expect(JSON.stringify(st)).toBe(was);
    }
  });
  it('有事才提醒：存粮将尽、方略未定、民心不稳', () => {
    const st = structuredClone(three[2]), F = st.facs[st.player], heads = () => { stale(st); return alertsOf(st).map((a) => a.h).join('|'); };
    F.research = null; for (const c of countiesOf(st, st.player)) c.order = 80;
    expect(heads()).toMatch('方略未定');
    expect(heads()).not.toMatch('民心不稳');
    countiesOf(st, st.player)[0].order = 12;
    expect(heads()).toMatch('一郡民心不稳');
    F.grain = 0; st.armies.filter((a) => a.fac === st.player).forEach((a) => { a.inf *= 40; });
    expect(heads()).toMatch('存粮仅支');
  });
});

it('走到这里，三局都没有坏数据', () => { for (const st of three) { expect(faults(st)).toEqual([]); expect(char(st, st.facs[st.player].ruler)).toBeTruthy(); } });
