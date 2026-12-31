// 内忧、分家与分封；五种大变局和它们的事件
import { describe, expect, it } from 'vitest';
import { fresh } from './fresh';
import { faults } from './invariants';
import { stale } from '../src/engine/core/memo';
import type { EraKind, FacId, GameEvent, GameState } from '../src/engine/core/types';
import { armiesOf } from '../src/engine/core/armies';
import { atWar, char, countiesOf, county, rel, size } from '../src/engine/core/util';
import { runDays } from '../src/engine/game/clock';
import { canCrown, ERA, eraTick, myEra, peers, SHIFTS, victimOf } from '../src/engine/realm/era';
import { fiefCost, fiefFor, fiefs, grant, sunder, whyGrant } from '../src/engine/realm/house';
import { heldBy, own, roomOf, STRAIN, strainOf, strainTick } from '../src/engine/realm/strain';
import { chooseEvent, DEFS, fire } from '../src/engine/tales/events';
import { setOwner } from '../src/engine/world/land';
import { netOn, sway } from '../src/engine/world/wary';

const game = (player = 'cao') => { const st = fresh({ player, scenario: '200', seed: 5 }); st.pending = []; const F = st.facs[player]; F.coin = 6000; F.grain = 12000; F.prestige = 300; F.legit = 70; return st; };
const give = (st: GameState, to: FacId, from: FacId, keep: number) => { for (const c of countiesOf(st, from).filter((x) => x.id !== st.facs[from].capital).slice(keep)) { setOwner(st, c, to); c.captured = st.turn; c.governor = undefined; } stale(st); };
/** 一家独大 */
const vast = (player = 'cao') => { const st = game(player); give(st, 'cao', 'yuan', 8); give(st, 'cao', 'liuzhang', 8); give(st, 'cao', 'liubiao', 8); return st; };
const def = (id: string) => DEFS.find((x) => x.id === id)!;
function every(st: GameState, id: string, after?: (s: GameState, opt: string) => void) {
  const d = def(id), f = d.who!(st);
  expect(f, `${id} 该来问谁`).toBeTruthy();
  const e: GameEvent = fire(st, d, [f as FacId])[0];
  expect(e.options.length).toBeGreaterThanOrEqual(2);
  for (const o of e.options) for (const x of [e.title, e.body, o.label, ...o.effects]) expect(x, `${id} ${o.id}`).not.toMatch(/NaN|undefined|\d\.\d|[你我您！？…]/);
  for (const o of e.options.filter((x) => !x.disabled)) {
    const s = structuredClone(st); s.pending = [structuredClone(e)]; stale(s);
    chooseEvent(s, e.id, o.id);
    expect(faults(s), `${id} ${o.id}`).toEqual([]);
    after?.(s, o.id);
  }
  return e;
}

describe('内忧', () => {
  it('逐项相加就是该有的数；占得越广越重，立国时就有的不算', () => {
    const st = game(), a = strainOf(st, 'cao');
    expect(a.goal).toBeCloseTo(Math.max(0, a.parts.reduce((s, x) => s + x.v, 0)), 0);
    const big = vast(), b = strainOf(big, 'cao');
    expect(b.goal).toBeGreaterThan(a.goal + 20);
    expect(b.parts.map((p) => p.label)).toContain('直辖过广');
    expect(b.parts.map((p) => p.label)).toContain('未治之地');
    for (const f of Object.keys(st.facs).filter((x) => own(st, x) && countiesOf(st, x).length >= STRAIN.least)) expect(heldBy(st, f), f).toBeLessThanOrEqual(roomOf(st, f) + 0.05);
  });
  it('一季至多走五分；难度越高积得越快', () => {
    const st = vast();
    strainTick(st);
    expect(st.facs.cao.strain).toBeLessThanOrEqual(5);
    const by = (['easy', 'mid', 'hard'] as const).map((level) => { st.level = level; return strainOf(st, 'cao').goal; });
    expect(by[0]).toBeLessThan(by[1]); expect(by[1]).toBeLessThan(by[2]);
  });
  it('分封：远方几城立为附庸，直辖少了，内忧也少；隔六季才能再封', () => {
    const st = vast(), before = strainOf(st, 'cao').goal, held = heldBy(st, 'cao'), L = fiefs(st, 'cao', 3), coin = st.facs.cao.coin, cost = fiefCost(st, 'cao');
    expect(L.length).toBe(3);
    expect(new Set(L.flatMap((p) => p.sites)).size).toBe(L.reduce((s, p) => s + p.sites.length, 0)); // 几种办法各划各的
    const x = grant(st, 'cao', L[0])!;
    stale(st);
    expect(st.facs[x].overlord).toBe('cao');
    expect(countiesOf(st, x).length).toBe(L[0].sites.length);
    expect(st.facs.cao.coin).toBeLessThanOrEqual(coin - cost);
    expect(heldBy(st, 'cao')).toBeLessThan(held);
    expect(strainOf(st, 'cao').goal).toBeLessThan(before);
    expect(whyGrant(st, 'cao')).toMatch(/季后再议/);
    expect(grant(st, 'cao', L[1])).toBeNull();
    expect(faults(st)).toEqual([]);
  });
  it('点名要封的那一位，也划得出地', () => {
    const st = vast(), c = st.chars.find((x) => x.fac === 'cao' && x.status === 'active' && x.id !== st.facs.cao.ruler && x.lead >= 14)!;
    const p = fiefFor(st, 'cao', c.id)!;
    expect(p.who).toBe(c.id);
    expect(p.sites.length).toBeGreaterThanOrEqual(3);
  });
  it('分家：谁起兵都划得出几座城，兵不会凭空没了，两家随即开战', () => {
    const st = vast(), men = armiesOf(st, 'cao').reduce((s, a) => s + size(a), 0);
    for (const c of st.chars.filter((x) => x.fac === 'cao' && x.status === 'active' && x.id !== st.facs.cao.ruler && x.lead >= 12).slice(0, 6)) {
      const s = structuredClone(st); stale(s);
      const x = sunder(s, 'cao', c.id, 'jiang', 0.25);
      expect(x, c.name).toBeTruthy();
      expect(countiesOf(s, x!).length).toBeGreaterThanOrEqual(3);
      expect(atWar(s, 'cao', x!)).toBe(true);
      expect(armiesOf(s, 'cao').reduce((n, a) => n + size(a), 0) + armiesOf(s, x!).reduce((n, a) => n + size(a), 0)).toBeGreaterThanOrEqual(men - 1);
      expect(faults(s)).toEqual([]);
    }
  });
  it('四件事都来得了、选得了', () => {
    const st = vast();
    for (const [id, v] of [['st_feng', 40], ['st_yuan', 50], ['st_zhi', 66], ['st_li', 92]] as const) {
      const s = structuredClone(st); s.facs.cao.strain = v; stale(s);
      let ok = false;
      for (let i = 0; i < 60 && !ok; i++) ok = def(id).when(s, 'cao');
      expect(ok, id).toBe(true);
      every(s, id);
    }
  });
});

describe('大变局', () => {
  const ask: Record<EraKind, string> = { zheng: 'era_zheng', hui: 'era_hui', huan: 'era_huan', bian: 'era_bian', fu: 'era_fu' };
  const set = (st: GameState, k: EraKind, a: FacId) => { st.eras = { han: { next: 999, now: { k, a, t: st.turn, due: st.turn + ERA.omen } } }; return st; };
  /** 选完以后，到日子见分晓 */
  const play = (s: GameState) => { const n = myEra(s); if (!n) return; s.turn = n.due; stale(s); s.eras!.han.now = undefined; SHIFTS[n.k].go(s, n, peers(s, 'han')); stale(s); expect(faults(s), `${n.k} ${n.me}`).toEqual([]); };
  it('正统之争：当事的一家和旁人各有几条路，都走得通', () => {
    const st = set(vast(), 'zheng', 'cao'), rank = st.facs.cao.rank;
    expect(canCrown(st, 'cao')).toBe(true);
    every(st, ask.zheng, (s, opt) => { play(s); expect(s.facs.cao.rank).toBe(opt === 'ci' ? rank : rank + 1); });
    every(set(vast('sunce'), 'zheng', 'cao'), ask.zheng, (s, opt) => { play(s); if (opt === 'ren') expect(rel(s, 'sunce', 'cao').truce).toBeGreaterThan(0); });
  });
  it('诸侯会盟：应约的入网，其余不入', () => {
    const near = (st: GameState) => { for (const o of ['yuan', 'liubiao', 'sunce', 'mateng', 'liuzhang']) { sway(st, 'cao', o, 60); const r = rel(st, 'cao', o); r.truce = 0; r.ally = false; } return st; };
    every(set(near(vast()), 'hui', 'cao'), ask.hui, play);
    every(set(near(vast('sunce')), 'hui', 'cao'), ask.hui, (s, opt) => { play(s); expect(!!netOn(s, 'cao')?.by.includes('sunce')).toBe(opt === 'jia'); });
  });
  it('大国争立：自家的当场处置；别家的，扶了哪边就与哪边结盟', () => {
    every(set(vast(), 'huan', 'cao'), ask.huan, play);
    every(set(vast('sunce'), 'huan', 'cao'), ask.huan, (s, opt) => {
      const n = Object.values(s.facs).length; play(s);
      const x = Object.values(s.facs).slice(n)[0]?.id ?? Object.keys(s.facs).find((f) => f.startsWith('x_'));
      if (!x) return;
      if (opt === 'jiu') expect(rel(s, 'sunce', 'cao').ally && atWar(s, 'sunce', x)).toBe(true);
      if (opt === 'xin') expect(rel(s, 'sunce', x).ally && atWar(s, 'sunce', 'cao')).toBe(true);
    });
  });
  it('边塞南下：选了弃守的不会再丢一回', () => {
    const st = game('yuan'), t = ['wuhuan', 'xiongnu', 'xianbei'].find((x) => victimOf(st, x) === 'yuan')!;
    expect(t).toBeTruthy();
    every(set(st, 'bian', t), ask.bian, (s, opt) => { const k = countiesOf(s, 'yuan').length; play(s); expect(countiesOf(s, 'yuan').length, opt).toBe(k); });
  });
  it('小国归附：受的归了本方，不受的照旧', () => {
    const st = game('sunce');
    give(st, 'sunce', 'liubiao', 1);
    const small = countiesOf(st, 'liubiao')[0]; expect(small).toBeTruthy();
    st.facs.liubiao.rank = 0; char(st, st.facs.liubiao.ruler)!.traits = [];
    const D = SHIFTS.fu.weigh(st, peers(st, 'han'));
    if (!def(ask.fu).who!(set(st, 'fu', D?.a ?? 'sunce'))) return; // 这一局没有肯附的小国
    const k = countiesOf(st, 'sunce').length;
    every(st, ask.fu, (s, opt) => { play(s); if (opt === 'na') expect(countiesOf(s, 'sunce').length).toBeGreaterThan(k); if (opt === 'que') expect(countiesOf(s, 'sunce').length).toBe(k); });
  });
  it('电脑自己走：到了日子总有一场，疆界、名分真的变了', () => {
    const st = vast();
    for (const o of ['yuan', 'liubiao', 'sunce', 'mateng']) sway(st, 'cao', o, 50);
    st.eras = { han: { next: st.turn } };
    eraTick(st);
    expect(st.eras.han.now).toBeTruthy();
    const n = st.eras.han.now!;
    st.turn = n.due; stale(st); eraTick(st);
    expect(st.eras.han.now).toBeUndefined();
    expect(st.eras.han.next).toBeGreaterThan(st.turn + 20);
    expect(faults(st)).toEqual([]);
  });
  it('海外之国另有自己的日子，走十年不出毛病', () => {
    const st = fresh({ player: 'daqin', scenario: '200', seed: 3, aiAll: true });
    for (let i = 0; i < 6 && !st.over; i++) { runDays(st, 180, { aiAll: true }); expect(faults(st)).toEqual([]); }
    expect(Object.keys(st.eras ?? {}).length).toBe(2);
    expect(county(st, st.facs.daqin.capital).owner).toBeTruthy();
  }, 60000);
});
