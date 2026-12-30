// v1.2 物产、商路与奇观
import { describe, expect, it } from 'vitest';
import { season } from './help';
import { GOOD_IDS, GOOD_SITES, GOODS, WONDER, WONDERS } from '../src/engine/core/tradedata';
import type { GameState } from '../src/engine/core/types';
import { county, rel, turnOf } from '../src/engine/core/util';
import { setOwner } from '../src/engine/world/land';
import { modParts, modsOf } from '../src/engine/world/mods';
import { buildOptions, dequeue, enqueue, rushCost } from '../src/engine/econ/build';
import { ledger } from '../src/engine/econ/ledger';
import { goodCounties, openRoute, priceOf, routeCandidates, routeSlots, tradeTick, whyOpen, whyWonder, WONDER_RUSH } from '../src/engine/econ/trade';
import { countyOut } from '../src/engine/econ/yields';
import { tickDay } from '../src/engine/game/clock';
import { newGame } from '../src/engine/game/start';

const fresh = (player = 'cao', scenario = '200') => { const st = newGame({ player, scenario, seed: 5 }); st.pending = []; return st; };
const step = (st: GameState, n = 1) => { for (let i = 0; i < n; i++) { st = season(st); st.pending = []; } return st; };

describe('物产', () => {
  it('产地和奇观的地点都在地图上，古迹开局就在', () => {
    for (const sc of ['184', '190', '200']) {
      const st = fresh(sc === '184' ? 'liubei' : 'cao', sc);
      const ids = new Set(st.counties.map((c) => c.id));
      for (const g of GOOD_IDS) for (const id of GOOD_SITES[g]) expect(ids.has(id), `${g} ${id}`).toBe(true);
      for (const W of WONDERS) if (W.site !== '@capital') expect(ids.has(W.site), W.id).toBe(true);
      for (const W of WONDERS) if (W.ancient) expect(county(st, W.site).wonders?.[W.id]).toBe(1);
      expect(goodCounties(st).length).toBe(GOOD_IDS.reduce((s, g) => s + GOOD_SITES[g].length, 0));
    }
  });
  it('价钱在基准价的 0.5–2.5 倍之间；占了产地就有加成和进项', () => {
    const st = fresh();
    for (const g of GOOD_IDS) { expect(priceOf(st, g)).toBeGreaterThanOrEqual(GOODS[g].base * 0.5 - 0.05); expect(priceOf(st, g)).toBeLessThanOrEqual(GOODS[g].base * 2.5 + 0.05); }
    expect(modParts(st, st.facs.cao, 'order').some((p) => p.label === '物产「盐」')).toBe(true); // 曹操有东海、广陵的盐
    expect(ledger(st, 'cao').coin.some((l) => l.label === '物产' && l.v > 0)).toBe(true);
    expect(modParts(st, st.facs.cao, 'sci').some((p) => p.label.startsWith('古迹「太学」'))).toBe(true); // 洛阳在曹操手里
  });
});

describe('商路', () => {
  it('有市坊才能开；开了入钱；开战即断', () => {
    const st = fresh();
    const cands = routeCandidates(st, 'cao');
    expect(cands.length).toBeGreaterThan(0);
    const x = cands.find((c) => c.val.foreign)!;
    expect(x).toBeTruthy();
    const before = ledger(st, 'cao').coin.find((l) => l.label === '商路')?.v ?? 0;
    expect(openRoute(st, 'cao', x.from, x.to)).toBe(true);
    const after = ledger(st, 'cao').coin.find((l) => l.label === '商路')!.v;
    expect(after - before).toBeCloseTo(x.val.v, 3);
    // 终点那一家也分一份
    const o = county(st, x.to).owner;
    expect(ledger(st, o).coin.some((l) => l.label === '外邦商旅' && l.v > 0)).toBe(true);
    // 条数有限
    while ((st.facs.cao.routes?.length ?? 0) < routeSlots(st, 'cao')) { const y = routeCandidates(st, 'cao')[0]; if (!y || !openRoute(st, 'cao', y.from, y.to)) break; }
    const z = routeCandidates(st, 'cao')[0];
    if (z) expect(whyOpen(st, 'cao', z.from, z.to)).toMatch(/商路已满/);
    // 没有市坊的地方不能当起点
    const bare = st.counties.find((c) => c.owner === 'cao' && !c.blds.market)!;
    expect(whyOpen(st, 'cao', bare.id, x.to)).toBeTruthy();
    // 开战即断
    rel(st, 'cao', o).war = true;
    tradeTick(st);
    expect(st.facs.cao.routes!.some((r) => county(st, r.to).owner === o)).toBe(false);
  });
  it('电脑也会修市坊、开商路', () => {
    let st = newGame({ player: 'cao', scenario: '200', seed: 3, aiAll: true });
    for (let i = 0; i < 24; i++) st = season(st, { aiAll: true });
    const n = Object.values(st.facs).filter((F) => F.alive && (F.routes?.length ?? 0) > 0).length;
    expect(n).toBeGreaterThanOrEqual(3);
  });
});

describe('奇观', () => {
  it('铜雀台：208 年后占邺才可建', () => {
    const st = fresh();
    const c = county(st, 'weijun');
    setOwner(st, c, 'cao');
    st.facs.cao.coin = 2000;
    expect(whyWonder(st, c, WONDER.tongquetai)).toMatch(/208/);
    st.turn = turnOf(208);
    expect(whyWonder(st, c, WONDER.tongquetai)).toBeNull();
    expect(whyWonder(st, county(st, 'xiangyang'), WONDER.tongquetai)).toBe('不在此地');
  });
  it('荆州学宫：开工付钱，各郡来助，建成有加成，天下只一座；撤下退钱，赶工加倍', () => {
    const st = fresh('liubiao');
    const c = county(st, 'xiangyang');
    expect(c.owner).toBe('liubiao');
    st.facs.liubiao.coin = 2000;
    c.queue = [];
    expect(buildOptions(st, c, 0).some((o) => o.target.kind === 'wonder' && o.ok)).toBe(true);
    expect(enqueue(st, c, { kind: 'wonder', w: 'jingxue' })).toBe(true);
    expect(st.facs.liubiao.coin).toBe(1800);
    expect(whyWonder(st, c, WONDER.jingxue)).toBe('已在队列');
    dequeue(st, c, 0);
    expect(st.facs.liubiao.coin).toBe(2000);
    enqueue(st, c, { kind: 'wonder', w: 'jingxue' });
    expect(rushCost(c)).toBe(Math.ceil(WONDER.jingxue.cost * 3 * WONDER_RUSH));
    const s1 = step(st);
    const q = county(s1, 'xiangyang').queue[0];
    expect(q.target.kind).toBe('wonder');
    expect(q.done).toBeGreaterThan(countyOut(st, c).P * 1.3); // 本城的工加上各郡民夫
    let s2 = s1;
    for (let i = 0; i < 40 && !county(s2, 'xiangyang').wonders?.jingxue; i++) s2 = step(s2);
    expect(county(s2, 'xiangyang').wonders?.jingxue).toBe(1);
    const own = county(s2, 'xiangyang').owner; // 盖好以后城归谁，好处归谁
    expect(modParts(s2, s2.facs[own], 'sci').some((p) => p.label === '奇观「荆州学宫」')).toBe(true);
    expect(buildOptions(s2, county(s2, 'xiangyang'), 0).some((o) => o.target.kind === 'wonder' && (o.target as { w: string }).w === 'jingxue')).toBe(false);
  });
  it('陵云台：两家都称帝抢建，一家建成，另一家作罢退钱', () => {
    const st = fresh();
    const A = st.facs.cao, B = st.facs.yuan;
    A.rank = 3; B.rank = 3; A.coin = 1000; B.coin = 1000;
    const ca = county(st, A.capital), cb = county(st, B.capital);
    ca.queue = []; cb.queue = [];
    expect(enqueue(st, ca, { kind: 'wonder', w: 'lingyun' })).toBe(true);
    expect(enqueue(st, cb, { kind: 'wonder', w: 'lingyun' })).toBe(true);
    expect(B.coin).toBe(500);
    ca.queue[0].done = ca.queue[0].cost - 0.1;
    cb.queue[0].done = 40;
    const order0 = modsOf(st, A).order ?? 0;
    let back = 0; // 作罢的那一天，袁绍府库多了多少
    for (let i = 0; i < 90; i++) {
      const was = B.coin, had = cb.queue.some((q) => q.target.kind === 'wonder');
      tickDay(st, { ask: false });
      if (had && !cb.queue.some((q) => q.target.kind === 'wonder')) back = B.coin - was;
    }
    expect(ca.wonders?.lingyun).toBe(1);
    expect(cb.queue.some((q) => q.target.kind === 'wonder')).toBe(false);
    expect(back).toBeGreaterThan(100); // 退了开工钱和已用的工
    expect(modsOf(st, A).order ?? 0).toBeLessThan(order0 + 0.001);
  });
  it('古迹可修缮一次，修缮后加成变大', () => {
    const st = fresh();
    const c = county(st, 'henan');
    expect(c.owner).toBe('cao');
    st.facs.cao.coin = 1000;
    const o1 = modsOf(st, st.facs.cao).order ?? 0;
    c.queue = [];
    expect(enqueue(st, c, { kind: 'wonder', w: 'baimasi' })).toBe(true);
    c.queue[0].done = c.queue[0].cost - 0.1;
    const s2 = step(st);
    const c2 = county(s2, 'henan');
    expect(c2.wonders?.baimasi).toBe(2);
    expect((modsOf(s2, s2.facs.cao).order ?? 0) - o1).toBeCloseTo(1, 5);
    expect(buildOptions(s2, c2, 0).some((o) => o.target.kind === 'wonder' && (o.target as { w: string }).w === 'baimasi')).toBe(false);
  });
});
