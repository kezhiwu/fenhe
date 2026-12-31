// v0.7：190–200 年史实与演义事件
import { describe, expect, it } from 'vitest';
import { season } from './help';
import { scenarioById } from '../src/data/scenarios';
import type { GameState } from '../src/engine/core/types';
import { char, countiesOf, turnOf } from '../src/engine/core/util';
import { HISTORY191 } from '../src/engine/tales/history191';
import { HISTORY194 } from '../src/engine/tales/history194';
import { buildChars, newGame } from '../src/engine/game/start';

const run = (st: GameState, until: number) => { while (!st.over && st.turn < until) st = season(st, { aiAll: true }); return st; };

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
    // 用一家不相干的来看：玩家自己那一家的旧事由任务树接手，不再单独弹出
    const st = run(newGame({ player: 'gongsundu', scenario: '190', seed: 4, aiAll: true }), turnOf(200, 0));
    for (const id of ['h_huaxiong', 'h_yuxi', 'h_xianshan', 'h_lianhuan', 'h_caosong', 'h_donggui']) expect(st.fired, id).toContain(id);
    // 奉迎天子：荀彧来劝，或者曹操已经自己打到洛阳、把天子接了过去
    expect(st.fired.includes('h_yingtianzi') || st.flags.emperor === 'cao').toBe(true);
    expect(char(st, 'sunjian')!.status).toBe('dead');
    expect(st.facs.sunce.ruler).toBe('sunce');
    expect(char(st, 'dongzhuo')!.status).toBe('dead');
    expect(st.facs[String(st.flags.emperor)]?.alive).toBe(true); // 迎了以后还可能被别家夺去，在谁手里都行
  });
  it('玩家扮演董卓：王允之谋成与不成，看朝野人心', () => {
    const play = (renxin: number, seed = 7) => {
      let st = newGame({ player: 'dong', scenario: '190', seed });
      for (let i = 0; i < 14; i++) {
        const S = st.facs.dong.tree!;
        S.m.renxin = renxin;
        if (st.turn >= turnOf(191, 0) && !('b13' in S.done)) { S.done.b13 = 2; S.order.push('b13'); }
        st = season(st); st.pending = []; st.over = undefined;
      }
      return st;
    };
    // 人心低时王允动手，八成能成：换几颗种子，总有一回得手
    let bad = play(10);
    for (const s of [8, 9, 10]) { if (char(bad, 'dongzhuo')!.status === 'dead') break; bad = play(10, s); }
    const good = play(70);
    expect(char(bad, 'dongzhuo')!.status).toBe('dead');
    expect(bad.facs.dong.tree!.done.b14).toBe(-2);
    expect(char(good, 'dongzhuo')!.status).toBe('active');
    expect(good.facs.dong.tree!.done.b14).toBeGreaterThanOrEqual(-1);
    expect(good.fired).not.toContain('h_lianhuan');
  });
  it('184 年开局一路跑到 200 年不出错，天下照样分裂', () => {
    const st = run(newGame({ player: 'liubei', scenario: '184', seed: 11, aiAll: true }), turnOf(200, 0));
    expect(st.fired).toContain('hj_liebu');
    expect(st.fired.filter((id) => id.startsWith('h_')).length).toBeGreaterThan(10);
    expect(countiesOf(st, 'yuan').length).toBeGreaterThan(0);
  });
});
