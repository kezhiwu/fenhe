// v1.0 战争三件套：粮道补给、方面军、议和条款与威胁
import { describe, expect, it } from 'vitest';
import { endTurn, newGame } from '../src/engine/game';
import { neighbors } from '../src/engine/map';
import { demandAt, supplyMap, supplyTick } from '../src/engine/supply';
import { createFront, frontOrders, nextObjective } from '../src/engine/fronts';
import { applyTerms, demandTerms, termCost, termsAcceptance, termsFrom } from '../src/engine/peace';
import { canDeclare, declareWar, peaceWill } from '../src/engine/diplo';
import { atWar, countiesOf, county, rel, size } from '../src/engine/util';
import type { GameState } from '../src/engine/types';

const fresh = (player = 'cao', scenario = '200') => { const st = newGame({ player, scenario, seed: 3 }); st.pending = []; return st; };

describe('粮道补给', () => {
  it('治所附近能养的兵多，被围的城断了外粮', () => {
    const st = fresh();
    const M = supplyMap(st, 'cao');
    const cap = st.facs.cao.capital;
    const capCell = M.get(cap)!;
    expect(capCell.cap).toBeGreaterThan(15);
    // 围住治所：外面的粮送不进来
    county(st, cap).siege = { by: 'yuan', p: 0.3 };
    st.turn += 1000; // 绕开缓存
    const M2 = supplyMap(st, 'cao');
    expect(M2.get(cap)!.cap).toBeLessThan(capCell.cap * 0.5);
  });
  it('驻军超过供养上限就逃散、掉士气，记下补给率', () => {
    const st = fresh();
    const a = st.armies.find((x) => x.fac === 'cao')!;
    const cap = supplyMap(st, 'cao').get(a.loc)!.cap;
    a.inf += cap * 2; // 远超供养
    const n0 = size(a), m0 = a.morale;
    supplyTick(st);
    expect(a.supply!).toBeLessThan(0.6);
    expect(size(a)).toBeLessThan(n0);
    expect(a.morale).toBeLessThan(m0);
  });
  it('不在本方或盟友地界的军队会撤回本境', () => {
    const st = fresh();
    const a = st.armies.find((x) => x.fac === 'cao')!;
    const foreign = countiesOf(st, 'liubiao')[0];
    a.loc = foreign.id;
    supplyTick(st);
    expect(county(st, a.loc).owner).toBe('cao');
  });
});

describe('方面军', () => {
  it('编组后每季自动朝目标推进、到了敌城边就攻', () => {
    let st = fresh('yuan');
    const mine = st.armies.filter((a) => a.fac === 'yuan').sort((a, b) => size(b) - size(a)).slice(0, 4);
    const fr = createFront(st, 'yuan', mine.map((a) => a.id), st.facs.cao.capital)!;
    fr.stance = 'attack';
    expect(fr.armies.length).toBe(4);
    expect(nextObjective(st, 'yuan', fr)).toBeTruthy();
    frontOrders(st, 'yuan');
    expect(mine.some((a) => a.order.k !== 'hold')).toBe(true);
    // 跑几季：本路军团应当离目标更近或已攻下城池
    const dist = (loc: string) => { const seen = new Map([[st.facs.cao.capital, 0]]); const q = [st.facs.cao.capital]; while (q.length) { const x = q.shift()!; for (const n of neighbors(x)) if (!seen.has(n)) { seen.set(n, seen.get(x)! + 1); q.push(n); } } return seen.get(loc) ?? 99; };
    const d0 = Math.min(...mine.map((a) => dist(a.loc)));
    for (let i = 0; i < 6; i++) { st.pending = []; st = endTurn(st); }
    const after = st.armies.filter((a) => st.facs.yuan.fronts![0].armies.includes(a.id));
    expect(after.length).toBeGreaterThan(0);
    expect(Math.min(...after.map((a) => dist(a.loc)))).toBeLessThanOrEqual(d0);
  });
});

describe('议和条款', () => {
  const warState = () => {
    const st = fresh();
    if (!atWar(st, 'cao', 'liubiao')) { rel(st, 'cao', 'liubiao').truce = 0; rel(st, 'cao', 'liubiao').ally = false; declareWar(st, 'cao', 'liubiao'); }
    return st;
  };
  it('割郡按人口和郡治计价，治所加倍', () => {
    const st = warState();
    const ts = termsFrom(st, 'liubiao', 'cao');
    const cede = ts.filter((t) => t.k === 'cede');
    expect(cede.length).toBeGreaterThan(0);
    for (const t of cede) expect(termCost(st, t, 'cao')).toBeGreaterThan(0);
  });
  it('战争分领先时对方肯割地，执行后地易主、停战、加威胁', () => {
    const st = warState();
    rel(st, 'cao', 'liubiao').score = 60; // 曹操大胜
    const will = peaceWill(st, 'liubiao', 'cao');
    expect(will).toBeGreaterThan(20);
    const terms = demandTerms(st, 'cao', 'liubiao', will, 0)!;
    expect(terms.length).toBeGreaterThan(0);
    expect(termsAcceptance(st, 'liubiao', 'cao', terms).ok).toBe(true);
    const ceded = terms.filter((t) => t.k === 'cede').map((t) => (t as { c: string }).c);
    applyTerms(st, 'cao', 'liubiao', terms);
    expect(atWar(st, 'cao', 'liubiao')).toBe(false);
    for (const c of ceded) expect(county(st, c).owner).toBe('cao');
    if (ceded.length) expect(st.facs.cao.threat ?? 0).toBeGreaterThan(0);
  });
  it('要价超过对方底线会被拒；质子期间送质一方不能宣战', () => {
    const st = warState();
    rel(st, 'cao', 'liubiao').score = 0;
    const all = termsFrom(st, 'liubiao', 'cao').filter((t) => t.k === 'cede').slice(0, 3);
    expect(termsAcceptance(st, 'liubiao', 'cao', all).ok).toBe(false);
    const hostage = termsFrom(st, 'liubiao', 'cao').find((t) => t.k === 'hostage');
    if (hostage) {
      applyTerms(st, 'cao', 'liubiao', [hostage]);
      rel(st, 'cao', 'liubiao').truce = 0;
      expect(canDeclare(st, 'liubiao', 'cao')).toMatch(/为质/);
    }
  });
});

describe('整局不崩', () => {
  it('184、190、200 各跑 40 季，补给、威胁数值合法', () => {
    for (const sc of ['184', '190', '200']) {
      let st: GameState = newGame({ player: 'cao', scenario: sc, seed: 11, aiAll: true });
      for (let i = 0; i < 40 && !st.over; i++) st = endTurn(st, { aiAll: true });
      for (const a of st.armies) { expect(Number.isFinite(a.supply ?? 1)).toBe(true); expect(size(a)).toBeGreaterThan(0); }
      for (const F of Object.values(st.facs)) expect(Number.isFinite(F.threat ?? 0)).toBe(true);
      for (const a of st.armies) expect(demandAt(st, a.fac, a.loc)).toBeGreaterThan(0);
    }
  }, 120000);
});
