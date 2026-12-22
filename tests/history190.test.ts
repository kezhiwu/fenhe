// v0.7：190–200 年史实与演义事件
import { describe, expect, it } from 'vitest';
import { buildChars, endTurn, newGame } from '../src/engine/game';
import { chooseEvent } from '../src/engine/events';
import { HISTORY191 } from '../src/engine/history191';
import { HISTORY194 } from '../src/engine/history194';
import { scenarioById } from '../src/data/scenarios';
import { char, countiesOf, turnOf } from '../src/engine/util';
import type { GameState } from '../src/engine/types';

const run = (st: GameState, until: number) => { while (!st.over && st.turn < until) st = endTurn(st, { aiAll: true }); return st; };

describe('190–200 年事件', () => {
  it('事件 id 不重复，提到的人物都在名册里', () => {
    const all = [...HISTORY191, ...HISTORY194];
    expect(new Set(all.map((d) => d.id)).size).toBe(all.length);
    const ids = new Set(buildChars(scenarioById('190')).map((c) => c.id));
    for (const id of ['huaxiong', 'lvbu', 'diaochan', 'wangyun', 'liru', 'sunjian', 'sunce', 'zhouyu', 'taoqian', 'mizhu', 'chendeng', 'chengong', 'zhangliao', 'gaoshun',
      'zhangxiu', 'jiaxu', 'zhangjiz', 'dianwei', 'caoang', 'dongcheng', 'gongsunzan', 'liuyu', 'quyi', 'jushou']) expect(ids.has(id), id).toBe(true);
  });
  it('190 年开局孙策随父在孙坚帐下', () => {
    const st = newGame({ player: 'cao', scenario: '190', seed: 1 });
    expect(char(st, 'sunce')!.fac).toBe('sunce');
  });
  it('电脑跑到 200 年：讨董、连环计、孙坚之死、曹操征徐州、天子东归都会发生', () => {
    const st = run(newGame({ player: 'cao', scenario: '190', seed: 1, aiAll: true }), turnOf(200, 0));
    for (const id of ['h_huaxiong', 'h_yuxi', 'h_xianshan', 'h_lianhuan', 'h_caosong', 'h_donggui', 'h_yingtianzi']) expect(st.fired, id).toContain(id);
    expect(char(st, 'sunjian')!.status).toBe('dead');
    expect(st.facs.sunce.ruler).toBe('sunce');
    expect(char(st, 'dongzhuo')!.status).toBe('dead');
    expect(st.facs[String(st.flags.emperor)]?.alive).toBe(true); // 迎了以后还可能被别家夺去，在谁手里都行
  });
  it('玩家扮演董卓：连环计可以用李儒之计化解（幻想线）', () => {
    let st = newGame({ player: 'dong', scenario: '190', seed: 7 });
    st.pending = [];
    while (st.turn < turnOf(192, 0)) { st = endTurn(st); st.pending = st.pending.filter((e) => e.def === 'h_lianhuan'); if (st.pending.length) break; }
    while (!st.pending.some((e) => e.def === 'h_lianhuan') && st.turn < turnOf(194, 0)) { st = endTurn(st); st.pending = st.pending.filter((e) => e.def === 'h_lianhuan'); }
    const ev = st.pending.find((e) => e.def === 'h_lianhuan');
    expect(ev).toBeTruthy();
    chooseEvent(st, ev!.id, 'give');
    expect(char(st, 'dongzhuo')!.status).toBe('active');
    expect(char(st, 'lvbu')!.fac).toBe('dong');
    expect(st.flags.lvbuLoyal).toBe(true);
  });
  it('184 年开局一路跑到 200 年不出错，天下照样分裂', () => {
    const st = run(newGame({ player: 'liubei', scenario: '184', seed: 11, aiAll: true }), turnOf(200, 0));
    expect(st.fired).toContain('hj_liebu');
    expect(st.fired.filter((id) => id.startsWith('h_')).length).toBeGreaterThan(10);
    expect(countiesOf(st, 'yuan').length).toBeGreaterThan(0);
  });
});
