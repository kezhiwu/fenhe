// 种田：修成后多得多少、还要几天、城的等第、托付太守
import { describe, expect, it } from 'vitest';
import { countiesOf, county } from '../src/engine/core/util';
import { enqueue, rush } from '../src/engine/econ/build';
import { gainOf, gainText, headway, idleCities, queueDays, rankBuilds, tendCities } from '../src/engine/econ/tend';
import { devOf, nextTier, tierOf, TIERS } from '../src/engine/econ/tier';
import { countyOut } from '../src/engine/econ/yields';
import { runDays, tickDay } from '../src/engine/game/clock';
import { newGame } from '../src/engine/game/start';

const start = () => { const st = newGame({ player: 'cao', scenario: '200', mode: 'expected', seed: 3 }); st.pending = []; return st; };

describe('种田', () => {
  it('卡片上写的“每月多多少”，修成后真的就多这么多', () => {
    const st = start(), c = county(st, 'yingchuan');
    st.facs.cao.coin = 1e5;
    for (let k = 0; k < 8; k++) {
      const b = rankBuilds(st, c)[0], g = gainOf(st, c, b.t), was = countyOut(st, c);
      expect(enqueue(st, c, b.t)).toBe(true);
      expect(rush(st, c)).toBe(true);
      const now = countyOut(st, c);
      expect(now.surplus - was.surplus).toBeCloseTo(g.y.F, 6);
      expect(now.C - was.C).toBeCloseTo(g.y.C, 6);
    }
  });
  it('说几天修成，就是几天修成', () => {
    const st = start(), c = county(st, 'yingchuan');
    enqueue(st, c, rankBuilds(st, c)[0].t);
    const d = queueDays(st, c)[0], n = devOf(c);
    expect(headway(st, c)).toBeGreaterThanOrEqual(0);
    let k = 0;
    while (devOf(c) === n && k < 900) { st.pending = []; tickDay(st, { ask: false }); k++; }
    expect(Math.abs(k - d)).toBeLessThanOrEqual(30); // 民心、太守会变，差不出一个月
  });
  it('开垦够了、人口够了就升等，升等有好处', () => {
    const st = start(), c = county(st, 'yingchuan');
    c.tiles.forEach((t) => { t.imp = undefined; t.lvl = 0; }); c.blds = {}; c.pop = 3;
    expect(tierOf(c)).toBe(0);
    expect(nextTier(c)).toMatchObject({ name: '小邑', dev: 3 });
    c.blds = { walls: 3 };
    expect(tierOf(c)).toBe(1);
    const a = countyOut(st, c).mult; c.blds = { walls: 2 };
    expect(a / countyOut(st, c).mult).toBeCloseTo(1 + TIERS[1].out, 6);
    c.blds = { walls: 3, market: 2, granary: 2, barracks: 2, academy: 2, office: 1 };
    c.tiles.forEach((t, i) => { if (i) { t.imp = 'farm'; t.lvl = 2; } });
    expect(tierOf(c)).toBe(2); // 人口只有三十万，住不满的城算不得大邑
    c.pop = 8;
    expect(tierOf(c)).toBe(4);
    expect(nextTier(c)).toBeNull();
  });
  it('托付出去的城自己排活，按交代的偏重来，不花府库的钱', () => {
    const st = start(), c = county(st, 'yingchuan'), coin = st.facs.cao.coin;
    expect(idleCities(st, 'cao')).toContain(c);
    c.tend = 'war';
    tendCities(st, 'cao');
    expect(c.queue.length).toBe(1);
    expect(st.facs.cao.coin).toBe(coin);
    expect(idleCities(st, 'cao')).not.toContain(c);
    expect(rankBuilds(st, c, 'grain')[0].t).not.toEqual(rankBuilds(st, c, 'coin')[0].t);
    for (const x of countiesOf(st, 'cao')) if (x !== c) expect(x.queue.length).toBe(0);
  });
  it('落成时报信写清多了什么', () => {
    const st = start();
    for (const c of countiesOf(st, 'cao')) c.tend = 'grain';
    tendCities(st, 'cao');
    const texts: string[] = [];
    for (let i = 0; i < 400; i++) { st.pending = []; texts.push(...tickDay(st, { ask: false }).notes.filter((n) => n.k === 'built').map((n) => n.text)); }
    expect(texts.length).toBeGreaterThan(3);
    expect(gainText({ F: 2 })).toBe('每月多粮 6700');
    void runDays;
  }, 40000);
});
