// 国之大役：办成了是永久的好处；还能一期一期往下修，一共四期
import { describe, expect, it } from 'vitest';
import { fresh } from './fresh';
import { stale } from '../src/engine/core/memo';
import type { GameState } from '../src/engine/core/types';
import { seatCount } from '../src/engine/world/facts';
import { setOwner } from '../src/engine/world/land';
import { mod } from '../src/engine/world/mods';
import { aiWorks, startWork, whyWork, WORK, WORK_SEATS, WORK_TOP, workCost, workLv, workMods, WORKS, workTick } from '../src/engine/econ/works';

/** 地够大、钱够多的曹操 */
const big = () => {
  const st = fresh({ player: 'cao', scenario: '200', seed: 3 }), F = st.facs.cao;
  for (const c of st.counties) if (c.owner !== 'cao' && seatCount(st, 'cao') < WORK_SEATS + 8 && !Object.values(st.facs).some((f) => f.capital === c.id)) setOwner(st, c, 'cao');
  Object.assign(F, { coin: 1e6, grain: 1e6, work: undefined, works: undefined, grade: undefined });
  stale(st);
  return st;
};
const finish = (st: GameState, id: string) => { startWork(st, 'cao', id); expect(st.facs.cao.work?.id).toBe(id); while (st.facs.cao.work) workTick(st, 'cao', true); stale(st); };

describe('大役', () => {
  it('一期一期往下修：一期比一期贵，好处越添越多，四期到头', () => {
    const st = big(), W = WORK.caoqu;
    let cost = 0, good = mod(st, st.facs.cao, 'grain');
    for (let lv = 1; lv <= WORK_TOP; lv++) {
      expect(whyWork(st, 'cao', W)).toBeNull();
      const c = workCost(st, 'cao', W).coin;
      expect(c).toBeGreaterThan(cost); cost = c;
      finish(st, 'caoqu');
      expect(workLv(st.facs.cao, 'caoqu')).toBe(lv);
      const g = mod(st, st.facs.cao, 'grain');
      expect(g).toBeGreaterThan(good); good = g;
    }
    expect(st.facs.cao.works).toEqual(['caoqu']); // 是同一件大役，不重复记
    expect(st.facs.cao.buffs!.filter((b) => b.id === 'work_caoqu')).toHaveLength(1);
    expect(whyWork(st, 'cao', W)).toBe('已达最高期数');
  });
  it('旧存档里办成的算头一期，好处照旧', () => {
    const st = big(); st.facs.cao.works = ['wuzhu'];
    expect(workLv(st.facs.cao, 'wuzhu')).toBe(1);
    expect(workMods(WORK.wuzhu, 1)).toEqual(WORK.wuzhu.mods);
  });
  it('修到第四期，减费的好处也不会减成倒贴', () => {
    for (const W of WORKS) for (const [k, v] of Object.entries(workMods(W, WORK_TOP))) expect(v, `${W.name} ${k}`).toBeGreaterThan(-0.9);
  });
  it('电脑先把没办过的办了，再往下修', () => {
    const st = big(), done: string[] = [];
    for (let i = 0; i < 40; i++) {
      aiWorks(st, 'cao');
      const w = st.facs.cao.work; if (!w) break;
      done.push(w.id);
      while (st.facs.cao.work) workTick(st, 'cao', true);
      st.facs.cao.coin = st.facs.cao.grain = 1e6; stale(st);
    }
    const can = new Set(done).size;
    expect(can).toBeGreaterThanOrEqual(5);
    expect(new Set(done.slice(0, can)).size).toBe(can); // 头一轮没有重样的
    for (const id of new Set(done)) expect(done.filter((x) => x === id).length).toBe(WORK_TOP);
  });
});
