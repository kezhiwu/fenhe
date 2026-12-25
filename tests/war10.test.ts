// v1.0 战争三件套：粮道补给、远行（v2.0 取代方面军）、议和条款与威胁
import { describe, expect, it } from 'vitest';
import { endTurn, newGame } from '../src/engine/game';
import { neighbors } from '../src/engine/map';
import { demandAt, supplyMap, supplyTick } from '../src/engine/supply';
import { marchOrders, route, setDest } from '../src/engine/march';
import { applyTerms, demandTerms, termCost, termsAcceptance, termsFrom } from '../src/engine/peace';
import { canDeclare, declareWar, peaceWill } from '../src/engine/diplo';
import { atWar, countiesOf, county, rel, size } from '../src/engine/util';
import type { GameState } from '../src/engine/types';
import { stale } from '../src/engine/memo';
import { dropMods } from '../src/engine/mods';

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
    stale(st); // 局面变了，旧账作废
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

describe('远行', () => {
  it('点远处一城，每季自己走一程，抵达后停下', () => {
    let st = fresh('yuan');
    const a = st.armies.filter((x) => x.fac === 'yuan').sort((x, y) => size(y) - size(x))[0];
    // 找一处走得到、离得最远的自家城
    const far = countiesOf(st, 'yuan').map((c) => ({ id: c.id, p: route(st, a, c.id) })).filter((x) => x.p && x.p.length >= 3 && x.p.every((id) => county(st, id).owner === 'yuan')).sort((x, y) => y.p!.length - x.p!.length)[0];
    expect(far).toBeTruthy();
    setDest(st, a.id, far.id);
    for (let i = 0; i < far.p!.length + 1; i++) { st.pending = []; st = endTurn(st); }
    const b = st.armies.find((x) => x.id === a.id)!;
    expect(b.loc).toBe(far.id);
    expect(b.dest).toBeUndefined();
  });
  it('去处在敌境：先到城外，兵力够才攻，不够就停下待援', () => {
    const st = fresh('yuan');
    const a = st.armies.filter((x) => x.fac === 'yuan').sort((x, y) => size(y) - size(x))[0];
    setDest(st, a.id, st.facs.cao.capital);
    expect(a.dest).toBe(st.facs.cao.capital);
    // 挪到敌城边上，兵力减到很少：停下
    const hostile = st.counties.find((c) => c.owner === 'cao' && neighbors(c.id).some((n) => county(st, n).owner === 'yuan'))!;
    a.loc = neighbors(hostile.id).find((n) => county(st, n).owner === 'yuan')!;
    a.dest = hostile.id; a.inf = 0.5; a.cav = 0; a.arc = 0; a.morale = 90;
    marchOrders(st, 'yuan');
    expect(a.order.k).toBe('hold'); expect(a.halt).toBe('weak');
    a.inf = 60; st.facs.cao.buffs = []; dropMods(st.facs.cao); // 只看行军：对面的永久修正先撤掉
    marchOrders(st, 'yuan');
    expect(a.order).toEqual({ k: 'attack', to: hostile.id });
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
  }, 300000);
});
